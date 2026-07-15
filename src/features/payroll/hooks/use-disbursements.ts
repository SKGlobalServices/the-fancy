"use client";

import { useState, useEffect, useCallback } from "react";
import { getFirebaseDb } from "@/shared/lib/firebase";
import { useAuth } from "@/features/auth/hooks/use-auth";
import {
  listenDisbursements,
  markDisbursed,
  removeDisbursement,
} from "../services/disbursement-service";
import type { PayrollDisbursement, DisbursementFormData } from "../types/disbursement";

export interface UseDisbursementsReturn {
  disbursements: PayrollDisbursement[];
  isLoading: boolean;
  error: string | null;
  markPaid: (data: DisbursementFormData) => Promise<string>;
  removePaid: (id: string) => Promise<void>;
}

export function useDisbursements(period: string): UseDisbursementsReturn {
  const { user } = useAuth();
  const [disbursements, setDisbursements] = useState<PayrollDisbursement[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const db = getFirebaseDb();

    const unsubscribe = listenDisbursements(
      db,
      period,
      (data) => {
        setDisbursements(data);
        setIsLoading(false);
        setError(null);
      },
      (err) => {
        setError(err.message);
        setIsLoading(false);
      },
    );

    return unsubscribe;
  }, [period]);

  const markPaid = useCallback(
    async (data: DisbursementFormData): Promise<string> => {
      const db = getFirebaseDb();
      return markDisbursed(db, data, user?.uid ?? "");
    },
    [user?.uid],
  );

  const removePaid = useCallback(async (id: string): Promise<void> => {
    const db = getFirebaseDb();
    await removeDisbursement(db, id);
  }, []);

  return {
    disbursements,
    isLoading,
    error,
    markPaid,
    removePaid,
  };
}
