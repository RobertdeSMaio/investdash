import {
  CATEGORIES,
  debtStatus,
  EMPTY_FINANCE,
  fmtMonth,
  INCOME_LABELS,
  round2,
  type Advance,
  type Category,
  type Contribution,
  type Debt,
  type Expense,
  type FinanceData,
  type Financing,
  type Income,
  type IncomeKind,
  type Wallet,
} from "./finance";
import { key, read, write } from "./userStorage";

const MAX_ITEMS = 1000;
export const MAX_AMOUNT = 1e9;
export const MAX_PARCELS = 480;
export const MAX_NAME = 80;

const isMonth = (v: unknown): v is string => typeof v === "string" && /^(19|20|21)\d{2}-(0[1-9]|1[0-2])$/.test(v);
const isDay = (v: unknown): v is string =>
  typeof v === "string" && /^(19|20|21)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v);
const isMoney = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= MAX_AMOUNT;
const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
const isId = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v);
const isName = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= MAX_NAME;
const has = <T extends object>(o: T, k: unknown): k is keyof T & string =>
  typeof k === "string" && Object.prototype.hasOwnProperty.call(o, k);

type Raw = Record<string, unknown>;

function rows(v: unknown): Raw[] {
  return Array.isArray(v) ? v.filter((x): x is Raw => !!x && typeof x === "object").slice(0, MAX_ITEMS) : [];
}

const parsePeriod = (r: Raw) => ({
  recurring: r.recurring === true,
  start: r.start as string,
  end: r.recurring === true && isMonth(r.end) && r.end >= (r.start as string) ? r.end : null,
});

function parseIncome(r: Raw): Income[] {
  if (!isId(r.id) || !isName(r.name) || !has(INCOME_LABELS, r.kind) || !isMoney(r.amount) || !isMonth(r.start)) return [];
  return [{ id: r.id, name: r.name, kind: r.kind as IncomeKind, amount: round2(r.amount), ...parsePeriod(r) }];
}

function parseExpense(r: Raw): Expense[] {
  if (!isId(r.id) || !isName(r.name) || !has(CATEGORIES, r.category) || !isMoney(r.amount) || !isMonth(r.start)) return [];
  return [{ id: r.id, name: r.name, category: r.category as Category, amount: round2(r.amount), ...parsePeriod(r) }];
}

function parseContribution(r: Raw): Contribution[] {
  if (!isId(r.id) || !isName(r.name) || !isMoney(r.amount) || !isMonth(r.start)) return [];
  return [{ id: r.id, name: r.name, amount: round2(r.amount), ...parsePeriod(r) }];
}

const WALLET_HOSTS = ["investidor10.com.br", "www.investidor10.com.br"];

/** Aceita só endereços https do Investidor10; devolve null se não for um. */
export function parseWalletUrl(v: unknown): string | null {
  if (typeof v !== "string" || v.length > 300) return null;
  try {
    const u = new URL(v.trim());
    return u.protocol === "https:" && WALLET_HOSTS.includes(u.host) && !u.username ? u.href : null;
  } catch {
    return null;
  }
}

function parseWallet(v: unknown): Wallet {
  const r = (v && typeof v === "object" ? v : {}) as Raw;
  return { url: parseWalletUrl(r.url) ?? "", includesReserve: r.includesReserve === true };
}

function parseFinancing(v: unknown, paid: number, count: number, advances: number): Financing | null {
  if (!v || typeof v !== "object") return null;
  const f = v as Raw;
  return isMoney(f.balance) && f.balance > 0 && isInt(f.paidAt, 0, Math.min(paid, count - 1)) && isInt(f.included, 0, advances)
    ? { balance: round2(f.balance), paidAt: f.paidAt, included: f.included }
    : null;
}

function parseDebt(r: Raw): Debt[] {
  if (
    !isId(r.id) || !isName(r.name) || !has(CATEGORIES, r.category) || !isMoney(r.total) || r.total <= 0 ||
    !isInt(r.count, 1, MAX_PARCELS) || !isMonth(r.first) || !isInt(r.dueDay, 1, 31) || !isInt(r.paid, 0, r.count)
  ) return [];
  const advances: Advance[] = rows(r.advances).flatMap((a) =>
    isId(a.id) && isDay(a.date) && isMoney(a.abated) && a.abated > 0 && isMoney(a.paid)
      ? [{ id: a.id, date: a.date, abated: round2(a.abated), paid: round2(a.paid) }]
      : [],
  );
  const rate = typeof r.rate === "number" && r.rate >= 0 && r.rate <= 100 ? r.rate : 0;
  const financing = parseFinancing(r.financing, r.paid, r.count, advances.length);
  return [{
    id: r.id, name: r.name, category: r.category as Category, total: round2(r.total), count: r.count,
    first: r.first, dueDay: r.dueDay, paid: r.paid, rate, advances,
    ...(financing && { financing }),
  }];
}

/** Valida dados vindos do navegador ou de um backup; descarta o que estiver inválido. */
export function parseFinance(v: unknown): FinanceData | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const r = v as Raw;
  if (!Array.isArray(r.incomes) || !Array.isArray(r.expenses) || !Array.isArray(r.debts)) return null;
  return {
    incomes: rows(r.incomes).flatMap(parseIncome),
    expenses: rows(r.expenses).flatMap(parseExpense),
    debts: rows(r.debts).flatMap(parseDebt),
    // Ausentes em dados salvos antes dos aportes.
    contributions: rows(r.contributions).flatMap(parseContribution),
    wallet: parseWallet(r.wallet),
    reserve: isMoney(r.reserve) ? round2(r.reserve) : 0,
  };
}

/** Cópia local: `version` é a da conta quando foi lida; `dirty` = ainda não enviada. */
export interface LocalFinance {
  data: FinanceData;
  version: number;
  dirty: boolean;
}

export const EMPTY_LOCAL: LocalFinance = { data: EMPTY_FINANCE, version: 0, dirty: false };

export const isEmptyFinance = (d: FinanceData) =>
  !d.incomes.length && !d.expenses.length && !d.debts.length && !d.contributions.length && d.reserve === 0 && !d.wallet.url;

export function loadFinance(userId: string): LocalFinance {
  const v = read(key("gastos", userId)) as Raw | null;
  const data = parseFinance(v?.data);
  if (!v || !data) return EMPTY_LOCAL;
  return { data, version: isInt(v.version, 0, 2 ** 31) ? v.version : 0, dirty: v.dirty === true };
}

export const saveFinance = (userId: string, local: LocalFinance): boolean => write(key("gastos", userId), local);

/** Ao sair, apaga a cópia dos gastos deste navegador. Mantém só o que ainda não foi enviado à conta. */
export function clearSyncedFinance() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith("investdash:gastos:"))
      .forEach((k) => {
        const v = read(k) as Raw | null;
        if (v?.dirty !== true) localStorage.removeItem(k);
      });
  } catch {
    return;
  }
}

/** Aceita "1.234,56", "1234,56" e "1234.56". */
export function parseMoney(text: string): number | null {
  let t = text.replace(/[R$\s]/g, "");
  if (!t) return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) && n <= MAX_AMOUNT ? n : null;
}

export const moneyText = (n: number) => String(round2(n)).replace(".", ",");

const cell = (v: string | number) => {
  if (typeof v === "number") return String(v).replace(".", ",");
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return `"${safe.replace(/"/g, '""')}"`;
};

/** Planilha com separador ";" e vírgula decimal, que o Excel em português abre direto. */
export function toCsv(data: FinanceData, today: string): string {
  const period = (x: { recurring: boolean; start: string; end: string | null }) =>
    x.recurring ? `Mensal desde ${fmtMonth(x.start)}${x.end ? ` até ${fmtMonth(x.end)}` : ""}` : `Só em ${fmtMonth(x.start)}`;
  const line = (cells: (string | number)[]) => cells.map(cell).join(";");
  const out = [
    line(["RENDA"]),
    line(["Descrição", "Tipo", "Valor", "Período"]),
    ...data.incomes.map((i) => line([i.name, INCOME_LABELS[i.kind], i.amount, period(i)])),
    "",
    line(["CONTAS PARCELADAS"]),
    line(["Conta", "Categoria", "Valor total", "Parcelas", "Valor da parcela", "Pagas", "Restantes", "Saldo a pagar", "Juros % a.m.", "Fim original", "Fim atual", "Situação"]),
    ...data.debts.map((d) => {
      const s = debtStatus(d, today);
      return line([d.name, CATEGORIES[d.category].label, d.total, d.count, s.parcel, d.paid, s.left, s.remaining, round2(d.rate), fmtMonth(s.originalEnd), fmtMonth(s.end), s.finished ? "Quitada" : s.overdue ? "Em atraso" : "Em dia"]);
    }),
    "",
    line(["ADIANTAMENTOS"]),
    line(["Conta", "Data", "Abatido da dívida", "Valor pago", "Desconto"]),
    ...data.debts.flatMap((d) =>
      d.advances.map((a) => line([d.name, a.date.split("-").reverse().join("/"), a.abated, a.paid, round2(a.abated - a.paid)])),
    ),
    "",
    line(["GASTOS"]),
    line(["Descrição", "Categoria", "Valor", "Período"]),
    ...data.expenses.map((e) => line([e.name, CATEGORIES[e.category].label, e.amount, period(e)])),
    "",
    line(["APORTES"]),
    line(["Descrição", "Valor", "Período"]),
    ...data.contributions.map((c) => line([c.name, c.amount, period(c)])),
  ];
  return `\uFEFF${out.join("\r\n")}`;
}

export function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
