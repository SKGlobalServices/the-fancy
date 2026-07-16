"use client";

import { useState, useMemo } from "react";
import { Plus, Settings2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLocale } from "next-intl";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { useExpenses } from "@/features/expenses/hooks/use-expenses";
import { ExpenseTable } from "@/features/expenses/components/expense-table";
import { ExpenseForm } from "@/features/expenses/components/expense-form";
import { CategoryManager } from "@/features/expenses/components/category-manager";
import { formatCurrency } from "@/shared/lib/currency";

const MONTH_NAMES: Record<string, string[]> = {
  en: [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ],
  es: [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
  ],
};

function getExpensePeriodKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth()).padStart(2, "0")}`;
}

function parseExpensePeriodKey(periodKey: string): { year: number; month: number } {
  const [year, month] = periodKey.split("-").map(Number);
  return { year, month };
}

export default function GastosPage() {
  const { user } = useAuth();
  const locale = useLocale();
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth();
  const { expenses } = useExpenses(currentYear, user?.uid ?? "");
  const [showForm, setShowForm] = useState(false);
  const [showCategories, setShowCategories] = useState(false);
  const [selectedPeriodKey, setSelectedPeriodKey] = useState("auto");
  const t = useTranslations("expenses");
  const monthNames = MONTH_NAMES[locale] ?? MONTH_NAMES.en;

  const availablePeriods = useMemo(() => {
    const periods = new Map<string, { year: number; month: number }>();

    for (const expense of expenses) {
      if (!expense.fecha?.toDate) continue;
      const date = expense.fecha.toDate();
      periods.set(getExpensePeriodKey(date), {
        year: date.getFullYear(),
        month: date.getMonth(),
      });
    }

    return Array.from(periods.entries())
      .map(([key, value]) => ({ key, ...value }))
      .sort((a, b) => b.year - a.year || b.month - a.month);
  }, [expenses]);

  const summaryPeriod = useMemo(() => {
    const currentPeriodKey = getExpensePeriodKey(new Date(currentYear, currentMonth));
    const hasCurrentMonthExpenses = availablePeriods.some((p) => p.key === currentPeriodKey);

    if (selectedPeriodKey !== "auto") {
      return parseExpensePeriodKey(selectedPeriodKey);
    }

    // Si el mes actual no tiene gastos, mostramos el último mes con data.
    // Así el resumen no queda en cero cuando estamos revisando importaciones históricas.
    if (!hasCurrentMonthExpenses && availablePeriods[0]) {
      return {
        year: availablePeriods[0].year,
        month: availablePeriods[0].month,
      };
    }

    return { year: currentYear, month: currentMonth };
  }, [availablePeriods, currentMonth, currentYear, selectedPeriodKey]);

  // Calculate selected month totals
  const monthData = useMemo(() => {
    const periodExpenses = expenses.filter((exp) => {
      if (!exp.fecha?.toDate) return false;
      const d = exp.fecha.toDate();
      return d.getMonth() === summaryPeriod.month && d.getFullYear() === summaryPeriod.year;
    });

    return {
      total: periodExpenses.reduce((sum, exp) => sum + exp.monto, 0),
      count: periodExpenses.length,
    };
  }, [expenses, summaryPeriod.month, summaryPeriod.year]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">
            {t.rich("description", {
              manage: () => t("title"),
            }) || "Manage business expenses"}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setShowCategories(true)}
          className="hidden md:inline-flex"
        >
          <Settings2 className="mr-2 h-4 w-4" />
          {t("filters.category")}
        </Button>
      </div>

      {/* Month summary bar */}
      <Card>
        <CardContent className="flex flex-col gap-4 py-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <p className="text-sm text-muted-foreground">
              {t("summary.period")}{" "}
              <span className="font-medium text-foreground">
                {monthNames[summaryPeriod.month]} {summaryPeriod.year}
              </span>
            </p>
            <p className="text-2xl font-bold">{formatCurrency(monthData.total, locale)}</p>
          </div>
          <div className="flex flex-col gap-3 md:items-end">
            <Select value={selectedPeriodKey} onValueChange={setSelectedPeriodKey}>
              <SelectTrigger className="w-[220px]" aria-label={t("summary.period")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">{t("summary.autoPeriod")}</SelectItem>
                {availablePeriods.map((period) => (
                  <SelectItem key={period.key} value={period.key}>
                    {monthNames[period.month]} {period.year}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="text-left md:text-right">
              <p className="text-sm text-muted-foreground">{t("title")}</p>
              <p className="text-xl font-semibold">{monthData.count}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Expense Table */}
      <ExpenseTable />

      {/* FAB for mobile, inline button for desktop */}
      <div className="fixed bottom-6 right-6 md:static md:flex md:justify-end">
        <Button
          onClick={() => setShowForm(true)}
          className="h-14 w-14 rounded-full shadow-lg md:h-10 md:w-auto md:rounded-lg md:px-4"
          aria-label={t("add")}
        >
          <Plus className="h-6 w-6 md:mr-2" />
          <span className="hidden md:inline">{t("add")}</span>
        </Button>
      </div>

      {/* Form dialog */}
      <ExpenseForm
        open={showForm}
        onOpenChange={setShowForm}
      />

      {/* Category manager dialog */}
      <CategoryManager
        open={showCategories}
        onOpenChange={setShowCategories}
      />

      {/* Mobile categories button */}
      <div className="fixed bottom-24 right-6 md:hidden">
        <Button
          onClick={() => setShowCategories(true)}
          variant="outline"
          size="icon"
          className="h-12 w-12 rounded-full shadow-lg bg-background"
          aria-label={t("filters.category")}
        >
          <Settings2 className="h-5 w-5" />
        </Button>
      </div>
    </div>
  );
}
