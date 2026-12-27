import type { FinanceStore } from "../../hooks/useFinance";
import type { usePortfolio } from "../../hooks/usePortfolio";
import { fmtBRL } from "../../utils/assetMeta";
import { addMonths, fmtMonth, netWorth } from "../../utils/finance";
import { Card, EmptyState } from "../shared/ui";
import { GHOST_BUTTON } from "./form";

const Row = ({ label, value, hint, strong }: { label: string; value: string; hint?: string; strong?: boolean }) => (
  <div className={`flex justify-between gap-3 text-sm ${strong ? "border-t border-[var(--border)] pt-3" : ""}`}>
    <dt className="min-w-0 text-[var(--text-secondary)]">
      {label}
      {hint && <span className="block text-xs text-[var(--text-muted)]">{hint}</span>}
    </dt>
    <dd className={`shrink-0 text-[var(--text-primary)] ${strong ? "text-lg font-bold" : "font-medium"}`}>{value}</dd>
  </div>
);

export function NetWorthCard({ store, portfolio, month, action }: {
  store: FinanceStore;
  portfolio: ReturnType<typeof usePortfolio>;
  month: string;
  action?: React.ReactNode;
}) {
  const { positions, totals, loading, error, quotesLoaded, reload } = portfolio;
  const title = "Patrimônio líquido";
  const subtitle = "O que você tem menos o que ainda deve";

  if (error) {
    return (
      <Card title={title} subtitle={subtitle} action={action}>
        <p role="alert" className="text-sm text-amber-400 flex flex-wrap items-center gap-3">
          Não foi possível carregar a sua carteira, então o patrimônio não foi calculado.
          <button className={GHOST_BUTTON} onClick={() => void reload()}>Tentar de novo</button>
        </p>
      </Card>
    );
  }
  if (loading) {
    return (
      <Card title={title} subtitle={subtitle} action={action}>
        <EmptyState>Carregando a carteira...</EmptyState>
      </Card>
    );
  }

  const w = netWorth(store.data, totals.current, month);
  const noQuote = positions.filter((p) => p.currentPrice === undefined).length;
  const covered = w.debts > 0 ? Math.round((w.investments / w.debts) * 100) : null;

  return (
    <Card title={title} subtitle={subtitle} action={action}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-6">
        <dl className="flex flex-col gap-3">
          <Row
            label="Investimentos"
            value={fmtBRL(w.investments)}
            hint={quotesLoaded && noQuote ? `${noQuote} de ${positions.length} ativo(s) pelo preço médio, sem cotação` : undefined}
          />
          <Row
            label="Reserva"
            value={fmtBRL(w.reserve)}
            hint={store.data.wallet.includesReserve ? "Já está dentro dos investimentos" : undefined}
          />
          <Row label="Dívida em aberto" value={`− ${fmtBRL(w.debts)}`} hint={covered !== null ? `Os investimentos equivalem a ${covered}% dela` : undefined} />
          <Row label="Patrimônio líquido hoje" value={fmtBRL(w.net)} strong />
        </dl>
        <dl className="flex flex-col gap-3">
          <Row label="Aportes nos próximos 12 meses" value={`+ ${fmtBRL(w.nextAdded)}`} />
          <Row label="Dívida paga até lá" value={`+ ${fmtBRL(w.debts - w.nextDebts)}`} hint="Em financiamento, só a parte que não é juros" />
          <Row label={`Patrimônio líquido em ${fmtMonth(addMonths(month, 12))}`} value={fmtBRL(w.nextNet)} strong />
          <p className="text-xs text-[var(--text-muted)]">
            Só com os aportes e as parcelas já lançados. Não considera rendimento, queda dos investimentos nem sobras do mês.
          </p>
        </dl>
      </div>
    </Card>
  );
}
