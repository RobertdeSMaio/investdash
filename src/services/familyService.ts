import type { Debt, Expense, Income } from "../utils/finance";
import { parseFinance } from "../utils/financeStorage";
import api from "./api";

export interface Partner {
  name: string;
  expenses: Expense[];
  debts: Debt[];
  /** null = a pessoa não compartilha a renda. */
  incomes: Income[] | null;
}

export interface FamilyInvite {
  id: string;
  email: string;
  expiresAt: string;
}

export interface FamilyState {
  family: { shareIncome: boolean; partner: Partner } | null;
  sent: FamilyInvite | null;
  received: (FamilyInvite & { name: string })[];
}

export const familyService = {
  async load(): Promise<FamilyState> {
    const { data } = await api.get("/family");
    const p = data.family?.partner;
    const parsed = p ? parseFinance({ incomes: p.incomes ?? [], expenses: p.expenses, debts: p.debts }) : null;
    if (p && !parsed) throw new Error("Dados inválidos.");
    return {
      family: p && parsed
        ? {
            shareIncome: data.family.shareIncome === true,
            partner: {
              name: String(p.name),
              expenses: parsed.expenses,
              debts: parsed.debts,
              incomes: p.incomes === null ? null : parsed.incomes,
            },
          }
        : null,
      sent: data.sent ?? null,
      received: Array.isArray(data.received) ? data.received : [],
    };
  },

  async invite(email: string, shareIncome: boolean): Promise<boolean> {
    const { data } = await api.post("/family/invites", { email, shareIncome });
    return data.emailSent === true;
  },
  accept: (id: string, shareIncome: boolean) => api.post(`/family/invites/${id}`, { shareIncome }),
  removeInvite: (id: string) => api.delete(`/family/invites/${id}`),
  setShareIncome: (shareIncome: boolean) => api.put("/family", { shareIncome }),
  leave: () => api.delete("/family"),
};
