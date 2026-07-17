"use client";

import { useCallback, useEffect, useState } from "react";

import { getFirebaseDb } from "@/shared/lib/firebase";
import type { Invoice, InvoiceFormData } from "../types";
import {
  createInvoice,
  listenInvoices,
  markInvoiceSent,
  softDeleteInvoice,
  updateInvoice,
} from "../services/invoice-service";

export function useInvoices(userId: string) {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const db = getFirebaseDb();

    setIsLoading(true);
    const unsubscribe = listenInvoices(
      db,
      (data) => {
        setInvoices(data);
        setIsLoading(false);
      },
      (err) => {
        setError(err.message);
        setIsLoading(false);
      },
    );

    return unsubscribe;
  }, []);

  const addInvoice = useCallback(
    async (data: InvoiceFormData): Promise<string> => {
      const db = getFirebaseDb();
      return createInvoice(db, data, userId);
    },
    [userId],
  );

  const editInvoice = useCallback(
    async (id: string, data: Partial<InvoiceFormData>): Promise<void> => {
      const db = getFirebaseDb();
      await updateInvoice(db, id, data);
    },
    [],
  );

  const sendInvoice = useCallback(async (id: string): Promise<void> => {
    const db = getFirebaseDb();
    await markInvoiceSent(db, id);
  }, []);

  const deleteInvoice = useCallback(async (id: string): Promise<void> => {
    const db = getFirebaseDb();
    await softDeleteInvoice(db, id);
  }, []);

  return {
    invoices,
    isLoading,
    error,
    createInvoice: addInvoice,
    updateInvoice: editInvoice,
    markInvoiceSent: sendInvoice,
    deleteInvoice,
  };
}
