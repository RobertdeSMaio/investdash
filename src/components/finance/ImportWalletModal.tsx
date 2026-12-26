import { useMemo, useState } from "react";
import { portfolioService } from "../../services/portfolioService";
import type { AssetType, PortfolioAsset } from "../../types";
import { ASSET_LABELS, ASSET_TYPES, fmtBRL } from "../../utils/assetMeta";
import { parseMoney } from "../../utils/financeStorage";
import { parseWallet, planImport, toRequest, type ImportPlan, type ImportRow } from "../../utils/walletImport";
import { CONTROL, Modal } from "./form";

const qty = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 6 });

export function ImportWalletModal({ assets, onClose, onDone }: {
  assets: PortfolioAsset[];
  onClose: () => void;
  onDone: (message: string) => Promise<void>;
}) {
  const [text, setText] = useState("");
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [remove, setRemove] = useState<Set<string>>(new Set());
  const [types, setTypes] = useState<Record<string, AssetType>>({});
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const items = useMemo(
    () => (plan ? [...plan.added.map((row) => ({ row, asset: undefined })), ...plan.changed] : []) as { row: ImportRow; asset?: PortfolioAsset }[],
    [plan],
  );
  const total = useMemo(
    () => items.reduce((s, { row }) => s + (off.has(row.ticker) ? 0 : row.quantity * (row.avgPrice ?? 0)), 0),
    [items, off],
  );

  const toggle = (set: Set<string>, update: (s: Set<string>) => void, key: string) => {
    const next = new Set(set);
    if (!next.delete(key)) next.add(key);
    update(next);
  };

  const read = () => {
    const parsed = parseWallet(text);
    setNotes(parsed.notes);
    if (!parsed.rows.length) {
      setError("Não encontrei ativos com quantidade e preço médio. Copie a tabela junto com o cabeçalho.");
      return;
    }
    setError("");
    setPlan(planImport(parsed.rows, assets));
  };

  const save = async () => {
    const chosen = items.filter(({ row }) => !off.has(row.ticker));
    const ready = chosen.map(({ row, asset }) => ({ row, asset, price: row.avgPrice ?? parseMoney(prices[row.ticker] ?? "") }));
    const missing = ready.filter((r) => r.price === null).map((r) => r.row.ticker);
    if (missing.length) return setError(`Informe o preço médio em reais: ${missing.join(", ")}.`);
    if (!ready.length && !remove.size) return setError("Nada marcado para salvar.");
    const gone = (plan?.missing ?? []).filter((a) => remove.has(a.id));
    if (gone.length && !confirm(`Remover da carteira: ${gone.map((a) => a.ticker).join(", ")}?`)) return;

    setSaving(true);
    setError("");
    const failed: string[] = [];
    let ok = 0;
    for (const { row, asset, price } of ready) {
      const data = toRequest({ ...row, type: types[row.ticker] ?? row.type }, price as number, asset);
      try {
        if (asset) await portfolioService.update(asset.id, data);
        else await portfolioService.add(data);
        ok++;
      } catch {
        failed.push(row.ticker);
      }
    }
    for (const a of gone) {
      try {
        await portfolioService.remove(a.id);
        ok++;
      } catch {
        failed.push(a.ticker);
      }
    }
    await onDone(failed.length ? `${ok} ativo(s) salvos. Não foi possível salvar: ${failed.join(", ")}.` : `Carteira atualizada: ${ok} ativo(s).`);
    onClose();
  };

  return (
    <Modal
      wide
      title="Importar carteira"
      submitLabel={saving ? "Salvando..." : plan ? "Salvar marcados" : "Ler tabela"}
      error={error}
      onClose={() => !saving && onClose()}
      onSubmit={() => {
        if (saving) return;
        if (plan) void save();
        else read();
      }}
    >
      {!plan ? (
        <>
          <p className="text-sm text-[var(--text-secondary)]">
            Na sua carteira do Investidor10, selecione as tabelas de ativos com o cabeçalho, copie e cole abaixo. Nada é
            salvo antes de você conferir.
          </p>
          <label className="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
            Tabela copiada
            <textarea
              className={`${CONTROL} h-48 font-mono`}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={"Ativo\tQuant.\tPreço Médio\nXPTO11\t10\tR$ 9,50"}
              autoFocus
            />
          </label>
        </>
      ) : (
        <>
          {items.length > 0 ? (
            <ul className="flex flex-col divide-y divide-[var(--border)]">
              {items.map(({ row, asset }) => (
                <li key={row.ticker} className="py-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                  <label className="flex items-center gap-2 min-w-36 font-medium text-[var(--text-primary)]">
                    <input type="checkbox" className="accent-emerald-500" checked={!off.has(row.ticker)} onChange={() => toggle(off, setOff, row.ticker)} />
                    {row.ticker}
                    <span className={`text-[11px] font-normal ${asset ? "text-amber-400" : "text-emerald-400"}`}>{asset ? "alterado" : "novo"}</span>
                  </label>
                  <span className="flex-1 min-w-48 text-[var(--text-secondary)]">
                    {asset && <span className="block text-xs text-[var(--text-muted)]">Antes: {qty(asset.quantity)} × {fmtBRL(asset.avgPrice)}</span>}
                    {qty(row.quantity)} × {row.avgPrice !== null ? fmtBRL(row.avgPrice) : (
                      <input
                        aria-label={`Preço médio de ${row.ticker} em reais`}
                        className="w-32 rounded bg-[var(--bg-tertiary)] border border-[var(--border)] px-2 py-1 text-sm"
                        placeholder="Preço em R$"
                        inputMode="decimal"
                        value={prices[row.ticker] ?? ""}
                        onChange={(e) => setPrices({ ...prices, [row.ticker]: e.target.value })}
                      />
                    )}
                  </span>
                  {!asset && (
                    <select
                      aria-label={`Tipo de ${row.ticker}`}
                      className="rounded bg-[var(--bg-tertiary)] border border-[var(--border)] px-2 py-1 text-xs text-[var(--text-primary)]"
                      value={types[row.ticker] ?? row.type}
                      onChange={(e) => setTypes({ ...types, [row.ticker]: e.target.value as AssetType })}
                    >
                      {ASSET_TYPES.map((t) => <option key={t} value={t}>{ASSET_LABELS[t]}</option>)}
                    </select>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">Nenhuma novidade: os ativos lidos já estão iguais.</p>
          )}
          <p className="text-xs text-[var(--text-muted)]">
            {plan.same > 0 && `${plan.same} ativo(s) sem mudança. `}
            {items.length > 0 && `Custo dos marcados: ${fmtBRL(total)}.`}
          </p>
          {plan.missing.length > 0 && (
            <fieldset className="border border-[var(--border)] rounded-lg p-3 flex flex-col gap-2">
              <legend className="text-xs text-[var(--text-secondary)] px-1">Não apareceram na tabela. Marque só o que foi vendido</legend>
              {plan.missing.map((a) => (
                <label key={a.id} className="flex items-center gap-2 text-sm text-[var(--text-primary)]">
                  <input type="checkbox" className="accent-red-500" checked={remove.has(a.id)} onChange={() => toggle(remove, setRemove, a.id)} />
                  Remover {a.ticker} ({qty(a.quantity)})
                </label>
              ))}
            </fieldset>
          )}
        </>
      )}
      {notes.map((n) => <p key={n} className="text-xs text-amber-400">{n}</p>)}
    </Modal>
  );
}
