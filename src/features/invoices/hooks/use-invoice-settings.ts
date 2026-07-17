"use client";

import { useCallback, useEffect, useState } from "react";

import { getFirebaseDb } from "@/shared/lib/firebase";
import {
  DEFAULT_INVOICE_SETTINGS,
  getInvoiceSettings,
  saveInvoiceSettings,
} from "../services/invoice-service";
import type { InvoiceSettings } from "../types";

export function useInvoiceSettings(userId: string) {
  const [settings, setSettings] = useState<InvoiceSettings>(DEFAULT_INVOICE_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadSettings() {
      try {
        const db = getFirebaseDb();
        const data = await getInvoiceSettings(db);

        if (isMounted) {
          setSettings(data);
          setError(null);
        }
      } catch (err) {
        if (isMounted) {
          setError(err instanceof Error ? err.message : "Unable to load invoice settings");
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    void loadSettings();

    return () => {
      isMounted = false;
    };
  }, []);

  const saveSettings = useCallback(
    async (data: InvoiceSettings): Promise<void> => {
      const db = getFirebaseDb();
      await saveInvoiceSettings(db, data, userId);
      setSettings(data);
    },
    [userId],
  );

  return {
    settings,
    setSettings,
    isLoading,
    error,
    saveSettings,
  };
}
