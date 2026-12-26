import type { AddAssetRequest, AssetType, PortfolioAsset } from "../types";
import { parseMoney } from "./financeStorage";

/** Linha lida de uma tabela colada. `avgPrice` null = precisa ser informado (ex.: veio em dólar). */
export interface ImportRow {
  ticker: string;
  name: string;
  type: AssetType;
  quantity: number;
  avgPrice: number | null;
}

export interface ParsedWallet {
  rows: ImportRow[];
  /** Avisos sobre o que não foi lido, para nada sumir em silêncio. */
  notes: string[];
}

type Column = "qty" | "avg" | "other";
/** "tipo" é só um ícone na tabela do Investidor10: a célula vem vazia e não ocupa coluna. */
type Header = Column | "ativo" | "tipo";
type Section = AssetType | "ignorar" | null;

const MAX_TEXT = 500_000;
const MAX_NAME = 100;
const B3_TICKER = /^([A-Z][A-Z0-9]{3}\d{1,2})(?=$|[\s\-–|])[\s\-–|]*(.*)$/;
const US_TICKER = /^([A-Z]{1,5}(?:\.[A-Z])?)$/;
const ETFS = new Set([
  "BOVA11", "BOVV11", "BOVB11", "BRAX11", "DIVO11", "FIND11", "GOLD11", "HASH11", "IVVB11", "MATB11", "NASD11",
  "PIBB11", "SMAL11", "SMAC11", "SPXI11", "WRLD11", "XINA11", "XFIX11", "B5P211", "IMAB11", "IRFM11", "LFTS11", "DIVD11", "NDIV11",
]);

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const SECTIONS: [RegExp, Section, string?][] = [
  [/^acoes\b/, "acao"],
  [/^bdrs?\b/, "acao"],
  [/^(fiis?|fundos imobiliarios|fiagros?)\b/, "fii"],
  [/^etfs?\b(?! internaciona)/, "etf"],
  [/^(stocks?|reits?|acoes americanas|etfs? internaciona)/, "stock"],
  [/^renda fixa\b/, "ignorar", "Renda fixa"],
  [/^tesouro( direto)?\b/, "ignorar", "Tesouro Direto"],
  [/^(criptomoedas?|criptos?)\b/, "ignorar", "Criptomoedas"],
  [/^fundos( de investimentos?)?$/, "ignorar", "Fundos"],
];

function sectionOf(token: string) {
  const t = plain(token).replace(/\s*\(?\d+\)?$/, "");
  return t.length <= 30 ? SECTIONS.find(([re]) => re.test(t)) : undefined;
}

function columnOf(token: string): Header | null {
  const t = plain(token);
  if (t.length > 25) return null;
  if (/^(ativos?|ticker|codigo)$/.test(t)) return "ativo";
  if (/^(tipo|segmento|setor)$/.test(t)) return "tipo";
  if (/^quantidade total$/.test(t)) return "other";
  if (/^(quant|qtde?\b)/.test(t)) return "qty";
  if (/^(preco medio|p\. ?medio|pm$)/.test(t)) return "avg";
  if (/^(preco|cotacao|saldo|valor|total|variacao|rentab|lucro|resultado|nota|patrimonio|%|dy\b|yoc\b|comprar)/.test(t)) return "other";
  return null;
}

const isDollar = (t: string) => /^-?\s*(US\$|U\$|\$)/i.test(t);
/** Célula de valor: número, moeda, percentual ou traço. Cada uma ocupa uma coluna. */
const isValue = (t: string) => /^[-+]?\s*(R\$|US\$|U\$|\$)?\s*[-+]?\d[\d.,]*\s*%?$/i.test(t) || /^[-–—]$/.test(t);
const toNumber = (t: string) => (/[%–—-]/.test(t) ? null : parseMoney(t.replace(/US\$|U\$/i, "")));

const guessType = (ticker: string): AssetType =>
  /11$/.test(ticker) ? (ETFS.has(ticker) ? "etf" : "fii") : "acao";

/**
 * Lê uma tabela copiada de um site ou planilha. Trabalha por células, porque ao copiar
 * uma página cada célula pode vir na mesma linha (tab) ou em linhas separadas.
 * Se houver cabeçalho, só entram tabelas que tenham quantidade e preço médio; assim
 * listas de proventos ou lançamentos da mesma página são ignoradas.
 */
export function parseWallet(text: string): ParsedWallet {
  const tokens = text.slice(0, MAX_TEXT).split(/[\t\r\n;]+/).map((t) => t.replace(/\s+/g, " ").trim()).filter(Boolean);
  const hasHeader = tokens.some((t) => columnOf(t) === "avg");
  const rows = new Map<string, ImportRow>();
  const ignored = new Set<string>();
  const bad = new Set<string>();
  const repeated = new Set<string>();
  let section: Section = null;
  let columns: Column[] = hasHeader ? [] : ["qty", "avg"];
  let inHeader = false;
  let current = null as { ticker: string; name: string; values: string[] } | null;

  const flush = () => {
    const c = current;
    current = null;
    if (!c || section === "ignorar") return;
    const qtyAt = columns.indexOf("qty");
    const avgAt = columns.indexOf("avg");
    if (qtyAt < 0 || avgAt < 0) return;
    const quantity = toNumber(c.values[qtyAt] ?? "");
    const avgText = c.values[avgAt] ?? "";
    const avg = toNumber(avgText);
    if (!quantity || avg === null) {
      if (c.values.length) bad.add(c.ticker);
      return;
    }
    const row: ImportRow = {
      ticker: c.ticker,
      name: (c.name || c.ticker).replace(/[<>{}]/g, "").slice(0, MAX_NAME),
      type: section ?? guessType(c.ticker),
      quantity,
      avgPrice: isDollar(avgText) ? null : avg,
    };
    const old = rows.get(c.ticker);
    if (!old) rows.set(c.ticker, row);
    else if (old.quantity !== row.quantity || old.avgPrice !== row.avgPrice) repeated.add(c.ticker);
  };

  for (const token of tokens) {
    const column = columnOf(token);
    if (column) {
      flush();
      if (!inHeader || column === "ativo") columns = [];
      inHeader = true;
      if (column !== "ativo" && column !== "tipo") columns.push(column);
      continue;
    }
    inHeader = false;

    if (isValue(token)) {
      current?.values.push(token);
      continue;
    }
    const found = sectionOf(token);
    if (found) {
      flush();
      section = found[1];
      if (found[2]) ignored.add(found[2]);
      continue;
    }
    const b3 = B3_TICKER.exec(token);
    const us = section === "stock" ? US_TICKER.exec(token) : null;
    const ticker = b3?.[1] ?? us?.[1];
    if (ticker) {
      if (current?.ticker === ticker && !current.values.length) continue;
      flush();
      current = { ticker, name: b3?.[2] ?? "", values: [] };
    } else if (current && !current.name && !current.values.length) {
      current.name = token;
    }
  }
  flush();

  for (const t of rows.keys()) bad.delete(t);
  const notes: string[] = [];
  if (bad.size) notes.push(`Sem quantidade ou preço médio legível: ${[...bad].join(", ")}.`);
  if (repeated.size) notes.push(`Apareceram mais de uma vez com números diferentes; ficou a primeira: ${[...repeated].join(", ")}.`);
  if (ignored.size) notes.push(`${[...ignored].join(", ")}: não são lidos aqui. Cadastre em Carteira > Adicionar ativo.`);
  return { rows: [...rows.values()], notes };
}

export interface ImportPlan {
  added: ImportRow[];
  changed: { row: ImportRow; asset: PortfolioAsset }[];
  same: number;
  /** Estão no InvestDash e não apareceram no texto; renda fixa fica de fora porque não é lida. */
  missing: PortfolioAsset[];
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.005;

export function planImport(rows: ImportRow[], assets: PortfolioAsset[]): ImportPlan {
  const byTicker = new Map(assets.map((a) => [a.ticker, a]));
  const plan: ImportPlan = { added: [], changed: [], same: 0, missing: [] };
  for (const row of rows) {
    const asset = byTicker.get(row.ticker);
    if (!asset) plan.added.push(row);
    else if (Math.abs(asset.quantity - row.quantity) < 1e-6 && row.avgPrice !== null && near(asset.avgPrice, row.avgPrice)) plan.same++;
    else plan.changed.push({ row, asset });
  }
  const seen = new Set(rows.map((r) => r.ticker));
  plan.missing = assets.filter((a) => a.type !== "renda_fixa" && !seen.has(a.ticker));
  return plan;
}

/** Ativo novo: total aportado = custo. Já existente: soma só o que o custo cresceu. */
export function toRequest(row: ImportRow, avgPrice: number, asset?: PortfolioAsset): AddAssetRequest {
  const cost = row.quantity * avgPrice;
  const contributions = asset?.contributions
    ? asset.contributions + Math.max(0, cost - asset.quantity * asset.avgPrice)
    : cost;
  return {
    ticker: row.ticker,
    name: asset?.name ?? row.name,
    type: asset?.type ?? row.type,
    quantity: row.quantity,
    avgPrice,
    contributions: Math.round(contributions * 100) / 100,
  };
}
