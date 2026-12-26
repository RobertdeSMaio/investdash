import { Plus } from "lucide-react";
import { useState } from "react";
import { newId, type FinanceStore } from "../../hooks/useFinance";
import { fmtBRL } from "../../utils/assetMeta";
import { fmtMonth, INCOME_LABELS, monthSummary, type Income, type IncomeKind } from "../../utils/finance";
import { MAX_NAME, moneyText, parseMoney } from "../../utils/financeStorage";
import { Card, EmptyState, StatTile } from "../shared/ui";
import { Field, Modal, PRIMARY_BUTTON, RowActions, Segmented, SelectField, TD, TH } from "./form";

const KINDS = Object.entries(INCOME_LABELS) as [IncomeKind, string][];

function IncomeModal({ initial, kind: startKind, month, onClose, onSave }: {
  initial?: Income;
  kind: IncomeKind;
  month: string;
  onClose: () => void;
  onSave: (i: Income) => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [kind, setKind] = useState<IncomeKind>(initial?.kind ?? startKind);
  const [amount, setAmount] = useState(initial ? moneyText(initial.amount) : "");
  const [freq, setFreq] = useState<"mensal" | "unica">((initial ? initial.recurring : startKind !== "extra") ? "mensal" : "unica");
  const [start, setStart] = useState(initial?.start ?? month);
  const [end, setEnd] = useState(initial?.end ?? "");
  const [error, setError] = useState("");

  const submit = () => {
    const value = parseMoney(amount);
    if (!name.trim()) return setError("Informe o trabalho ou a origem da renda.");
    if (!value) return setError("Informe um valor maior que zero.");
    if (!start) return setError("Informe o mês.");
    if (freq === "mensal" && end && end < start) return setError("O fim não pode ser antes do início.");
    onSave({
      id: initial?.id ?? newId(),
      name: name.trim(),
      kind,
      amount: value,
      recurring: freq === "mensal",
      start,
      end: freq === "mensal" && end ? end : null,
    });
    onClose();
  };

  return (
    <Modal title={initial ? "Editar renda" : "Adicionar renda"} error={error} onClose={onClose} onSubmit={submit}>
      <Field label="Trabalho ou origem" value={name} onChange={setName} maxLength={MAX_NAME} placeholder="Ex.: Empresa X, freela, bônus" autoFocus />
      <div className="grid grid-cols-2 gap-3">
        <SelectField label="Tipo" value={kind} options={KINDS} onChange={setKind} />
        <Field label="Valor líquido (R$)" value={amount} onChange={setAmount} inputMode="decimal" placeholder="3.500,00" />
      </div>
      <Segmented label="Frequência" value={freq} onChange={setFreq} options={[["mensal", "Todo mês"], ["unica", "Uma vez"]]} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={freq === "mensal" ? "Desde" : "Mês"} type="month" value={start} onChange={setStart} />
        {freq === "mensal" && <Field label="Até (opcional)" type="month" value={end} onChange={setEnd} />}
      </div>
      <p className="text-[11px] text-[var(--text-muted)]">Use o valor que cai na conta, já com os descontos.</p>
    </Modal>
  );
}

export function IncomeTab({ store, month }: { store: FinanceStore; month: string }) {
  const [modal, setModal] = useState<{ kind: IncomeKind; initial?: Income } | null>(null);
  const { incomes } = store.data;
  const s = monthSummary(store.data, month);
  const jobs = incomes.filter((i) => (i.kind === "clt" || i.kind === "pj") && i.recurring && i.start <= month && (!i.end || i.end >= month));
  const sorted = [...incomes].sort((a, b) => Number(b.recurring) - Number(a.recurring) || b.start.localeCompare(a.start));

  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <StatTile label={`Renda em ${fmtMonth(month)}`} value={fmtBRL(s.income)} />
        <StatTile label="Trabalhos ativos" value={String(jobs.length)} hint={`${jobs.filter((j) => j.kind === "clt").length} CLT`} />
        <StatTile label="Extras do mês" value={fmtBRL(s.extraIncome)} />
      </div>
      <Card
        title="Fontes de renda"
        subtitle="Um registro por trabalho, contrato ou extra"
        action={
          <div className="flex flex-wrap justify-end gap-2">
            <button className={PRIMARY_BUTTON} onClick={() => setModal({ kind: "clt" })}><Plus size={16} /> Trabalho</button>
            <button className={PRIMARY_BUTTON} onClick={() => setModal({ kind: "extra" })}><Plus size={16} /> Extra</button>
          </div>
        }
      >
        {!sorted.length ? (
          <EmptyState>Nenhuma renda cadastrada. Comece pelo salário do seu trabalho principal.</EmptyState>
        ) : (
          <div className="relative overflow-x-auto">
            <table className="w-full text-sm min-w-[560px]">
              <thead>
                <tr className="text-xs text-[var(--text-muted)] border-b border-[var(--border)]">
                  <th className={`${TH} text-left`}>Origem</th>
                  <th className={`${TH} text-left`}>Tipo</th>
                  <th className={`${TH} text-left`}>Período</th>
                  <th className={`${TH} text-right`}>Valor</th>
                  <th className={TH}><span className="sr-only">Ações</span></th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((i) => (
                  <tr key={i.id} className="border-b border-[var(--border)] last:border-b-0">
                    <td className={`${TD} font-medium text-[var(--text-primary)]`}>{i.name}</td>
                    <td className={`${TD} text-[var(--text-secondary)]`}>{INCOME_LABELS[i.kind]}</td>
                    <td className={`${TD} text-[var(--text-secondary)]`}>
                      {i.recurring ? `Todo mês desde ${fmtMonth(i.start)}${i.end ? ` até ${fmtMonth(i.end)}` : ""}` : `Só em ${fmtMonth(i.start)}`}
                    </td>
                    <td className={`${TD} text-right text-emerald-400`}>{fmtBRL(i.amount)}</td>
                    <td className={TD}>
                      <RowActions name={i.name} onEdit={() => setModal({ kind: i.kind, initial: i })} onRemove={() => store.removeIncome(i.id)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {modal && <IncomeModal {...modal} month={month} onClose={() => setModal(null)} onSave={store.saveIncome} />}
    </>
  );
}
