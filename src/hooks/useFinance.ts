import { useCallback, useEffect, useRef, useState } from "react";
import { financeService, type RemoteFinance } from "../services/financeService";
import type { Advance, Contribution, Debt, Expense, FinanceData, Income, Wallet } from "../utils/finance";
import { EMPTY_LOCAL, isEmptyFinance, loadFinance, saveFinance, type LocalFinance } from "../utils/financeStorage";
import { useAuth } from "./useAuth";

const SAVE_DELAY_MS = 700;

/** carregando → salvo na conta; "local" = só neste navegador; "conflito" = outro aparelho gravou antes. */
export type SyncState = "carregando" | "salvando" | "salvo" | "local" | "conflito";

export const newId = () => crypto.randomUUID();

const upsert = <T extends { id: string }>(list: T[], item: T) =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];
const drop = <T extends { id: string }>(list: T[], id: string) => list.filter((x) => x.id !== id);
const isConflict = (err: unknown) => (err as { response?: { status?: number } })?.response?.status === 409;

export function useFinance() {
  const { user } = useAuth();
  const userId = user?.id;
  const [data, setData] = useState<FinanceData>(() => (userId ? loadFinance(userId) : EMPTY_LOCAL).data);
  const [saveFailed, setSaveFailed] = useState(false);
  const [sync, setSync] = useState<SyncState>("carregando");

  const local = useRef<LocalFinance>(EMPTY_LOCAL);
  const remote = useRef<RemoteFinance | null>(null);
  const session = useRef(0);
  const ready = useRef(false);
  const busy = useRef(false);
  const timer = useRef<number | undefined>(undefined);

  const store = useCallback(
    (next: LocalFinance) => {
      local.current = next;
      setData(next.data);
      if (userId) setSaveFailed(!saveFinance(userId, next));
    },
    [userId],
  );

  const push = useCallback(async () => {
    const mine = session.current;
    if (busy.current || !ready.current) return;
    busy.current = true;
    try {
      while (session.current === mine && local.current.dirty) {
        setSync("salvando");
        const sent = local.current.data;
        const version = await financeService.save(sent, local.current.version);
        if (session.current !== mine) return;
        store({ data: local.current.data, version, dirty: local.current.data !== sent });
      }
      if (session.current === mine) setSync("salvo");
    } catch (err) {
      if (session.current !== mine) return;
      if (!isConflict(err)) return setSync("local");
      ready.current = false;
      try {
        remote.current = await financeService.load();
        if (session.current === mine) setSync("conflito");
      } catch {
        if (session.current === mine) setSync("local");
      }
    } finally {
      if (session.current === mine) busy.current = false;
    }
  }, [store]);

  const pull = useCallback(async () => {
    const mine = session.current;
    setSync("carregando");
    try {
      const r = await financeService.load();
      if (session.current !== mine) return;
      const l = local.current;
      if (r.data && !l.dirty) {
        store({ data: r.data, version: r.version, dirty: false });
      } else if (r.data && l.version !== r.version) {
        remote.current = r;
        return setSync("conflito");
      } else if (!r.data) {
        store({ data: l.data, version: 0, dirty: !isEmptyFinance(l.data) });
      }
      ready.current = true;
      await push();
    } catch {
      if (session.current === mine) setSync("local");
    }
  }, [push, store]);

  useEffect(() => {
    session.current++;
    ready.current = false;
    busy.current = false;
    remote.current = null;
    local.current = userId ? loadFinance(userId) : EMPTY_LOCAL;
    setData(local.current.data);
    if (userId) void pull();
    return () => {
      window.clearTimeout(timer.current);
      session.current++;
    };
  }, [userId, pull]);

  const retry = useCallback(() => {
    if (ready.current) void push();
    else if (sync === "local") void pull();
  }, [push, pull, sync]);

  useEffect(() => {
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [retry]);

  const commit = (next: FinanceData) => {
    store({ ...local.current, data: next, dirty: true });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(retry, SAVE_DELAY_MS);
  };

  /** Resolve o conflito: "conta" descarta o que está neste aparelho; "aparelho" grava por cima. */
  const resolveConflict = (keep: "conta" | "aparelho") => {
    const r = remote.current;
    if (!r) return;
    remote.current = null;
    ready.current = true;
    if (keep === "conta" && r.data) {
      store({ data: r.data, version: r.version, dirty: false });
      setSync("salvo");
    } else {
      store({ data: local.current.data, version: r.version, dirty: true });
      void push();
    }
  };

  const editDebt = (id: string, change: (d: Debt) => Debt) =>
    commit({ ...data, debts: data.debts.map((d) => (d.id === id ? change(d) : d)) });

  return {
    data,
    saveFailed,
    sync,
    retry,
    resolveConflict,
    replaceAll: commit,
    saveIncome: (i: Income) => commit({ ...data, incomes: upsert(data.incomes, i) }),
    removeIncome: (id: string) => commit({ ...data, incomes: drop(data.incomes, id) }),
    saveExpense: (e: Expense) => commit({ ...data, expenses: upsert(data.expenses, e) }),
    removeExpense: (id: string) => commit({ ...data, expenses: drop(data.expenses, id) }),
    saveDebt: (d: Debt) => commit({ ...data, debts: upsert(data.debts, d) }),
    removeDebt: (id: string) => commit({ ...data, debts: drop(data.debts, id) }),
    setPaid: (id: string, paid: number) =>
      editDebt(id, (d) => ({ ...d, paid: Math.min(d.count, Math.max(d.financing?.paidAt ?? 0, paid)) })),
    addAdvance: (id: string, a: Advance) => editDebt(id, (d) => ({ ...d, advances: [...d.advances, a] })),
    removeAdvance: (id: string, advanceId: string) =>
      editDebt(id, (d) => {
        const at = d.advances.findIndex((a) => a.id === advanceId);
        const financing =
          d.financing && at >= 0 && at < d.financing.included
            ? { ...d.financing, included: d.financing.included - 1 }
            : d.financing;
        return { ...d, advances: drop(d.advances, advanceId), ...(financing && { financing }) };
      }),
    saveContribution: (c: Contribution) => commit({ ...data, contributions: upsert(data.contributions, c) }),
    removeContribution: (id: string) => commit({ ...data, contributions: drop(data.contributions, id) }),
    setWallet: (wallet: Wallet) => commit({ ...data, wallet }),
    setReserve: (reserve: number) => commit({ ...data, reserve }),
  };
}

export type FinanceStore = ReturnType<typeof useFinance>;
