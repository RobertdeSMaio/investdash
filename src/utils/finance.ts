export type IncomeKind = "clt" | "pj" | "extra" | "beneficio" | "outro";
export type CategoryGroup = "essencial" | "estilo" | "credito";
export type Category =
  | "moradia"
  | "contas"
  | "alimentacao"
  | "transporte"
  | "saude"
  | "educacao"
  | "familia"
  | "lazer"
  | "compras"
  | "assinaturas"
  | "cartao"
  | "emprestimo"
  | "outros";

export interface Income {
  id: string;
  name: string;
  kind: IncomeKind;
  amount: number;
  recurring: boolean;
  start: string;
  end: string | null;
}

export interface Expense {
  id: string;
  name: string;
  category: Category;
  amount: number;
  recurring: boolean;
  start: string;
  end: string | null;
}

export interface Advance {
  id: string;
  date: string;
  /** Quanto saiu da dívida (valor cheio das parcelas adiantadas). */
  abated: number;
  /** Quanto foi pago de fato; a diferença é o desconto. */
  paid: number;
}

/**
 * Financiamento pela tabela Price. O saldo vem do banco; daí em diante o app calcula
 * juros e amortização. `total` da conta guarda parcela x quantidade.
 */
export interface Financing {
  /** Saldo devedor informado, já sem o que foi amortizado até ali. */
  balance: number;
  /** Quantas parcelas estavam pagas quando o saldo foi informado. */
  paidAt: number;
  /** Quantos adiantamentos (do início da lista) já estão descontados nesse saldo. */
  included: number;
}

export interface Debt {
  id: string;
  name: string;
  category: Category;
  total: number;
  count: number;
  first: string;
  dueDay: number;
  /** Parcelas já pagas na data normal. */
  paid: number;
  /** Juros ao mês, em %. */
  rate: number;
  advances: Advance[];
  financing?: Financing;
}

/** Dinheiro que sai do mês para os investimentos; não é gasto. */
export interface Contribution {
  id: string;
  name: string;
  amount: number;
  recurring: boolean;
  start: string;
  end: string | null;
}

export interface Wallet {
  /** Link da carteira no Investidor10; só abre a página, nada é lido de lá. */
  url: string;
  /** A reserva já está entre os ativos da carteira; evita contar duas vezes. */
  includesReserve: boolean;
}

export interface FinanceData {
  incomes: Income[];
  expenses: Expense[];
  debts: Debt[];
  contributions: Contribution[];
  reserve: number;
  wallet: Wallet;
}

export const EMPTY_FINANCE: FinanceData = {
  incomes: [],
  expenses: [],
  debts: [],
  contributions: [],
  reserve: 0,
  wallet: { url: "", includesReserve: false },
};

export const INCOME_LABELS: Record<IncomeKind, string> = {
  clt: "CLT",
  pj: "PJ / Autônomo",
  extra: "Extra",
  beneficio: "Benefício",
  outro: "Outro",
};

export const CATEGORIES: Record<Category, { label: string; group: CategoryGroup }> = {
  moradia: { label: "Moradia", group: "essencial" },
  contas: { label: "Contas da casa", group: "essencial" },
  alimentacao: { label: "Alimentação", group: "essencial" },
  transporte: { label: "Transporte", group: "essencial" },
  saude: { label: "Saúde", group: "essencial" },
  educacao: { label: "Educação", group: "essencial" },
  familia: { label: "Família", group: "essencial" },
  lazer: { label: "Lazer", group: "estilo" },
  compras: { label: "Compras", group: "estilo" },
  assinaturas: { label: "Assinaturas", group: "estilo" },
  cartao: { label: "Cartão de crédito", group: "credito" },
  emprestimo: { label: "Empréstimo / Financiamento", group: "credito" },
  outros: { label: "Outros", group: "estilo" },
};

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const sum = <T,>(list: T[], pick: (t: T) => number) => round2(list.reduce((s, t) => s + pick(t), 0));

export function monthOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function dayOf(d: Date): string {
  return `${monthOf(d)}-${String(d.getDate()).padStart(2, "0")}`;
}

const monthIndex = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1;

export function addMonths(m: string, n: number): string {
  const i = monthIndex(m) + n;
  return `${String(Math.floor(i / 12)).padStart(4, "0")}-${String((((i % 12) + 12) % 12) + 1).padStart(2, "0")}`;
}

export const diffMonths = (from: string, to: string) => monthIndex(to) - monthIndex(from);

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const fmtMonth = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]}/${m.slice(0, 4)}`;
export const fmtMonthShort = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}`;
export const fmtDate = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

export function dueDate(month: string, day: number): string {
  const last = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
  return `${month}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

export const activeIn = (x: { recurring: boolean; start: string; end: string | null }, m: string) =>
  x.recurring ? x.start <= m && (x.end === null || m <= x.end) : x.start === m;

export interface Parcel {
  index: number;
  month: string;
  value: number;
  paid: boolean;
  /** Quanto da parcela abate a dívida; o resto é juros e taxas. */
  principal: number;
  /** Seguros e taxas, que não têm desconto ao adiantar. */
  fee: number;
}

/** Valor da parcela; a última absorve a diferença de centavos da divisão. */
export const parcelValue = (d: Pick<Debt, "total" | "count">) => round2(d.total / d.count);

/** Parcela fixa (juros + amortização) da tabela Price; `rate` em % ao mês. */
export function pricePayment(balance: number, rate: number, n: number): number {
  const i = rate / 100;
  return i > 0 ? (balance * i) / (1 - Math.pow(1 + i, -n)) : balance / n;
}

/** Amortizações extras reduzem o prazo: a parcela continua igual e a conta acaba antes. */
function financingParcels(d: Debt, f: Financing): Parcel[] {
  const parcel = parcelValue(d);
  const list: Parcel[] = Array.from({ length: f.paidAt }, (_, i) => ({
    index: i, month: addMonths(d.first, i), value: parcel, paid: true, principal: 0, fee: 0,
  }));
  const i = d.rate / 100;
  const payment = pricePayment(f.balance, d.rate, d.count - f.paidAt);
  const fee = Math.max(0, parcel - payment);
  const extra = d.advances.slice(f.included).sort((a, b) => a.date.localeCompare(b.date));
  let balance = f.balance;
  for (let index = f.paidAt; index < d.count; index++) {
    const month = addMonths(d.first, index);
    const due = dueDate(month, d.dueDay);
    while (extra.length && extra[0].date <= due) balance -= (extra.shift() as Advance).abated;
    if (balance < 0.01) break;
    const interest = balance * i;
    const principal = index === d.count - 1 ? balance : Math.min(balance, payment - interest);
    list.push({ index, month, value: round2(principal + interest + fee), paid: index < d.paid, principal, fee });
    balance -= principal;
  }
  return list;
}

/** Parcelas que ainda existem, já sem o que foi adiantado (abatido de trás para frente). */
export function parcelsOf(d: Debt): Parcel[] {
  if (d.financing) return financingParcels(d, d.financing);
  const base = parcelValue(d);
  const list: Parcel[] = Array.from({ length: d.count }, (_, i) => ({
    index: i,
    month: addMonths(d.first, i),
    value: i === d.count - 1 ? round2(d.total - base * (d.count - 1)) : base,
    paid: i < d.paid,
    principal: 0,
    fee: 0,
  }));
  let abate = sum(d.advances, (a) => a.abated);
  for (let i = list.length - 1; i >= d.paid && abate > 0; i--) {
    const cut = Math.min(abate, list[i].value);
    list[i].value = round2(list[i].value - cut);
    abate = round2(abate - cut);
  }
  return list.filter((p) => p.value > 0).map((p) => ({ ...p, principal: p.value }));
}

export interface DebtStatus {
  debt: Debt;
  parcel: number;
  /** Quanto falta: soma das parcelas ou, em financiamento, o saldo devedor. */
  remaining: number;
  left: number;
  end: string;
  originalEnd: string;
  monthsSaved: number;
  finished: boolean;
  next: { month: string; date: string; value: number } | null;
  overdue: number;
  overdueValue: number;
  discount: number;
  progress: number;
}

export function debtStatus(d: Debt, today: string): DebtStatus {
  const parcels = parcelsOf(d);
  const open = parcels.filter((p) => !p.paid);
  const late = open.filter((p) => dueDate(p.month, d.dueDay) < today);
  const originalEnd = addMonths(d.first, d.count - 1);
  const remaining = sum(open, (p) => p.principal);
  const lastAdvance = d.advances.map((a) => a.date.slice(0, 7)).sort().pop();
  const lastRegular = d.paid > 0 ? addMonths(d.first, d.paid - 1) : null;
  const end = open.length
    ? open[open.length - 1].month
    : ([lastAdvance, lastRegular].filter(Boolean).sort().pop() as string | undefined) ?? originalEnd;
  return {
    debt: d,
    parcel: parcelValue(d),
    remaining,
    left: open.length,
    end,
    originalEnd,
    monthsSaved: Math.max(0, diffMonths(end, originalEnd)),
    finished: open.length === 0,
    next: open.length
      ? { month: open[0].month, date: dueDate(open[0].month, d.dueDay), value: open[0].value }
      : null,
    overdue: late.length,
    overdueValue: sum(late, (p) => p.value),
    discount: sum(d.advances, (a) => a.abated - a.paid),
    progress: d.financing
      ? (parcels.length - open.length) / Math.max(1, parcels.length)
      : d.total > 0 ? Math.min(1, Math.max(0, (d.total - remaining) / d.total)) : 0,
  };
}

/** Quantas parcelas já teriam vencido até hoje; usado para sugerir o campo "já pagas". */
export function elapsedParcels(first: string, count: number, day: number, today: string): number {
  let n = 0;
  while (n < count && dueDate(addMonths(first, n), day) < today) n++;
  return n;
}

export interface MonthSummary {
  month: string;
  income: number;
  extraIncome: number;
  fixed: number;
  variable: number;
  parcels: number;
  advances: number;
  out: number;
  /** Aportes do mês; ficam fora de `out`. */
  invested: number;
  /** Renda menos saídas, antes dos aportes. */
  free: number;
  /** O que sobra depois dos aportes. */
  balance: number;
}

export function monthSummary(data: FinanceData, month: string): MonthSummary {
  const incomes = data.incomes.filter((i) => activeIn(i, month));
  const expenses = data.expenses.filter((e) => activeIn(e, month));
  const income = sum(incomes, (i) => i.amount);
  const fixed = sum(expenses.filter((e) => e.recurring), (e) => e.amount);
  const variable = sum(expenses.filter((e) => !e.recurring), (e) => e.amount);
  const parcels = sum(data.debts, (d) => sum(parcelsOf(d).filter((p) => p.month === month), (p) => p.value));
  const advances = sum(data.debts, (d) => sum(d.advances.filter((a) => a.date.startsWith(month)), (a) => a.paid));
  const out = round2(fixed + variable + parcels + advances);
  const invested = sum(data.contributions.filter((c) => activeIn(c, month)), (c) => c.amount);
  const free = round2(income - out);
  return {
    month,
    income,
    extraIncome: sum(incomes.filter((i) => i.kind === "extra" || !i.recurring), (i) => i.amount),
    fixed,
    variable,
    parcels,
    advances,
    out,
    invested,
    free,
    balance: round2(free - invested),
  };
}

export const projection = (data: FinanceData, from: string, months: number) =>
  Array.from({ length: months }, (_, i) => monthSummary(data, addMonths(from, i)));

export interface NetWorth {
  investments: number;
  reserve: number;
  debts: number;
  net: number;
  /** Em 12 meses, só com aportes e parcelas já lançados, sem rendimento. */
  nextAdded: number;
  nextDebts: number;
  nextNet: number;
}

export function netWorth(data: FinanceData, investments: number, month: string): NetWorth {
  const reserve = data.wallet.includesReserve ? 0 : data.reserve;
  const open = data.debts.flatMap((d) => parcelsOf(d).filter((p) => !p.paid));
  const debts = sum(open, (p) => p.principal);
  const nextAdded = sum(projection(data, addMonths(month, 1), 12), (m) => m.invested);
  const nextDebts = sum(open.filter((p) => p.month > addMonths(month, 12)), (p) => p.principal);
  return {
    investments: round2(investments),
    reserve,
    debts,
    net: round2(investments + reserve - debts),
    nextAdded,
    nextDebts,
    nextNet: round2(investments + reserve + nextAdded - nextDebts),
  };
}

export interface CategoryTotal {
  category: Category;
  value: number;
}

export function categoryTotals(data: FinanceData, month: string): CategoryTotal[] {
  const map = new Map<Category, number>();
  const add = (c: Category, v: number) => v > 0 && map.set(c, round2((map.get(c) ?? 0) + v));
  data.expenses.filter((e) => activeIn(e, month)).forEach((e) => add(e.category, e.amount));
  data.debts.forEach((d) => {
    add(d.category, sum(parcelsOf(d).filter((p) => p.month === month), (p) => p.value));
    add(d.category, sum(d.advances.filter((a) => a.date.startsWith(month)), (a) => a.paid));
  });
  return [...map].map(([category, value]) => ({ category, value })).sort((a, b) => b.value - a.value);
}

export type Strategy = "juros" | "saldo";

export interface PayoffPlan {
  order: { id: string; name: string; end: string; baseEnd: string }[];
  finish: string | null;
  totalPaid: number;
}

const MAX_MONTHS = 720;

/**
 * Simula o pagamento mês a mês. O extra quita parcelas do fim da dívida-alvo com desconto
 * proporcional dos juros: valor / (1 + i)^n, n = meses de antecedência.
 * Com `roll`, a parcela de uma conta que acabou passa a adiantar a próxima.
 */
export function simulatePayoff(
  debts: Debt[],
  start: string,
  extra: number,
  strategy: Strategy,
  roll: boolean,
): PayoffPlan {
  const work = debts
    .map((d) => ({
      id: d.id,
      name: d.name,
      rate: d.rate / 100,
      end: "",
      open: parcelsOf(d)
        .filter((p) => !p.paid)
        .map((p) => ({ month: p.month < start ? start : p.month, value: p.value, principal: p.principal, fee: p.fee })),
    }))
    .filter((d) => d.open.length > 0);
  const baseEnd = new Map(work.map((d) => [d.id, d.open[d.open.length - 1].month]));
  const nextMonth = addMonths(start, 1);
  const budget = work.reduce((s, d) => s + (d.open[0].month <= nextMonth ? d.open[0].value : 0), 0);
  let totalPaid = 0;

  for (let t = 0; t < MAX_MONTHS && work.some((d) => d.open.length); t++) {
    const month = addMonths(start, t);
    let due = 0;
    for (const d of work) {
      const now = d.open.filter((p) => p.month <= month);
      if (!now.length) continue;
      due += now.reduce((s, p) => s + p.value, 0);
      d.open = d.open.filter((p) => p.month > month);
      if (!d.open.length) d.end = month;
    }
    totalPaid += due;

    let cash = extra + (roll && t > 0 ? Math.max(0, budget - due) : 0);
    while (cash >= 0.01) {
      const saldo = (d: (typeof work)[number]) => d.open.reduce((s, p) => s + p.principal, 0);
      const target = work
        .filter((d) => d.open.length)
        .sort((a, b) => (strategy === "juros" ? b.rate - a.rate || saldo(a) - saldo(b) : saldo(a) - saldo(b) || b.rate - a.rate))[0];
      if (!target) break;
      const last = target.open[target.open.length - 1];
      const factor = Math.pow(1 + target.rate, diffMonths(month, last.month));
      const price = Math.max(0, last.value - last.fee) / factor;
      if (cash >= price - 0.005) {
        cash -= price;
        totalPaid += price;
        target.open.pop();
        if (!target.open.length) target.end = month;
      } else {
        last.principal *= 1 - cash / price;
        last.value -= cash * factor;
        totalPaid += cash;
        cash = 0;
      }
    }
  }

  const order = work
    .map((d) => ({ id: d.id, name: d.name, end: d.end, baseEnd: baseEnd.get(d.id) as string }))
    .sort((a, b) => a.end.localeCompare(b.end));
  return { order, finish: order.length ? order[order.length - 1].end : null, totalPaid: round2(totalPaid) };
}
