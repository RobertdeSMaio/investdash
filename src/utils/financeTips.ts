import { fmtBRL } from "./assetMeta";
import {
  activeIn,
  addMonths,
  CATEGORIES,
  categoryTotals,
  debtStatus,
  diffMonths,
  fmtMonth,
  monthSummary,
  projection,
  round2,
  simulatePayoff,
  type FinanceData,
} from "./finance";
import type { Insight, Severity } from "./portfolioAnalysis";

export type HealthLevel = "sem_dados" | "vermelho" | "apertado" | "equilibrado" | "saudavel";

export interface Health {
  level: HealthLevel;
  title: string;
  detail: string;
}

export const LIMITS = {
  parcelsAttention: 0.3,
  parcelsAlert: 0.5,
  lifestyle: 0.3,
  highRate: 3,
  reserveMonths: 3,
};

const pct = (n: number) => `${Math.round(n * 100)}%`;

export function essentialCost(data: FinanceData, month: string): number {
  return round2(
    categoryTotals(data, month)
      .filter((c) => CATEGORIES[c.category].group !== "estilo")
      .reduce((s, c) => s + c.value, 0),
  );
}

export function financialHealth(data: FinanceData, month: string, today: string): Health {
  const s = monthSummary(data, month);
  if (s.income <= 0 || (s.out <= 0 && !data.debts.length)) {
    return {
      level: "sem_dados",
      title: "Faltam dados",
      detail: "Cadastre sua renda e seus gastos para ver o diagnóstico.",
    };
  }
  const commitment = s.parcels / s.income;
  const spare = s.free / s.income;
  const before = s.invested > 0 ? " antes dos aportes" : "";
  const late = data.debts.some((d) => debtStatus(d, today).overdue > 0);
  if (s.free < 0) {
    return {
      level: "vermelho",
      title: "No vermelho",
      detail: `As saídas passam da renda em ${fmtBRL(-s.free)} neste mês${s.invested > 0 ? ", sem contar os aportes" : ""}.`,
    };
  }
  if (s.balance < 0) {
    return {
      level: "apertado",
      title: "Apertado",
      detail: `As contas cabem na renda, mas os aportes passam do que sobra em ${fmtBRL(-s.balance)}.`,
    };
  }
  if (late || spare < 0.1 || commitment > LIMITS.parcelsAttention) {
    const why = late
      ? "há parcela em atraso"
      : commitment > LIMITS.parcelsAttention
        ? `as parcelas levam ${pct(commitment)} da renda`
        : `sobram só ${pct(spare)} da renda${before}`;
    return { level: "apertado", title: "Apertado", detail: `O mês fecha, mas ${why}.` };
  }
  if (spare < 0.2) {
    return { level: "equilibrado", title: "Equilibrado", detail: `Sobram ${pct(spare)} da renda no mês${before}.` };
  }
  return { level: "saudavel", title: "Saudável", detail: `Sobram ${pct(spare)} da renda${before} e as parcelas cabem no orçamento.` };
}

export function financeTips(data: FinanceData, month: string, today: string): Insight[] {
  const out: Insight[] = [];
  const add = (id: string, severity: Severity, title: string, detail: string) =>
    out.push({ id, severity, title, detail });
  const s = monthSummary(data, month);
  const cats = categoryTotals(data, month);
  const debts = data.debts.map((d) => debtStatus(d, today));
  const open = debts.filter((d) => !d.finished);

  if (s.income <= 0) {
    add("sem-renda", "atencao", "Cadastre sua renda", "Sem a renda do mês não dá para saber quanto sobra nem quanto as parcelas pesam.");
    return out;
  }

  const lifestyle = cats.filter((c) => CATEGORIES[c.category].group === "estilo");
  const topLifestyle = lifestyle[0];

  if (s.balance < 0 && s.invested > 0) {
    add(
      "aporte-maior",
      "alerta",
      `Faltam ${fmtBRL(-s.balance)} para fechar o mês com os aportes`,
      s.free > 0
        ? `Sobram ${fmtBRL(s.free)} e os aportes somam ${fmtBRL(s.invested)}. Para não faltar, o aporte precisa caber nessa sobra.`
        : `O mês já fecha sem sobra antes do aporte de ${fmtBRL(s.invested)}. Aportar assim costuma virar dívida.`,
    );
  } else if (s.balance < 0) {
    add(
      "deficit",
      "alerta",
      `Faltam ${fmtBRL(-s.balance)} para fechar o mês`,
      topLifestyle
        ? `Comece por ${CATEGORIES[topLifestyle.category].label.toLowerCase()} (${fmtBRL(topLifestyle.value)}), que é o maior gasto não essencial. Se não bastar, renegocie as parcelas antes de atrasar.`
        : "Os gastos são quase todos essenciais. Renegocie prazo ou valor das parcelas antes de atrasar.",
    );
  }

  const late = open.filter((d) => d.overdue > 0);
  if (late.length) {
    const total = round2(late.reduce((v, d) => v + d.overdueValue, 0));
    add(
      "atraso",
      "alerta",
      `${fmtBRL(total)} em parcelas vencidas`,
      `${late.map((d) => d.debt.name).join(", ")}. Pague primeiro o que está em atraso, porque multa e juros crescem. Se já pagou, marque em Contas.`,
    );
  }

  const commitment = s.parcels / s.income;
  if (commitment > LIMITS.parcelsAttention) {
    add(
      "comprometimento",
      commitment > LIMITS.parcelsAlert ? "alerta" : "atencao",
      `Parcelas levam ${pct(commitment)} da renda`,
      `Uma referência comum é ficar até ${pct(LIMITS.parcelsAttention)} (${fmtBRL(s.income * LIMITS.parcelsAttention)}). Evite novos parcelamentos até baixar disso.`,
    );
  }

  const tight = projection(data, addMonths(month, 1), 11).find((m) => m.income > 0 && m.balance < 0);
  if (s.balance >= 0 && tight) {
    add(
      "mes-negativo",
      "atencao",
      `${fmtMonth(tight.month)} pode fechar no negativo`,
      `Pelo que já está lançado, faltariam ${fmtBRL(-tight.balance)}. Separe o valor antes ou adie uma compra.`,
    );
  }

  const costly = open.filter((d) => d.debt.rate >= LIMITS.highRate).sort((a, b) => b.debt.rate - a.debt.rate);
  if (costly.length) {
    const d = costly[0];
    add(
      "juros-altos",
      "atencao",
      `${d.debt.name}: juros de ${String(d.debt.rate).replace(".", ",")}% ao mês`,
      "É a dívida que mais cresce. Priorize os adiantamentos nela e compare com um crédito mais barato (portabilidade ou renegociação).",
    );
  }

  const monthly = round2(
    data.contributions.filter((c) => c.recurring && activeIn(c, month)).reduce((v, c) => v + c.amount, 0),
  );
  if (monthly > 0 && open.length) {
    const base = simulatePayoff(data.debts, month, 0, "juros", false);
    const plan = simulatePayoff(data.debts, month, monthly, "juros", false);
    const gain = base.finish && plan.finish ? diffMonths(plan.finish, base.finish) : 0;
    const top = Math.max(...open.map((d) => d.debt.rate));
    const saved = round2(base.totalPaid - plan.totalPaid);
    if (gain > 0 || saved > 0) {
      add(
        "aporte-divida",
        top >= LIMITS.highRate ? "atencao" : "info",
        `Aporte de ${fmtBRL(monthly)} por mês ou adiantar parcelas?`,
        `Nas parcelas, esse valor levaria o fim das contas de ${fmtMonth(base.finish as string)} para ${fmtMonth(plan.finish as string)}` +
          (top > 0
            ? `, com cerca de ${fmtBRL(saved)} a menos em juros. Compare: sua dívida mais cara cobra ${String(top).replace(".", ",")}% ao mês.`
            : ". Informe os juros das contas para comparar com o rendimento dos investimentos."),
      );
    }
  }

  const lifestyleTotal = lifestyle.reduce((v, c) => v + c.value, 0);
  if (topLifestyle && lifestyleTotal / s.income > LIMITS.lifestyle) {
    add(
      "estilo",
      "atencao",
      `Gastos não essenciais em ${pct(lifestyleTotal / s.income)} da renda`,
      `O maior é ${CATEGORIES[topLifestyle.category].label.toLowerCase()}. Cortar 20% dele libera ${fmtBRL(topLifestyle.value * 0.2)} por mês.`,
    );
  }

  if (s.balance > 0 && open.length) {
    const extra = Math.floor(s.balance / 2);
    if (extra >= 1) {
      const base = simulatePayoff(data.debts, month, 0, "juros", false);
      const plan = simulatePayoff(data.debts, month, extra, "juros", true);
      const gain = base.finish && plan.finish ? diffMonths(plan.finish, base.finish) : 0;
      if (gain > 0) {
        add(
          "adiantar",
          "info",
          `Adiantar ${fmtBRL(extra)} por mês encurta ${gain} ${gain === 1 ? "mês" : "meses"}`,
          `Usando metade do que sobra, as contas acabam em ${fmtMonth(plan.finish as string)} em vez de ${fmtMonth(base.finish as string)}. Veja em Plano de quitação.`,
        );
      }
    }
  }

  const soon = open.filter((d) => d.overdue === 0 && diffMonths(month, d.end) <= 3);
  if (soon.length) {
    const freed = round2(soon.reduce((v, d) => v + d.parcel, 0));
    add(
      "alivio",
      "info",
      `${fmtBRL(freed)} por mês vão ser liberados em breve`,
      `${soon.map((d) => `${d.debt.name} (${fmtMonth(d.end)})`).join(", ")}. Já decida o destino: próxima dívida ou reserva.`,
    );
  }

  const essential = essentialCost(data, month);
  if (essential > 0) {
    const months = data.reserve / essential;
    if (months < LIMITS.reserveMonths) {
      add(
        "reserva",
        "info",
        data.reserve > 0 ? `Reserva cobre ${months.toFixed(1).replace(".", ",")} mês(es) de despesas` : "Sem reserva de emergência",
        `A meta inicial é ${LIMITS.reserveMonths} meses (${fmtBRL(essential * LIMITS.reserveMonths)}). Com dívida cara em aberto, junte um valor pequeno primeiro e foque em quitar.`,
      );
    }
  }

  if (s.extraIncome / s.income > 0.25) {
    add(
      "extras",
      "info",
      `Extras são ${pct(s.extraIncome / s.income)} da renda`,
      "Como podem não se repetir, evite contar com eles para gastos fixos. São ótimos para adiantar parcelas.",
    );
  }

  const order: Record<Severity, number> = { alerta: 0, atencao: 1, info: 2 };
  return out.sort((a, b) => order[a.severity] - order[b.severity]);
}
