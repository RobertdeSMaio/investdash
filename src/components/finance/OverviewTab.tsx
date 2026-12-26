import { BarController, LineController, Chart as ChartJS } from "chart.js";
import { useMemo, useState } from "react";
import { Chart } from "react-chartjs-2";
import type { FinanceStore } from "../../hooks/useFinance";
import type { usePortfolio } from "../../hooks/usePortfolio";
import { fmtBRL } from "../../utils/assetMeta";
import {
  CATEGORIES,
  categoryTotals,
  debtStatus,
  fmtMonth,
  fmtMonthShort,
  monthSummary,
  projection,
} from "../../utils/finance";
import { moneyText, parseMoney } from "../../utils/financeStorage";
import { financeTips, financialHealth, LIMITS, type HealthLevel } from "../../utils/financeTips";
import { useChartTheme } from "../charts/chartTheme";
import { Card, EmptyState, SeverityBadge, StatTile } from "../shared/ui";
import { Field, GHOST_BUTTON, Modal } from "./form";
import { NetWorthCard } from "./NetWorthCard";

ChartJS.register(BarController, LineController);

const HEALTH_CLASS: Record<HealthLevel, string> = {
  sem_dados: "border-[var(--border)] text-[var(--text-secondary)]",
  vermelho: "border-red-500/40 text-red-400",
  apertado: "border-amber-500/40 text-amber-400",
  equilibrado: "border-blue-500/40 text-blue-400",
  saudavel: "border-emerald-500/40 text-emerald-400",
};

const compact = (v: number | string) => {
  const n = Number(v);
  return Math.abs(n) >= 1000 ? `R$${(n / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}k` : `R$${n.toFixed(0)}`;
};

function ReserveModal({ value, onClose, onSave }: { value: number; onClose: () => void; onSave: (n: number) => void }) {
  const [text, setText] = useState(value ? moneyText(value) : "");
  const [error, setError] = useState("");
  return (
    <Modal
      title="Reserva de emergência"
      error={error}
      onClose={onClose}
      onSubmit={() => {
        const n = text.trim() === "" ? 0 : parseMoney(text);
        if (n === null) return setError("Informe um valor válido.");
        onSave(n);
        onClose();
      }}
    >
      <Field label="Quanto você tem guardado (R$)" value={text} onChange={setText} inputMode="decimal" placeholder="1.000,00" hint="Só o que dá para usar a qualquer momento, sem contar investimentos de longo prazo." autoFocus />
    </Modal>
  );
}

export function OverviewTab({ store, portfolio, month, current, today }: {
  store: FinanceStore;
  portfolio: ReturnType<typeof usePortfolio>;
  month: string;
  current: string;
  today: string;
}) {
  const { data } = store;
  const chart = useChartTheme();
  const [reserveOpen, setReserveOpen] = useState(false);
  const s = useMemo(() => monthSummary(data, month), [data, month]);
  const health = useMemo(() => financialHealth(data, month, today), [data, month, today]);
  const tips = useMemo(() => financeTips(data, month, today), [data, month, today]);
  const cats = useMemo(() => categoryTotals(data, month), [data, month]);
  const months = useMemo(() => projection(data, month, 12), [data, month]);
  const debts = useMemo(
    () => data.debts.map((d) => debtStatus(d, today)).filter((d) => !d.finished).sort((a, b) => a.end.localeCompare(b.end)),
    [data, today],
  );

  const commitment = s.income > 0 ? s.parcels / s.income : null;
  const debtLeft = debts.reduce((v, d) => v + d.remaining, 0);
  const free = debts.length ? debts[debts.length - 1].end : null;
  const colors = { parcels: chart.classes.fii, fixed: chart.classes.acao, variable: chart.classes.stock, invested: chart.classes.etf };
  const maxCat = cats[0]?.value ?? 1;
  const hasFlow = months.some((m) => m.income || m.out || m.invested);

  const bar = (label: string, color: string, pick: (m: (typeof months)[number]) => number) => ({
    type: "bar" as const,
    label,
    data: months.map(pick),
    backgroundColor: color,
    borderColor: chart.surface,
    borderWidth: 1,
    stack: "out",
    maxBarThickness: 32,
  });

  return (
    <>
      <div className={`bg-[var(--bg-secondary)] border rounded-xl p-5 ${HEALTH_CLASS[health.level]}`}>
        <p className="text-xs text-[var(--text-muted)]">Situação em {fmtMonth(month)}</p>
        <p className="text-2xl font-bold">{health.title}</p>
        <p className="text-sm text-[var(--text-secondary)] mt-1">{health.detail}</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatTile label="Renda do mês" value={fmtBRL(s.income)} />
        <StatTile label="Saídas do mês" value={fmtBRL(s.out)} hint={s.advances > 0 ? `Inclui ${fmtBRL(s.advances)} de adiantamentos` : undefined} />
        <StatTile label="Aportes do mês" value={fmtBRL(s.invested)} hint={s.income > 0 && s.invested > 0 ? `${Math.round((s.invested / s.income) * 100)}% da renda` : undefined} />
        <StatTile label={s.balance >= 0 ? "Sobra no mês" : "Falta no mês"} value={fmtBRL(Math.abs(s.balance))} tone={s.income || s.out || s.invested ? (s.balance >= 0 ? "good" : "bad") : "neutral"} hint={s.invested > 0 ? `Antes dos aportes: ${fmtBRL(s.free)}` : undefined} />
        <StatTile label="Renda presa em parcelas" value={commitment != null ? `${Math.round(commitment * 100)}%` : "—"} tone={commitment != null && commitment > LIMITS.parcelsAttention ? "bad" : "neutral"} hint={`Referência: até ${LIMITS.parcelsAttention * 100}%`} />
        <StatTile label="Dívida em aberto" value={fmtBRL(debtLeft)} hint={`${debts.length} conta(s)`} />
        <StatTile label="Livre das parcelas em" value={free ? fmtMonth(free) : "—"} />
        <StatTile label="Reserva" value={fmtBRL(data.reserve)} />
      </div>

      <NetWorthCard
        store={store}
        portfolio={portfolio}
        month={current}
        action={<button onClick={() => setReserveOpen(true)} className={`${GHOST_BUTTON} shrink-0`}>Atualizar reserva</button>}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title="O que pode melhorar" subtitle="Calculado pelos seus lançamentos, do mais urgente ao menos">
          {tips.length ? (
            <ul className="flex flex-col gap-4">
              {tips.map((t) => (
                <li key={t.id} className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <SeverityBadge severity={t.severity} />
                    <span className="text-sm font-medium text-[var(--text-primary)]">{t.title}</span>
                  </div>
                  <p className="text-sm text-[var(--text-secondary)]">{t.detail}</p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState>Nenhum ponto de atenção neste mês.</EmptyState>
          )}
        </Card>

        <Card title="Para onde vai o dinheiro" subtitle={`Saídas de ${fmtMonth(month)} por categoria`}>
          {cats.length ? (
            <ul className="flex flex-col gap-3">
              {cats.map((c) => (
                <li key={c.category} className="text-sm">
                  <div className="flex justify-between gap-3 mb-1">
                    <span className="text-[var(--text-secondary)]">{CATEGORIES[c.category].label}</span>
                    <span className="text-[var(--text-primary)]">
                      {fmtBRL(c.value)}
                      <span className="text-[var(--text-muted)] ml-2">{Math.round((c.value / s.out) * 100)}%</span>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--bg-tertiary)] overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${(c.value / maxCat) * 100}%`, background: chart.primary }} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState>Nenhuma saída neste mês.</EmptyState>
          )}
        </Card>
      </div>

      <Card
        title="Próximos 12 meses"
        subtitle="Renda, saídas e aportes já lançados; gastos avulsos futuros não entram"
        action={
          <div className="flex flex-wrap justify-end gap-3 text-xs text-[var(--text-secondary)]">
            {[["Parcelas", colors.parcels], ["Fixos", colors.fixed], ["Avulsos e adiantamentos", colors.variable], ["Aportes", colors.invested]].map(([l, c]) => (
              <span key={l} className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: c }} />{l}</span>
            ))}
            <span className="flex items-center gap-1.5"><span className="w-5" style={{ borderTop: `2px solid ${chart.text}` }} />Renda</span>
          </div>
        }
      >
        {hasFlow ? (
          <div style={{ height: 280 }}>
            <Chart
              type="bar"
              aria-label="Gráfico de renda, saídas e aportes dos próximos 12 meses"
              data={{
                labels: months.map((m) => fmtMonthShort(m.month)),
                datasets: [
                  { type: "line" as const, label: "Renda", data: months.map((m) => m.income), borderColor: chart.text, backgroundColor: chart.text, borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, stepped: "middle" as const },
                  bar("Parcelas", colors.parcels, (m) => m.parcels),
                  bar("Fixos", colors.fixed, (m) => m.fixed),
                  bar("Avulsos e adiantamentos", colors.variable, (m) => m.variable + m.advances),
                  bar("Aportes", colors.invested, (m) => m.invested),
                ],
              }}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: "index", intersect: false },
                plugins: {
                  legend: { display: false },
                  tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${fmtBRL(c.parsed.y ?? 0)}` } },
                },
                scales: {
                  x: { stacked: true, ticks: { color: chart.text, font: { size: 11 } }, grid: { display: false } },
                  y: { stacked: true, beginAtZero: true, ticks: { color: chart.text, font: { size: 11 }, callback: compact }, grid: { color: chart.grid } },
                },
              }}
            />
          </div>
        ) : (
          <EmptyState>Cadastre renda e gastos para ver a projeção.</EmptyState>
        )}
      </Card>

      {debts.length > 0 && (
        <Card title="Quando cada conta acaba" subtitle="E quanto ela libera por mês">
          <ul className="flex flex-col divide-y divide-[var(--border)]">
            {debts.map((d) => (
              <li key={d.debt.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0">
                  <span className="block font-medium text-[var(--text-primary)] truncate">{d.debt.name}</span>
                  <span className="text-xs text-[var(--text-muted)]">{d.left} parcela(s) · {fmtBRL(d.remaining)}</span>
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
      {reserveOpen && <ReserveModal value={data.reserve} onClose={() => setReserveOpen(false)} onSave={store.setReserve} />}
    </>
  );
}
