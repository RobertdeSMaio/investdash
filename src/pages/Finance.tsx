import { ChevronLeft, ChevronRight, Cloud, CloudOff, Download, FileSpreadsheet, RefreshCw, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { DebtsTab } from "../components/finance/DebtsTab";
import { ExpensesTab } from "../components/finance/ExpensesTab";
import { GHOST_BUTTON } from "../components/finance/form";
import { FamilyTab } from "../components/finance/FamilyTab";
import { InvestmentsTab } from "../components/finance/InvestmentsTab";
import { IncomeTab } from "../components/finance/IncomeTab";
import { OverviewTab } from "../components/finance/OverviewTab";
import { PayoffTab } from "../components/finance/PayoffTab";
import { NavBar } from "../components/NavBar";
import { PageHeader } from "../components/shared/ui";
import { useFamily } from "../hooks/useFamily";
import { usePortfolio } from "../hooks/usePortfolio";
import { useFinance, type FinanceStore } from "../hooks/useFinance";
import { addMonths, dayOf, fmtMonth, monthOf } from "../utils/finance";
import { download, parseFinance, toCsv } from "../utils/financeStorage";

const TABS = [
  ["painel", "Painel"],
  ["renda", "Renda"],
  ["contas", "Contas"],
  ["gastos", "Gastos"],
  ["investimentos", "Investimentos"],
  ["plano", "Plano de quitação"],
  ["familia", "Família"],
] as const;
type Tab = (typeof TABS)[number][0];

const MAX_BACKUP_BYTES = 5 * 1024 * 1024;

function SyncStatus({ store }: { store: FinanceStore }) {
  if (store.sync === "conflito") {
    return (
      <div role="alert" className="text-sm border border-amber-500/30 bg-amber-500/10 rounded-lg px-4 py-3 flex flex-col gap-3">
        <p className="text-[var(--text-primary)]">
          Seus gastos foram alterados em outro aparelho. Escolha qual versão fica; a outra será descartada. Na dúvida, baixe
          um backup antes.
        </p>
        <div className="flex flex-wrap gap-2">
          <button className={GHOST_BUTTON} onClick={() => store.resolveConflict("conta")}>Usar a versão da conta</button>
          <button className={GHOST_BUTTON} onClick={() => store.resolveConflict("aparelho")}>Manter a deste aparelho</button>
        </div>
      </div>
    );
  }
  if (store.sync === "local") {
    return (
      <p role="status" className="text-xs text-amber-400 flex flex-wrap items-center gap-2">
        <CloudOff size={13} aria-hidden /> Salvo só neste navegador; não foi possível enviar para a sua conta.
        <button className="underline" onClick={store.retry}>Tentar de novo</button>
      </p>
    );
  }
  const busy = store.sync !== "salvo";
  const Icon = busy ? RefreshCw : Cloud;
  return (
    <p role="status" className="text-xs text-[var(--text-muted)] flex items-center gap-2">
      <Icon size={13} aria-hidden className={busy ? "animate-spin" : ""} />
      {store.sync === "carregando" ? "Carregando da sua conta..." : busy ? "Salvando..." : "Salvo na sua conta"}
    </p>
  );
}

export default function Finance() {
  const store = useFinance();
  const portfolio = usePortfolio();
  const family = useFamily();
  const invited = !!family.state?.received.length && !family.state.family;
  const [params, setParams] = useSearchParams();
  const now = new Date();
  const today = dayOf(now);
  const current = monthOf(now);
  const [month, setMonth] = useState(current);
  const [notice, setNotice] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const tab: Tab = TABS.find(([id]) => id === params.get("aba"))?.[0] ?? "painel";
  const showMonth = tab === "painel" || tab === "renda" || tab === "gastos" || tab === "investimentos" || (tab === "familia" && !!family.state?.family);

  const restore = async (file: File) => {
    let parsed = null;
    if (file.size <= MAX_BACKUP_BYTES) {
      try {
        parsed = parseFinance(JSON.parse(await file.text()));
      } catch {
        parsed = null;
      }
    }
    if (!parsed) return setNotice("Este arquivo não é um backup válido de Gastos.");
    const total = parsed.incomes.length + parsed.expenses.length + parsed.debts.length + parsed.contributions.length;
    if (!confirm(`Substituir os dados atuais pelos ${total} registro(s) do backup?`)) return;
    store.replaceAll(parsed);
    setNotice(`Backup restaurado: ${total} registro(s).`);
  };

  return (
    <div className="min-h-screen bg-[var(--bg-primary)]">
      <NavBar />
      <main className="max-w-6xl mx-auto px-4 py-8 flex flex-col gap-6">
        <PageHeader
          title="Controle de gastos"
          subtitle="Renda, contas, aportes e o caminho para sair das dívidas"
          action={
            <div className="flex flex-wrap gap-2">
              <button
                className={GHOST_BUTTON}
                onClick={() => download(`gastos-${today}.csv`, toCsv(store.data, today), "text/csv;charset=utf-8")}
              >
                <FileSpreadsheet size={13} /> Planilha
              </button>
              <button
                className={GHOST_BUTTON}
                onClick={() => download(`investdash-gastos-${today}.json`, JSON.stringify(store.data, null, 2), "application/json")}
              >
                <Download size={13} /> Backup
              </button>
              <button className={GHOST_BUTTON} onClick={() => fileRef.current?.click()}>
                <Upload size={13} /> Restaurar
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                aria-label="Arquivo de backup"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void restore(file);
                }}
              />
            </div>
          }
        />

        <SyncStatus store={store} />
        {store.saveFailed && (
          <p role="alert" className="text-sm text-red-400 border border-red-500/30 bg-red-500/10 rounded-lg px-4 py-3">
            Não foi possível guardar a cópia neste navegador. Baixe um backup antes de fechar a página.
          </p>
        )}
        {notice && <p role="status" className="text-sm text-[var(--text-secondary)]">{notice}</p>}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav className="flex gap-1 overflow-x-auto max-w-full" aria-label="Seções de gastos">
            {TABS.map(([id, label]) => (
              <button
                key={id}
                onClick={() => setParams(id === "painel" ? {} : { aba: id })}
                aria-current={tab === id ? "page" : undefined}
                className={`text-sm px-3 py-1.5 rounded-lg whitespace-nowrap transition ${
                  tab === id
                    ? "text-emerald-400 bg-emerald-500/10"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {label}
                {id === "familia" && invited && (
                  <span className="ml-1.5 text-[11px] text-amber-400">convite</span>
                )}
              </button>
            ))}
          </nav>
          {showMonth && (
            <div className="flex items-center gap-1">
              <button className={GHOST_BUTTON} onClick={() => setMonth((m) => addMonths(m, -1))} aria-label="Mês anterior">
                <ChevronLeft size={14} />
              </button>
              <span className="text-sm font-medium text-[var(--text-primary)] w-20 text-center" aria-live="polite">
                {fmtMonth(month)}
              </span>
              <button className={GHOST_BUTTON} onClick={() => setMonth((m) => addMonths(m, 1))} aria-label="Próximo mês">
                <ChevronRight size={14} />
              </button>
            </div>
          )}
        </div>

        {tab === "painel" && <OverviewTab store={store} portfolio={portfolio} month={month} current={current} today={today} />}
        {tab === "renda" && <IncomeTab store={store} month={month} />}
        {tab === "contas" && <DebtsTab store={store} month={current} today={today} />}
        {tab === "gastos" && <ExpensesTab store={store} month={month} />}
        {tab === "investimentos" && <InvestmentsTab store={store} portfolio={portfolio} month={month} current={current} />}
        {tab === "familia" && <FamilyTab store={store} family={family} month={month} today={today} />}
        {tab === "plano" && <PayoffTab store={store} month={current} />}
      </main>
    </div>
  );
}
