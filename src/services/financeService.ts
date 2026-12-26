import api from "./api";
import type { FinanceData } from "../utils/finance";
import { parseFinance } from "../utils/financeStorage";

export interface RemoteFinance {
  data: FinanceData | null;
  version: number;
}

const toVersion = (v: unknown) => {
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0) throw new Error("Versão inválida.");
  return v;
};

export const financeService = {
  async load(): Promise<RemoteFinance> {
    const { data } = await api.get("/finance");
    const version = toVersion(data?.version);
    const parsed = data.data == null ? null : parseFinance(data.data);
    if (data.data != null && !parsed) throw new Error("Dados inválidos.");
    return { data: parsed, version };
  },

  async save(data: FinanceData, baseVersion: number): Promise<number> {
    const res = await api.put("/finance", { data, baseVersion });
    return toVersion(res.data?.version);
  },
};
