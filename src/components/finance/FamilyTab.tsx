import { Check, LogOut, Mail, RefreshCw, Users, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { FamilyStore } from "../../hooks/useFamily";
import type { FinanceStore } from "../../hooks/useFinance";
import { safeErrorMessage } from "../../services/api";
import { familyService, type FamilyState, type Partner } from "../../services/familyService";
import { fmtBRL } from "../../utils/assetMeta";
import {
  activeIn,
  CATEGORIES,
  categoryTotals,
  debtStatus,
  EMPTY_FINANCE,
  fmtMonth,
  monthSummary,
  parcelsOf,
  type Category,
  type FinanceData,
} from "../../utils/finance";
import { Card, EmptyState, Spinner, StatTile } from "../shared/ui";
import { Field, GHOST_BUTTON, PRIMARY_BUTTON, Segmented, TD, TH } from "./form";

const PERSON_COLORS = ["#3987e5", "#d95926"] as const;
const day = (iso: string) => new Date(iso).toLocaleDateString("pt-BR");
const firstName = (name: string) => name.trim().split(/\s+/)[0] || "Parceiro(a)";

function ShareIncome({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="flex items-start gap-2 text-sm text-[var(--text-secondary)]">
      <input type="checkbox" className="mt-0.5 accent-emerald-500" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      Mostrar também a minha renda
    </label>
  );
}

const SHARED_NOTE =
  "Vocês dois veem os gastos e as contas parceladas um do outro, com nome e valor. Ninguém edita o que é do outro. Investimentos, aportes e reserva não são compartilhados.";

function Invites({ state, run, busy }: {
  state: FamilyState;
  run: (action: () => Promise<unknown>, done: string) => Promise<boolean>;
  busy: boolean;
}) {
  const [email, setEmail] = useState("");
  const [share, setShare] = useState(false);
  const [acceptShare, setAcceptShare] = useState(false);

  return (
    <>
      {state.received.map((i) => (
        <Card key={i.id} title={`${i.name} convidou você`} subtitle={`${i.email} · vale até ${day(i.expiresAt)}`}>
          <p className="text-sm text-[var(--text-secondary)]">{SHARED_NOTE}</p>
          <ShareIncome checked={acceptShare} onChange={setAcceptShare} />
          <div className="flex flex-wrap gap-2">
            <button className={PRIMARY_BUTTON} disabled={busy} onClick={() => void run(() => familyService.accept(i.id, acceptShare), "Vocês agora são uma família.")}>
              <Check size={16} /> Aceitar
            </button>
            <button className={GHOST_BUTTON} disabled={busy} onClick={() => void run(() => familyService.removeInvite(i.id), "Convite recusado.")}>
              <X size={13} /> Recusar
            </button>
          </div>
        </Card>
      ))}

      {state.sent ? (
        <Card title="Convite enviado" subtitle={`${state.sent.email} · vale até ${day(state.sent.expiresAt)}`}>
          <p className="text-sm text-[var(--text-secondary)]">
            A outra pessoa precisa entrar no InvestDash com esse e-mail, confirmá-lo e aceitar em Gastos &gt; Família. Até lá, nada é compartilhado.
          </p>
          <div>
            <button className={GHOST_BUTTON} disabled={busy} onClick={() => void run(() => familyService.removeInvite((state.sent as { id: string }).id), "Convite cancelado.")}>
              <X size={13} /> Cancelar convite
            </button>
          </div>
        </Card>
      ) : (
        <Card title="Organizar os gastos a dois" subtitle="Convide seu par para verem os gastos juntos e de cada um">
          <form
            noValidate
            className="flex flex-col gap-4 max-w-xl"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                if (!(await familyService.invite(email.trim(), share))) return "Convite criado, mas o e-mail não saiu. Avise a pessoa para abrir Gastos > Família.";
              }, "Convite enviado.");
            }}
          >
            <Field label="E-mail da outra pessoa" type="email" value={email} onChange={setEmail} maxLength={254} placeholder="nome@email.com" hint="É o e-mail que ela usa, ou vai usar, no InvestDash." />
            <p className="text-sm text-[var(--text-secondary)]">{SHARED_NOTE}</p>
            <ShareIncome checked={share} onChange={setShare} />
            <div>
              <button type="submit" className={PRIMARY_BUTTON} disabled={busy || !email.trim()}><Mail size={16} /> Enviar convite</button>
            </div>
          </form>
        </Card>
      )}
    </>
  );
}

type View = "casal" | "eu" | "par";

interface Person {
  key: "eu" | "par";
  name: string;
  color: string;
  data: FinanceData;
  incomeShown: boolean;
}

interface Line {
  id: string;
  name: string;
  category: Category;
  detail: string;
  value: number;
  person: Person;
}

function linesOf(person: Person, month: string): Line[] {
  const { expenses, debts } = person.data;
  return [
    ...expenses.filter((e) => activeIn(e, month)).map((e) => ({
      id: e.id, name: e.name, category: e.category, detail: e.recurring ? "Todo mês" : "Avulso", value: e.amount, person,
    })),
    ...debts.flatMap((d) => [
      ...parcelsOf(d).filter((p) => p.month === month).map((p) => ({
        id: `${d.id}-${p.index}`, name: d.name, category: d.category, detail: `Parcela ${p.index + 1}/${d.count}`, value: p.value, person,
      })),
      ...d.advances.filter((a) => a.date.startsWith(month) && a.paid > 0).map((a) => ({
        id: a.id, name: d.name, category: d.category, detail: "Adiantamento", value: a.paid, person,
      })),
    ]),
  ];
}

function Dashboard({ people, month, today }: { people: [Person, Person]; month: string; today: string }) {
  const [view, setView] = useState<View>("casal");
  const shown = view === "casal" ? people : people.filter((p) => p.key === view);

  const v = useMemo(() => {
    const sums = shown.map((person) => ({ person, s: monthSummary(person.data, month) }));
    const cats = new Map<Category, number[]>();
    shown.forEach((p, i) =>
      categoryTotals(p.data, month).forEach((c) => {
        const row = cats.get(c.category) ?? shown.map(() => 0);
        row[i] += c.value;
        cats.set(c.category, row);
      }),
    );
    return {
      sums,
      out: sums.reduce((t, x) => t + x.s.out, 0),
      income: shown.every((p) => p.incomeShown) ? sums.reduce((t, x) => t + x.s.income, 0) : null,
      cats: [...cats].map(([category, values]) => ({ category, values, total: values.reduce((a, b) => a + b, 0) })).sort((a, b) => b.total - a.total),
      lines: shown.flatMap((p) => linesOf(p, month)).sort((a, b) => b.value - a.value),
      debts: shown
        .flatMap((person) => person.data.debts.map((d) => ({ person, d: debtStatus(d, today) })))
        .filter((x) => !x.d.finished)
        .sort((a, b) => a.d.end.localeCompare(b.d.end)),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [people, view, month, today]);

  const hidden = shown.filter((p) => !p.incomeShown).map((p) => p.name);
  const noIncome = hidden.length ? `${hidden.join(" e ")} não compartilha a renda` : undefined;
  const debtLeft = v.debts.reduce((t, x) => t + x.d.remaining, 0);
  const maxCat = v.cats[0]?.total || 1;
  const both = view === "casal";

  return (
    <>
      <Segmented<View>
        label="Ver gastos de"
        value={view}
        onChange={setView}
        options={[["casal", "Casal"], ["eu", "Eu"], ["par", people[1].name]]}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatTile label={`Saídas em ${fmtMonth(month)}`} value={fmtBRL(v.out)} />
        <StatTile label="Renda" value={v.income !== null ? fmtBRL(v.income) : "—"} hint={noIncome} />
        <StatTile
          label="Renda menos saídas"
          value={v.income !== null ? fmtBRL(v.income - v.out) : "—"}
          tone={v.income === null ? "neutral" : v.income >= v.out ? "good" : "bad"}
          hint={v.income !== null ? "Sem contar aportes" : undefined}
        />
        <StatTile label="Dívida em aberto" value={fmtBRL(debtLeft)} hint={`${v.debts.length} conta(s)`} />
      </div>

      <div className={`grid grid-cols-1 gap-6 ${both ? "lg:grid-cols-2" : ""}`}>
        {both && (
          <Card title="Quanto cada um paga" subtitle={`Saídas de ${fmtMonth(month)}`}>
            {v.out > 0 ? (
              <>
                <div className="flex h-3 gap-0.5 rounded-full overflow-hidden" aria-hidden>
                  {v.sums.filter((x) => x.s.out > 0).map(({ person, s }) => (
                    <div key={person.key} style={{ width: `${(s.out / v.out) * 100}%`, background: person.color }} />
                  ))}
                </div>
                <ul className="flex flex-col gap-3">
                  {v.sums.map(({ person, s }) => (
                    <li key={person.key} className="flex justify-between gap-3 text-sm">
                      <span className="flex items-start gap-2 text-[var(--text-secondary)]">
                        <span className="w-2.5 h-2.5 mt-1.5 rounded-sm shrink-0" style={{ background: person.color }} aria-hidden />
                        <span>
                          {person.name}
                          {person.incomeShown && s.income > 0 && (
                            <span className="block text-xs text-[var(--text-muted)]">{Math.round((s.out / s.income) * 100)}% da própria renda</span>
                          )}
                        </span>
                      </span>
                      <span className="text-[var(--text-primary)] shrink-0">
                        {fmtBRL(s.out)}
                        <span className="text-[var(--text-muted)] ml-2">{Math.round((s.out / v.out) * 100)}%</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <EmptyState>Nenhuma saída neste mês.</EmptyState>
            )}
          </Card>
        )}
        <Card title="Para onde vai o dinheiro" subtitle="Por categoria">
          {v.cats.length ? (
            <ul className="flex flex-col gap-3">
              {v.cats.map((c) => (
                <li key={c.category} className="text-sm">
                  <div className="flex justify-between gap-3 mb-1">
                    <span className="text-[var(--text-secondary)]">{CATEGORIES[c.category].label}</span>
                    <span className="text-[var(--text-primary)]">{fmtBRL(c.total)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--bg-tertiary)] overflow-hidden flex gap-0.5" aria-hidden>
                    {c.values.map((n, i) => n > 0 && <div key={shown[i].key} className="h-full" style={{ width: `${(n / maxCat) * 100}%`, background: shown[i].color }} />)}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState>Nenhuma saída neste mês.</EmptyState>
          )}
        </Card>
      </div>

      <Card title={`Lançamentos de ${fmtMonth(month)}`} subtitle="Se os dois lançarem a mesma conta, ela soma duas vezes; deixe só com quem paga">
        {v.lines.length ? (
          <div className="relative overflow-x-auto">
            <table className="w-full text-sm min-w-[520px]">
              <thead>
                <tr className="text-xs text-[var(--text-muted)] border-b border-[var(--border)]">
                  <th className={`${TH} text-left`}>Descrição</th>
                  <th className={`${TH} text-left`}>Quem</th>
                  <th className={`${TH} text-left`}>Categoria</th>
                  <th className={`${TH} text-right`}>Valor</th>
                </tr>
              </thead>
              <tbody>
                {v.lines.map((l) => (
                  <tr key={`${l.person.key}-${l.id}`} className="border-b border-[var(--border)] last:border-b-0">
                    <td className={`${TD} text-[var(--text-primary)]`}>
                      <span className="font-medium">{l.name}</span>
                      <span className="block text-xs text-[var(--text-muted)]">{l.detail}</span>
                    </td>
                    <td className={`${TD} text-[var(--text-secondary)]`}>{l.person.name}</td>
                    <td className={`${TD} text-[var(--text-secondary)]`}>{CATEGORIES[l.category].label}</td>
                    <td className={`${TD} text-right text-[var(--text-primary)]`}>{fmtBRL(l.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState>Nenhum lançamento neste mês.</EmptyState>
        )}
      </Card>

      {v.debts.length > 0 && (
        <Card title="Quando cada conta acaba" subtitle="E quanto ela libera por mês">
          <ul className="flex flex-col divide-y divide-[var(--border)]">
            {v.debts.map(({ person, d }) => (
              <li key={`${person.key}-${d.debt.id}`} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0">
                  <span className="block font-medium text-[var(--text-primary)] truncate">{d.debt.name}</span>
                  <span className="text-xs text-[var(--text-muted)]">{person.name} · {d.left} parcela(s) · {fmtBRL(d.remaining)}</span>
                </span>
                <span className="text-right shrink-0">
                  <span className="block font-semibold text-emerald-400">{fmtMonth(d.end)}</span>
                  <span className="text-xs text-[var(--text-muted)]">libera {fmtBRL(d.parcel)}/mês</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

const partnerData = (p: Partner): FinanceData => ({ ...EMPTY_FINANCE, expenses: p.expenses, debts: p.debts, incomes: p.incomes ?? [] });

export function FamilyTab({ store, family, month, today }: { store: FinanceStore; family: FamilyStore; month: string; today: string }) {
  const { state, error, reload } = family;
  const [notice, setNotice] = useState<{ text: string; bad: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const partner = state?.family?.partner;

  const people = useMemo<[Person, Person] | null>(
    () =>
      partner
        ? [
            { key: "eu", name: "Eu", color: PERSON_COLORS[0], data: store.data, incomeShown: true },
            { key: "par", name: firstName(partner.name), color: PERSON_COLORS[1], data: partnerData(partner), incomeShown: partner.incomes !== null },
          ]
        : null,
    [partner, store.data],
  );

  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setNotice(null);
    try {
      const text = await action();
      setNotice({ text: typeof text === "string" ? text : done, bad: false });
      return true;
    } catch (err) {
      setNotice({ text: safeErrorMessage(err, "Não foi possível concluir. Tente de novo."), bad: true });
      return false;
    } finally {
      await reload();
      setBusy(false);
    }
  };

  return (
    <>
      {notice && <p role={notice.bad ? "alert" : "status"} className={`text-sm ${notice.bad ? "text-red-400" : "text-[var(--text-secondary)]"}`}>{notice.text}</p>}
      {error && (
        <p role="alert" className="text-sm text-amber-400 flex flex-wrap items-center gap-3">
          Não foi possível carregar os dados da família.
          <button className={GHOST_BUTTON} onClick={() => void reload()}>Tentar de novo</button>
        </p>
      )}
      {!state && !error && <Spinner />}
      {state && !people && <Invites state={state} run={run} busy={busy} />}
      {state?.family && people && (
        <>
          <Dashboard people={people} month={month} today={today} />
          <Card
            title="Família"
            subtitle={`Você e ${state.family.partner.name}`}
            action={
              <button className={`${GHOST_BUTTON} shrink-0`} disabled={busy} onClick={() => void reload()}><RefreshCw size={13} /> Atualizar</button>
            }
          >
            <p className="text-sm text-[var(--text-secondary)] flex gap-2"><Users size={16} className="shrink-0 mt-0.5" aria-hidden /> {SHARED_NOTE}</p>
            <ShareIncome
              checked={state.family.shareIncome}
              disabled={busy}
              onChange={(v) => void run(() => familyService.setShareIncome(v), v ? "Sua renda agora aparece para a outra pessoa." : "Sua renda não aparece mais para a outra pessoa.")}
            />
            <div>
              <button
                className={GHOST_BUTTON}
                disabled={busy}
                onClick={() => confirm("Sair da família? Vocês deixam de ver os gastos um do outro. Seus lançamentos continuam na sua conta.") && void run(familyService.leave, "Você saiu da família.")}
              >
                <LogOut size={13} /> Sair da família
              </button>
            </div>
          </Card>
        </>
      )}
    </>
  );
}
