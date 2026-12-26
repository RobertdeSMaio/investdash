import { ExternalLink, Link2, Plus, Upload } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { newId, type FinanceStore } from "../../hooks/useFinance";
import type { usePortfolio } from "../../hooks/usePortfolio";
import { fmtBRL } from "../../utils/assetMeta";
import { fmtMonth, monthSummary, type Contribution, type Wallet } from "../../utils/finance";
import { MAX_NAME, moneyText, parseMoney, parseWalletUrl } from "../../utils/financeStorage";
import { Card, EmptyState, StatTile } from "../shared/ui";
import { Field, GHOST_BUTTON, Modal, PRIMARY_BUTTON, RowActions, Segmented, TD, TH } from "./form";
import { ImportWalletModal } from "./ImportWalletModal";
import { NetWorthCard } from "./NetWorthCard";

function ContributionModal({ initial, month, onClose, onSave }: {
  initial?: Contribution;
  month: string;
  onClose: () => void;
  onSave: (c: Contribution) => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [amount, setAmount] = useState(initial ? moneyText(initial.amount) : "");
  const [freq, setFreq] = useState<"mensal" | "unica">(initial?.recurring ? "mensal" : "unica");
  const [start, setStart] = useState(initial?.start ?? month);
  const [end, setEnd] = useState(initial?.end ?? "");
  const [error, setError] = useState("");

  const submit = () => {
    const value = parseMoney(amount);
    if (!name.trim()) return setError("Informe a descrição do aporte.");
    if (!value) return setError("Informe um valor maior que zero.");
    if (!start) return setError("Informe o mês.");
    if (freq === "mensal" && end && end < start) return setError("O fim não pode ser antes do início.");
    onSave({
      id: initial?.id ?? newId(),
      name: name.trim(),
      amount: value,
      recurring: freq === "mensal",
      start,
      end: freq === "mensal" && end ? end : null,
    });
    onClose();
  };

  return (
    <Modal title={initial ? "Editar aporte" : "Adicionar aporte"} error={error} onClose={onClose} onSubmit={submit}>
      <Field label="Descrição" value={name} onChange={setName} maxLength={MAX_NAME} placeholder="Ex.: FIIs, Tesouro, aporte mensal" autoFocus />
      <Field label="Valor (R$)" value={amount} onChange={setAmount} inputMode="decimal" placeholder="300,00" />
      <Segmented label="Frequência" value={freq} onChange={setFreq} options={[["unica", "Só neste mês"], ["mensal", "Todo mês"]]} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={freq === "mensal" ? "Desde" : "Mês"} type="month" value={start} onChange={setStart} />
        {freq === "mensal" && <Field label="Até (opcional)" type="month" value={end} onChange={setEnd} />}
      </div>
      <p className="text-[11px] text-[var(--text-muted)]">
        Lance só o dinheiro que saiu da sua renda. Compra feita com a venda de outro ativo não é aporte novo.
      </p>
    </Modal>
  );
}

function WalletModal({ wallet, onClose, onSave }: { wallet: Wallet; onClose: () => void; onSave: (w: Wallet) => void }) {
  const [text, setText] = useState(wallet.url);
  const [error, setError] = useState("");
  return (
    <Modal
      title="Link do Investidor10"
      error={error}
      onClose={onClose}
      onSubmit={() => {
        const url = text.trim() === "" ? "" : parseWalletUrl(text);
        if (url === null) return setError("Use um link que comece com https://investidor10.com.br/");
        onSave({ ...wallet, url });
        onClose();
      }}
    >
      <Field label="Link da carteira" type="url" value={text} onChange={setText} maxLength={300} placeholder="https://investidor10.com.br/wallet/public/..." hint="Serve só para abrir a página. Os ativos são atualizados pela importação." autoFocus />
    </Modal>
  );
}

export function InvestmentsTab({ store, portfolio, month, current }: {
  store: FinanceStore;
  portfolio: ReturnType<typeof usePortfolio>;
  month: string;
  current: string;
}) {
  const [modal, setModal] = useState<{ initial?: Contribution } | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const { contributions, wallet } = store.data;
  const s = monthSummary(store.data, month);
  const { totals, loading, error } = portfolio;
  const known = !loading && !error;
  const sorted = [...contributions].sort((a, b) => Number(b.recurring) - Number(a.recurring) || b.start.localeCompare(a.start));

  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatTile label={`Aportes em ${fmtMonth(month)}`} value={fmtBRL(s.invested)} hint={s.income > 0 ? `${Math.round((s.invested / s.income) * 100)}% da renda` : undefined} />
        <StatTile label="Sobra antes dos aportes" value={fmtBRL(s.free)} tone={s.free < 0 ? "bad" : "neutral"} />
        <StatTile label="Valor da carteira" value={known ? fmtBRL(totals.current) : "—"} hint={known ? `${totals.count} ativo(s)` : undefined} />
        <StatTile
          label="Resultado da carteira"
          value={known ? fmtBRL(totals.pl) : "—"}
          tone={known && totals.pl > 0 ? "good" : known && totals.pl < 0 ? "bad" : "neutral"}
          hint={known ? `Custo de ${fmtBRL(totals.cost)}` : undefined}
        />
      </div>

      <Card
        title="Carteira"
        subtitle="Os ativos ficam na página Carteira; aqui eles entram na conta do patrimônio"
        action={<Link to="/" className={`${GHOST_BUTTON} shrink-0`}>Ver ativos</Link>}
      >
        <div className="flex flex-wrap items-center gap-2">
          <button className={PRIMARY_BUTTON} onClick={() => setImportOpen(true)} disabled={!known}><Upload size={15} /> Importar carteira</button>
          {wallet.url && (
            <a className={GHOST_BUTTON} href={wallet.url} target="_blank" rel="noopener noreferrer">
              <ExternalLink size={13} /> Abrir no Investidor10
            </a>
          )}
          <button className={GHOST_BUTTON} onClick={() => setLinkOpen(true)}><Link2 size={13} /> {wallet.url ? "Trocar link" : "Adicionar link do Investidor10"}</button>
        </div>
        {notice && <p role="status" className="text-sm text-[var(--text-secondary)]">{notice}</p>}
        <label className="flex items-start gap-2 text-sm text-[var(--text-secondary)]">
          <input
            type="checkbox"
            className="mt-0.5 accent-emerald-500"
            checked={wallet.includesReserve}
            onChange={(e) => store.setWallet({ ...wallet, includesReserve: e.target.checked })}
          />
          Minha reserva de emergência já está entre os ativos da carteira (não somar duas vezes)
        </label>
      </Card>

      <NetWorthCard store={store} portfolio={portfolio} month={current} />

      <Card
        title="Aportes"
        subtitle="Saem da sobra do mês, mas não contam como gasto"
        action={<button className={`${PRIMARY_BUTTON} shrink-0`} onClick={() => setModal({})}><Plus size={16} /> Aporte</button>}
      >
        {!sorted.length ? (
          <EmptyState>Nenhum aporte lançado. Cadastre o valor mensal ou os aportes avulsos.</EmptyState>
        ) : (
          <div className="relative overflow-x-auto">
            <table className="w-full text-sm min-w-[480px]">
              <thead>
                <tr className="text-xs text-[var(--text-muted)] border-b border-[var(--border)]">
                  <th className={`${TH} text-left`}>Descrição</th>
                  <th className={`${TH} text-left`}>Período</th>
                  <th className={`${TH} text-right`}>Valor</th>
                  <th className={TH}><span className="sr-only">Ações</span></th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((c) => (
                  <tr key={c.id} className="border-b border-[var(--border)] last:border-b-0">
                    <td className={`${TD} font-medium text-[var(--text-primary)]`}>{c.name}</td>
                    <td className={`${TD} text-[var(--text-secondary)]`}>
                      {c.recurring ? `Todo mês desde ${fmtMonth(c.start)}${c.end ? ` até ${fmtMonth(c.end)}` : ""}` : `Só em ${fmtMonth(c.start)}`}
                    </td>
                    <td className={`${TD} text-right text-[var(--text-primary)]`}>{fmtBRL(c.amount)}</td>
                    <td className={TD}>
                      <RowActions name={c.name} onEdit={() => setModal({ initial: c })} onRemove={() => store.removeContribution(c.id)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {modal && <ContributionModal {...modal} month={month} onClose={() => setModal(null)} onSave={store.saveContribution} />}
      {linkOpen && <WalletModal wallet={wallet} onClose={() => setLinkOpen(false)} onSave={store.setWallet} />}
      {importOpen && (
        <ImportWalletModal
          assets={portfolio.assets}
          onClose={() => setImportOpen(false)}
          onDone={async (message) => {
            setNotice(message);
            await portfolio.reload();
          }}
        />
      )}
    </>
  );
}
