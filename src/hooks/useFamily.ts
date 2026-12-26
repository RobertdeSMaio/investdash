import { useCallback, useEffect, useRef, useState } from "react";
import { familyService, type FamilyState } from "../services/familyService";
import { useAuth } from "./useAuth";

/** Os dados do outro membro ficam só em memória, nunca no armazenamento do navegador. */
export function useFamily() {
  const { user } = useAuth();
  const userId = user?.id;
  const [state, setState] = useState<FamilyState | null>(null);
  const [error, setError] = useState(false);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const mine = ++latest.current;
    setError(false);
    try {
      const next = await familyService.load();
      if (latest.current === mine) setState(next);
    } catch {
      if (latest.current === mine) setError(true);
    }
  }, []);

  useEffect(() => {
    setState(null);
    if (userId) void reload();
    return () => {
      latest.current++;
    };
  }, [userId, reload]);

  return { state, error, reload };
}

export type FamilyStore = ReturnType<typeof useFamily>;
