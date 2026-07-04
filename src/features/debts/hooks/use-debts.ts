"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { getFirebaseDb } from "@/shared/lib/firebase";
import {
  listenDebts,
  createDebt,
  updateDebt,
  recordDebtPayment,
  writeOffDebt,
  softDeleteDebt,
} from "../services/debt-service";
import type { Debt, DebtFormData, Payment } from "../types";

export interface UseDebtsReturn {
  debts: Debt[];
  activeDebts: Debt[];
  isLoading: boolean;
  error: string | null;
  addDebt: (data: DebtFormData) => Promise<string>;
  editDebt: (id: string, data: Partial<DebtFormData>) => Promise<void>;
  addPayment: (id: string, payment: Payment) => Promise<void>;
  markWrittenOff: (id: string) => Promise<void>;
  removeDebt: (id: string) => Promise<void>;
}

export function useDebts(): UseDebtsReturn {
  const [debts, setDebts] = useState<Debt[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const db = getFirebaseDb();

    const unsubscribe = listenDebts(
      db,
      (data) => {
        setDebts(data);
        setIsLoading(false);
        setError(null);
      },
      (err) => {
        setError(err.message);
        setIsLoading(false);
      },
    );

    return unsubscribe;
  }, []);

  const activeDebts = useMemo(
    () => debts.filter((d) => d.status === "active"),
    [debts],
  );

  const addDebt = useCallback(async (data: DebtFormData): Promise<string> => {
    const db = getFirebaseDb();
    return await createDebt(db, data, "manual");
  }, []);

  const editDebt = useCallback(
    async (id: string, data: Partial<DebtFormData>): Promise<void> => {
      const db = getFirebaseDb();
      await updateDebt(db, id, data);
    },
    [],
  );

  const addPayment = useCallback(
    async (id: string, payment: Payment): Promise<void> => {
      const db = getFirebaseDb();
      await recordDebtPayment(db, id, payment);
    },
    [],
  );

  const markWrittenOff = useCallback(async (id: string): Promise<void> => {
    const db = getFirebaseDb();
    await writeOffDebt(db, id);
  }, []);

  const removeDebt = useCallback(async (id: string): Promise<void> => {
    const db = getFirebaseDb();
    await softDeleteDebt(db, id);
  }, []);

  return {
    debts,
    activeDebts,
    isLoading,
    error,
    addDebt,
    editDebt,
    addPayment,
    markWrittenOff,
    removeDebt,
  };
}
