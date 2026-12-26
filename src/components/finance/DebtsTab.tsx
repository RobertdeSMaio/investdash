import { Check, FastForward, Plus, Trash2, Undo2 } from "lucide-react";
import { useState } from "react";
import { newId, type FinanceStore } from "../../hooks/useFinance";
import { fmtBRL } from "../../utils/assetMeta";
import {
  addMonths,
  CATEGORIES,
  debtStatus,
  diffMonths,
  elapsedParcels,
  fmtDate,
  fmtMonth,
  parcelsOf,
  parcelValue,
  round2,
  type Advance,
  type Category,
  type Debt,
  type DebtStatus,
} from "../../utils/finance";
import { MAX_NAME, MAX_PARCELS, moneyText, parseMoney } from "../../utils/financeStorage";
import { Card, EmptyState, StatTile } from "../shared/ui";
import { CATEGORY_OPTIONS } from "./ExpensesTab";
import { Field, GHOST_BUTTON, Modal, PRIMARY_BUTTON, RowActions, Segmented, SelectField } from "./form";

const toInt = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v) : NaN);

function DebtModal({ initial, month, today, onClose, onSave }: {
  initial?: Debt;
  month: string;
  today: string;
  onClose: () => void;
  onSave: (d: Debt) => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [category, setCategory] = useState<Category>(initial?.category ?? "cartao");
  const [mode, setMode] = useState<"total" | "parcela">("total");
  const [amount, setAmount] = useState(initial ? moneyText(initial.total) : "");
  const [count, setCount] = useState(initial ? String(initial.count) : "");
  const [first, setFirst] = useState(initial?.first ?? month);
  const [dueDay, setDueDay] = useState(String(initial?.dueDay ?? 10));
  const [paid, setPaid] = useState(initial ? String(initial.paid) : "");
  const [rate, setRate] = useState(initial?.rate ? moneyText(initial.rate) : "");
  const [error, setError] = useState("");

  const n = toInt(count);
  const day = toInt(dueDay);
  const value = parseMoney(amount);
  const validPlan = n >= 1 && n <= MAX_PARCELS && !!value;
  const total = validPlan ? round2(mode === "total" ? value : value * n) : 0;
  const elapsed = first && n >= 1 && n <= MAX_PARCELS && day >= 1 && day <= 31 ? elapsedParcels(first, n, day, today) : 0;
  const paidCount = paid.trim() === "" ? elapsed : toInt(paid);

  const submit = () => {
    if (!name.trim()) return setError("Informe o nome da conta.");
    if (!value) return setError("Informe um valor maior que zero.");
    if (!(n >= 1 && n <= MAX_PARCELS)) return setError(`As parcelas devem ir de 1 a ${MAX_PARCELS}.`);
    if (!first) return setError("Informe o mês da primeira parcela.");
    if (!(day >= 1 && day <= 31)) return setError("O dia de vencimento vai de 1 a 31.");
    if (!(paidCount >= 0 && paidCount <= n)) return setError("As parcelas pagas não podem passar do total.");
    const r = rate.trim() === "" ? 0 : parseMoney(rate);
    if (r === null || r > 100) return setError("Informe os juros ao mês, por exemplo 1,99.");
    onSave({
      id: initial?.id ?? newId(),
      name: name.trim(),
      category,
      total,
      count: n,
      first,
      dueDay: day,
      paid: paidCount,
      rate: r,
      advances: initial?.advances ?? [],
    });
    onClose();
  };

  return (
    <Modal title={initial ? "Editar conta" : "Adicionar conta parcelada"} error={error} onClose={onClose} onSubmit={submit}>
      <Field label="Conta" value={name} onChange={setName} maxLength={MAX_NAME} placeholder="Ex.: Geladeira, empréstimo, carro" autoFocus />
      <SelectField label="Categoria" value={category} options={CATEGORY_OPTIONS} onChange={setCategory} />
      <Segmented label="Como informar o valor" value={mode} onChange={setMode} options={[["total", "Sei o valor total"], ["parcela", "Sei o valor da parcela"]]} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={mode === "total" ? "Valor total (R$)" : "Valor da parcela (R$)"} value={amount} onChange={setAmount} inputMode="decimal" placeholder={mode === "total" ? "2.400,00" : "200,00"} />
        <Field label="Dividido em (parcelas)" value={count} onChange={setCount} inputMode="numeric" placeholder="12" />
        <Field label="Primeira parcela" type="month" value={first} onChange={setFirst} />
        <Field label="Dia do vencimento" value={dueDay} onChange={setDueDay} inputMode="numeric" />
        <Field label="Parcelas já pagas" value={paid} onChange={setPaid} inputMode="numeric" placeholder={String(elapsed)} />
        <Field label="Juros ao mês % (opcional)" value={rate} onChange={setRate} inputMode="decimal" placeholder="0" />
      </div>
      {validPlan && first && (
        <p className="text-xs text-[var(--text-secondary)] bg-[var(--bg-tertiary)] rounded-lg px-3 py-2">
          {n}x de {fmtBRL(parcelValue({ total, count: n }))} · total {fmtBRL(total)} · acaba em{" "}
          <strong>{fmtMonth(addMonths(first, n - 1))}</strong>
        </p>
      )}
    </Modal>
  );
}

function AdvanceModal({ status, today, onClose, onSave }: {
  status: DebtStatus;
  today: string;
  onClose: () => void;
  onSave: (a: Advance) => void;
}) {
  const { debt } = status;
  const open = parcelsOf(debt).filter((p) => !p.paid);
  const [mode, setMode] = useState<"parcelas" | "valor">("parcelas");
  const [qty, setQty] = useState("1");
  const [amount, setAmount] = useState("");
  const [paid, setPaid] = useState("");
  const [date, setDate] = useState(today);
  const [error, setError] = useState("");

  const n = toInt(qty);
  const chosen = n >= 1 && n <= open.length ? open.slice(-n) : [];
  const typed = parseMoney(amount);
  const abated = mode === "parcelas" ? round2(chosen.reduce((s, p) => s + p.value, 0)) : typed ?? 0;
  const month = date.slice(0, 7);
  const estimate = round2(
    chosen.reduce((s, p) => s + p.value / Math.pow(1 + debt.rate / 100, Math.max(0, diffMonths(month || p.month, p.month))), 0),
  );
  const paidValue = mode === "valor" || paid.trim() === "" ? abated : parseMoney(paid);
  const draft: Advance = { id: "previa", date: date || today, abated, paid: paidValue ?? 0 };
  const valid = abated > 0 && abated <= status.remaining + 0.001;
  const after = valid ? debtStatus({ ...debt, advances: [...debt.advances, draft] }, today) : null;

  const submit = () => {
    if (!date || date > today) return setError("Informe a data em que o adiantamento foi pago.");
    if (mode === "parcelas" && !chosen.length) return setError(`Escolha de 1 a ${open.length} parcelas.`);
    if (!(abated > 0)) return setError("Informe um valor maior que zero.");
    if (!valid) return setError(`O saldo desta conta é ${fmtBRL(status.remaining)}.`);
    if (paidValue === null) return setError("Informe o valor pago.");
    if (paidValue > abated) return setError("O valor pago não pode passar do valor das parcelas.");
    onSave({ ...draft, id: newId(), date, paid: round2(paidValue) });
    onClose();
  };

  return (
    <Modal title={`Adiantar: ${debt.name}`} submitLabel="Lançar" error={error} onClose={onClose} onSubmit={submit}>
      <Segmented label="Tipo de adiantamento" value={mode} onChange={setMode} options={[["parcelas", "Parcelas do fim"], ["valor", "Um valor"]]} />
      <div className="grid grid-cols-2 gap-3">
        {mode === "parcelas" ? (
          <Field label={`Quantas (até ${open.length})`} value={qty} onChange={setQty} inputMode="numeric" autoFocus />
        ) : (
          <Field label="Valor pago (R$)" value={amount} onChange={setAmount} inputMode="decimal" placeholder="500,00" autoFocus />
        )}
        <Field label="Data do pagamento" type="date" max={today} value={date} onChange={setDate} />
      </div>
      {mode === "parcelas" && (
        <Field
          label="Quanto pagou por elas (R$)"
          value={paid}
          onChange={setPaid}
          inputMode="decimal"
          placeholder={moneyText(abated)}
          hint={
            debt.rate > 0 && estimate < abated
              ? `Valor cheio ${fmtBRL(abated)}. Com o desconto dos juros, a estimativa é ${fmtBRL(estimate)}. Confirme com o credor.`
              : "Se teve desconto, informe o valor que saiu do bolso."
          }
        />
      )}
      {after && (
        <p className="text-xs text-[var(--text-secondary)] bg-[var(--bg-tertiary)] rounded-lg px-3 py-2">
          {after.finished ? (
            <strong>Conta quitada.</strong>
          ) : (
            <>
              Saldo cai para {fmtBRL(after.remaining)} e a conta acaba em <strong>{fmtMonth(after.end)}</strong> (hoje: {fmtMonth(status.end)}).
            </>
          )}
        </p>
      )}
    </Modal>
  );
}

function DebtRow({ status, store, onEdit, onAdvance }: {
  status: DebtStatus;
  store: FinanceStore;
  onEdit: () => void;
  onAdvance: () => void;
}) {
  const { debt } = status;
  const pct = Math.round(status.progress * 100);
  return (
    <li className="border border-[var(--border)] rounded-xl p-4 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold text-[var(--text-primary)] break-words">{debt.name}</p>
          <p className="text-xs text-[var(--text-muted)]">
            {CATEGORIES[debt.category].label} · {debt.count}x de {fmtBRL(status.parcel)}
            {debt.rate > 0 && ` · ${moneyText(debt.rate)}% a.m.`}
          </p>
        </div>
        <RowActions name={debt.name} onEdit={onEdit} onRemove={() => store.removeDebt(debt.id)} />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
        <div>
          <p className="text-xs text-[var(--text-muted)]">Falta pagar</p>
          <p className="font-semibold text-[var(--text-primary)]">{fmtBRL(status.remaining)}</p>
        </div>
        <div>
          <p className="text-xs text-[var(--text-muted)]">Parcelas restantes</p>
          <p className="font-semibold text-[var(--text-primary)]">{status.left}</p>
        </div>
        <div>
          <p className="text-xs text-[var(--text-muted)]">{status.finished ? "Quitada em" : "Acaba em"}</p>
          <p className="font-semibold text-emerald-400">{fmtMonth(status.end)}</p>
          {status.monthsSaved > 0 && (
            <p className="text-[11px] text-[var(--text-muted)]">
              {status.monthsSaved} {status.monthsSaved === 1 ? "mês" : "meses"} antes
            </p>
          )}
        </div>
        <div>
          <p className="text-xs text-[var(--text-muted)]">Próximo vencimento</p>
          <p className={`font-semibold ${status.overdue ? "text-red-400" : "text-[var(--text-primary)]"}`}>
            {status.next ? fmtDate(status.next.date) : "—"}
          </p>
          {status.overdue > 0 && <p className="text-[11px] text-red-400">{status.overdue} em atraso</p>}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="flex-1 h-2 rounded-full bg-[var(--bg-tertiary)] overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Quanto de ${debt.name} já foi quitado`}>
          <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${pct}%` }} />
        </div>
        <span className="text-xs text-[var(--text-muted)] w-9 text-right">{pct}%</span>
      </div>

      <div className="flex flex-wrap gap-2">
        {!status.finished && (
          <>
            <button className={GHOST_BUTTON} onClick={() => store.setPaid(debt.id, debt.paid + 1)}>
              <Check size={13} /> Paguei a parcela {debt.paid + 1}
            </button>
            <button className={GHOST_BUTTON} onClick={onAdvance}>
              <FastForward size={13} /> Lançar adiantamento
            </button>
          </>
        )}
        {debt.paid > 0 && (
          <button className={GHOST_BUTTON} onClick={() => store.setPaid(debt.id, debt.paid - 1)}>
            <Undo2 size={13} /> Desfazer última
          </button>
        )}
      </div>

      {debt.advances.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-xs text-[var(--text-secondary)]">
            {debt.advances.length} adiantamento(s){status.discount > 0 && ` · desconto de ${fmtBRL(status.discount)}`}
          </summary>
          <ul className="mt-2 flex flex-col gap-1.5">
            {[...debt.advances].sort((a, b) => b.date.localeCompare(a.date)).map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 text-xs text-[var(--text-secondary)]">
                <span>{fmtDate(a.date)}</span>
                <span className="flex-1">
                  Pagou {fmtBRL(a.paid)}{a.abated > a.paid && ` e abateu ${fmtBRL(a.abated)}`}
                </span>
                <button
                  aria-label={`Remover adiantamento de ${fmtDate(a.date)}`}
                  onClick={() => confirm("Remover este adiantamento?") && store.removeAdvance(debt.id, a.id)}
                  className="p-1 text-[var(--text-muted)] hover:text-red-400"
                >
                  <Trash2 size={13} />
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

export function DebtsTab({ store, month, today }: { store: FinanceStore; month: string; today: string }) {
  const [editing, setEditing] = useState<{ initial?: Debt } | null>(null);
  const [advancing, setAdvancing] = useState<DebtStatus | null>(null);
  const list = store.data.debts
    .map((d) => debtStatus(d, today))
    .sort((a, b) => Number(a.finished) - Number(b.finished) || b.overdue - a.overdue || a.end.localeCompare(b.end));
  const open = list.filter((s) => !s.finished);

  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatTile label="Falta pagar" value={fmtBRL(open.reduce((s, d) => s + d.remaining, 0))} hint={`${open.length} conta(s) em aberto`} />
        <StatTile label="Parcelas por mês" value={fmtBRL(open.reduce((s, d) => s + d.parcel, 0))} hint="Soma das contas em aberto" />
        <StatTile label="Tudo quitado em" value={open.length ? fmtMonth(open.map((d) => d.end).sort().pop() as string) : "—"} />
        <StatTile label="Desconto com adiantamentos" value={fmtBRL(list.reduce((s, d) => s + d.discount, 0))} />
      </div>
      <Card
        title="Contas parceladas"
        subtitle="Da que acaba primeiro para a última"
        action={<button className={PRIMARY_BUTTON} onClick={() => setEditing({})}><Plus size={16} /> Conta</button>}
      >
        {!list.length ? (
          <EmptyState>Cadastre cada conta com o valor e em quantas vezes foi dividida. O fim é calculado sozinho.</EmptyState>
        ) : (
          <ul className="flex flex-col gap-3">
            {list.map((s) => (
              <DebtRow key={s.debt.id} status={s} store={store} onEdit={() => setEditing({ initial: s.debt })} onAdvance={() => setAdvancing(s)} />
            ))}
          </ul>
        )}
      </Card>
      {editing && <DebtModal {...editing} month={month} today={today} onClose={() => setEditing(null)} onSave={store.saveDebt} />}
      {advancing && (
        <AdvanceModal status={advancing} today={today} onClose={() => setAdvancing(null)} onSave={(a) => store.addAdvance(advancing.debt.id, a)} />
      )}
    </>
  );
}
