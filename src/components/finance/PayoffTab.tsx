import { useMemo, useState } from "react";
import type { FinanceStore } from "../../hooks/useFinance";
import { fmtBRL } from "../../utils/assetMeta";
import { diffMonths, fmtMonth, monthSummary, round2, simulatePayoff, type Strategy } from "../../utils/finance";
import { moneyText, parseMoney } from "../../utils/financeStorage";
import { Card, EmptyState, StatTile } from "../shared/ui";
import { Field, Segmented, TD, TH } from "./form";

const HINT: Record<Strategy, string> = {
  juros: "O extra vai para a conta com maior juro. É a ordem que costuma economizar mais.",
  saldo: "O extra vai para a conta com menor saldo. Fecha contas mais rápido e libera parcelas antes.",
};

const months = (n: number) => `${n} ${n === 1 ? "mês" : "meses"}`;

export function PayoffTab({ store, month }: { store: FinanceStore; month: string }) {
  const { data } = store;
  const { balance, invested } = monthSummary(data, month);
  const spare = Math.max(0, balance);
  const [text, setText] = useState(moneyText(Math.floor(spare / 2)));
  const [strategy, setStrategy] = useState<Strategy>("juros");
  const [roll, setRoll] = useState(true);
  const extra = text.trim() === "" ? 0 : parseMoney(text);

  const base = useMemo(() => simulatePayoff(data.debts, month, 0, "juros", false), [data.debts, month]);
  const plan = useMemo(
    () => simulatePayoff(data.debts, month, extra ?? 0, strategy, roll),
    [data.debts, month, extra, strategy, roll],
  );

  if (!base.finish || !plan.finish) {
    return (
      <Card>
        <EmptyState>Nenhuma conta em aberto. Cadastre em Contas para simular a quitação.</EmptyState>
      </Card>
    );
  }

  const gain = diffMonths(plan.finish, base.finish);
  const saved = Math.max(0, round2(base.totalPaid - plan.totalPaid));
  const hasRate = data.debts.some((d) => d.rate > 0);

  return (
    <>
      <Card title="Simular quitação" subtitle="Nada é lançado aqui; é só uma simulação a partir deste mês">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field
            label="Extra por mês para adiantar (R$)"
            value={text}
            onChange={setText}
            inputMode="decimal"
            hint={
              extra === null
                ? "Valor inválido; usando R$ 0,00."
                : spare > 0
                  ? `Sobram ${fmtBRL(spare)} neste mês${invested > 0 ? `, já descontados ${fmtBRL(invested)} de aportes` : ""}.`
                  : invested > 0
                    ? `Neste mês não sobra dinheiro depois de ${fmtBRL(invested)} de aportes.`
                    : "Neste mês não sobra dinheiro."
            }
          />
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Qual conta primeiro</span>
            <Segmented
              label="Qual conta primeiro"
              value={strategy}
              onChange={setStrategy}
              options={[["juros", "Maior juro"], ["saldo", "Menor saldo"]]}
            />
            <p className="text-[11px] text-[var(--text-muted)]">{HINT[strategy]}</p>
          </div>
        </div>
        <label className="flex items-start gap-2 text-sm text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={roll}
            onChange={(e) => setRoll(e.target.checked)}
            className="mt-0.5 accent-emerald-500"
          />
          Quando uma conta acabar, usar a parcela dela para adiantar a próxima
        </label>
      </Card>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatTile label="Sem adiantar" value={fmtMonth(base.finish)} />
        <StatTile label="Com o plano" value={fmtMonth(plan.finish)} tone={gain > 0 ? "good" : "neutral"} />
        <StatTile label="Tempo ganho" value={gain > 0 ? months(gain) : "—"} tone={gain > 0 ? "good" : "neutral"} />
        <StatTile
          label="Economia estimada"
          value={fmtBRL(saved)}
          tone={saved > 0 ? "good" : "neutral"}
          hint={hasRate ? "Desconto dos juros" : "Informe os juros das contas"}
        />
      </div>

      <Card title="Ordem de quitação">
        <div className="relative overflow-x-auto">
          <table className="w-full text-sm min-w-[420px]">
            <thead>
              <tr className="text-xs text-[var(--text-muted)] border-b border-[var(--border)]">
                <th className={`${TH} text-left`}>Conta</th>
                <th className={`${TH} text-right`}>Sem adiantar</th>
                <th className={`${TH} text-right`}>Com o plano</th>
                <th className={`${TH} text-right`}>Antes</th>
              </tr>
            </thead>
            <tbody>
              {plan.order.map((o, i) => {
                const early = diffMonths(o.end, o.baseEnd);
                return (
                  <tr key={o.id} className="border-b border-[var(--border)] last:border-b-0">
                    <td className={`${TD} font-medium text-[var(--text-primary)]`}>{i + 1}. {o.name}</td>
                    <td className={`${TD} text-right text-[var(--text-secondary)]`}>{fmtMonth(o.baseEnd)}</td>
                    <td className={`${TD} text-right text-emerald-400`}>{fmtMonth(o.end)}</td>
                    <td className={`${TD} text-right text-[var(--text-secondary)]`}>{early > 0 ? months(early) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-[var(--text-muted)]">
          Estimativa educativa: adianta as últimas parcelas com desconto proporcional dos juros informados. O valor exato
          quem informa é o credor; peça o saldo para quitação antecipada.
        </p>
      </Card>
    </>
  );
}
