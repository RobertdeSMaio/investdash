import { Plus } from "lucide-react";
import { useState } from "react";
import { newId, type FinanceStore } from "../../hooks/useFinance";
import { fmtBRL } from "../../utils/assetMeta";
import { CATEGORIES, fmtMonth, monthSummary, type Category, type Expense } from "../../utils/finance";
import { MAX_NAME, moneyText, parseMoney } from "../../utils/financeStorage";
import { Card, EmptyState, StatTile } from "../shared/ui";
import { Field, Modal, PRIMARY_BUTTON, RowActions, Segmented, SelectField, TD, TH } from "./form";

export const CATEGORY_OPTIONS = Object.entries(CATEGORIES).map(([k, c]) => [k, c.label]) as [Category, string][];

function ExpenseModal({ initial, month, onClose, onSave }: {
  initial?: Expense;
  month: string;
  onClose: () => void;
  onSave: (e: Expense) => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [category, setCategory] = useState<Category>(initial?.category ?? "alimentacao");
  const [amount, setAmount] = useState(initial ? moneyText(initial.amount) : "");
  const [freq, setFreq] = useState<"mensal" | "unica">(initial?.recurring ? "mensal" : "unica");
  const [start, setStart] = useState(initial?.start ?? month);
  const [end, setEnd] = useState(initial?.end ?? "");
  const [error, setError] = useState("");

  const submit = () => {
    const value = parseMoney(amount);
    if (!name.trim()) return setError("Informe a descrição do gasto.");
    if (!value) return setError("Informe um valor maior que zero.");
    if (!start) return setError("Informe o mês.");
    if (freq === "mensal" && end && end < start) return setError("O fim não pode ser antes do início.");
    onSave({
      id: initial?.id ?? newId(),
      name: name.trim(),
      category,
      amount: value,
      recurring: freq === "mensal",
      start,
      end: freq === "mensal" && end ? end : null,
    });
    onClose();
  };

  return (
    <Modal title={initial ? "Editar gasto" : "Adicionar gasto"} error={error} onClose={onClose} onSubmit={submit}>
      <Field label="Descrição" value={name} onChange={setName} maxLength={MAX_NAME} placeholder="Ex.: Mercado, aluguel, luz" autoFocus />
      <div className="grid grid-cols-2 gap-3">
        <SelectField label="Categoria" value={category} options={CATEGORY_OPTIONS} onChange={setCategory} />
        <Field label="Valor (R$)" value={amount} onChange={setAmount} inputMode="decimal" placeholder="250,00" />
      </div>
      <Segmented label="Frequência" value={freq} onChange={setFreq} options={[["unica", "Só neste mês"], ["mensal", "Todo mês"]]} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={freq === "mensal" ? "Desde" : "Mês"} type="month" value={start} onChange={setStart} />
        {freq === "mensal" && <Field label="Até (opcional)" type="month" value={end} onChange={setEnd} />}
      </div>
      <p className="text-[11px] text-[var(--text-muted)]">Compra parcelada ou empréstimo? Cadastre em Contas, para saber quando acaba.</p>
    </Modal>
  );
}

export function ExpensesTab({ store, month }: { store: FinanceStore; month: string }) {
  const [modal, setModal] = useState<{ initial?: Expense } | null>(null);
  const s = monthSummary(store.data, month);
  const list = store.data.expenses
    .filter((e) => (e.recurring ? e.start <= month && (!e.end || e.end >= month) : e.start === month))
    .sort((a, b) => Number(b.recurring) - Number(a.recurring) || b.amount - a.amount);

  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <StatTile label="Fixos do mês" value={fmtBRL(s.fixed)} />
        <StatTile label="Avulsos do mês" value={fmtBRL(s.variable)} />
        <StatTile label="Total de gastos" value={fmtBRL(s.fixed + s.variable)} hint="Sem as contas parceladas" />
      </div>
      <Card
        title={`Gastos de ${fmtMonth(month)}`}
        subtitle="Fixos (aluguel, luz) e avulsos (mercado, farmácia)"
        action={<button className={PRIMARY_BUTTON} onClick={() => setModal({})}><Plus size={16} /> Gasto</button>}
      >
        {!list.length ? (
          <EmptyState>Nenhum gasto lançado neste mês.</EmptyState>
        ) : (
          <div className="relative overflow-x-auto">
            <table className="w-full text-sm min-w-[560px]">
              <thead>
                <tr className="text-xs text-[var(--text-muted)] border-b border-[var(--border)]">
                  <th className={`${TH} text-left`}>Descrição</th>
                  <th className={`${TH} text-left`}>Categoria</th>
                  <th className={`${TH} text-left`}>Frequência</th>
                  <th className={`${TH} text-right`}>Valor</th>
                  <th className={TH}><span className="sr-only">Ações</span></th>
                </tr>
              </thead>
              <tbody>
                {list.map((e) => (
                  <tr key={e.id} className="border-b border-[var(--border)] last:border-b-0">
                    <td className={`${TD} font-medium text-[var(--text-primary)]`}>{e.name}</td>
                    <td className={`${TD} text-[var(--text-secondary)]`}>{CATEGORIES[e.category].label}</td>
                    <td className={`${TD} text-[var(--text-secondary)]`}>
                      {e.recurring ? (e.end ? `Todo mês até ${fmtMonth(e.end)}` : "Todo mês") : "Avulso"}
                    </td>
                    <td className={`${TD} text-right text-[var(--text-primary)]`}>{fmtBRL(e.amount)}</td>
                    <td className={TD}>
                      <RowActions name={e.name} onEdit={() => setModal({ initial: e })} onRemove={() => store.removeExpense(e.id)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {modal && <ExpenseModal {...modal} month={month} onClose={() => setModal(null)} onSave={store.saveExpense} />}
    </>
  );
}
