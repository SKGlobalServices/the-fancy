"use client";

import { useState, useMemo } from "react";
import { Plus, Landmark, ChevronDown, ChevronRight, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLocale } from "next-intl";
import { Timestamp } from "firebase/firestore";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";

import { format } from "date-fns";
import { enUS, es } from "date-fns/locale";

import { useAuth } from "@/features/auth/hooks/use-auth";
import { useDebts } from "@/features/debts/hooks/use-debts";
import { useClients } from "@/features/sales/hooks/use-clients";
import { DebtFormDialog } from "@/features/debts/components/debt-form-dialog";
import { PaymentFormDialog } from "@/features/debts/components/payment-form-dialog";
import { formatCurrency } from "@/shared/lib/currency";
import type { Debt } from "@/features/debts/types";

export default function DeudasPage() {
  return <DeudasPageContent />;
}

function DeudasPageContent() {
  const locale = useLocale();
  const t = useTranslations("debts");
  const common = useTranslations("common");
  const { debts, isLoading, error, markWrittenOff, removeDebt } = useDebts();
  const { clients } = useClients("");

  const [filterStatus, setFilterStatus] = useState<string>("active");
  const [filterClientId, setFilterClientId] = useState<string>("all");
  const [showForm, setShowForm] = useState(false);
  const [paymentDialog, setPaymentDialog] = useState<{
    debtId: string;
    clientName: string;
    balance: number;
  } | null>(null);
  const [expandedRow, setExpandedRow] = useState<string | null>(null);
  const [writeOffTarget, setWriteOffTarget] = useState<Debt | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Debt | null>(null);

  const now = Timestamp.now().toMillis();

  const filteredDebts = useMemo(() => {
    let list = debts;
    if (filterStatus === "active") {
      list = debts.filter((d) => d.status === "active");
    } else if (filterStatus === "paid") {
      list = debts.filter((d) => d.status === "paid");
    } else if (filterStatus === "writtenOff") {
      list = debts.filter((d) => d.status === "writtenOff");
    }
    if (filterClientId !== "all") {
      list = list.filter((d) => d.clientId === filterClientId);
    }
    return list;
  }, [debts, filterStatus, filterClientId]);

  const summary = useMemo(() => {
    const active = debts.filter((d) => d.status === "active");
    const totalActive = active.length;
    const totalBalance = active.reduce((sum, d) => {
      const paid = d.payments.reduce((s, p) => s + p.amount, 0);
      return sum + (d.totalAmount - paid);
    }, 0);
    const totalDebt = active.reduce((sum, d) => sum + d.totalAmount, 0);
    return { totalActive, totalBalance, totalDebt };
  }, [debts]);

  function getBalance(debt: Debt): number {
    const paid = debt.payments.reduce((s, p) => s + p.amount, 0);
    return debt.totalAmount - paid;
  }

  function getStatusBadge(debt: Debt) {
    const balance = getBalance(debt);
    const isOverdue = debt.status === "active" && debt.dueDate.toMillis() < now;

    if (debt.status === "paid") {
      return <Badge variant="secondary">{t("statusPaid")}</Badge>;
    }
    if (debt.status === "writtenOff") {
      return <Badge variant="outline">{t("statusWrittenOff")}</Badge>;
    }
    if (isOverdue) {
      return <Badge variant="destructive">{t("statusOverdue")}</Badge>;
    }
    if (balance === debt.totalAmount) {
      return <Badge>{t("statusPending")}</Badge>;
    }
    return <Badge variant="default">{t("statusPartial")}</Badge>;
  }

  function isNearDay5(): boolean {
    const today = new Date();
    const day = today.getDate();
    return day >= 1 && day <= 5;
  }

  if (error) {
    return (
      <div className="rounded-lg bg-destructive/10 p-4 text-center">
        <p className="text-destructive font-medium">{error}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("description")}</p>
        </div>
        <Button onClick={() => setShowForm(true)}>
          <Plus className="mr-2 h-4 w-4" />
          {t("add")}
        </Button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <Card>
          <CardContent className="flex flex-col items-start justify-center py-4">
            <p className="text-sm text-muted-foreground">{t("summaryActive")}</p>
            <p className="text-2xl font-bold">{summary.totalActive}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex flex-col items-start justify-center py-4">
            <p className="text-sm text-muted-foreground">{t("summaryTotalDebt")}</p>
            <p className="text-2xl font-bold">{formatCurrency(summary.totalDebt, locale)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex flex-col items-start justify-center py-4">
            <p className="text-sm text-muted-foreground">{t("summaryBalance")}</p>
            <p className="text-2xl font-bold">{formatCurrency(summary.totalBalance, locale)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-2">
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="active">{t("filterActive")}</SelectItem>
            <SelectItem value="paid">{t("filterPaid")}</SelectItem>
            <SelectItem value="writtenOff">{t("filterWrittenOff")}</SelectItem>
            <SelectItem value="all">{t("filterAll")}</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterClientId} onValueChange={setFilterClientId}>
          <SelectTrigger className="w-44">
            <SelectValue placeholder={t("filterClientPlaceholder")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{common("all")}</SelectItem>
            {clients.map((c) => (
              <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Table */}
      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : filteredDebts.length === 0 ? (
        <div className="rounded-lg border border-dashed p-8 text-center">
          <Landmark className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-2 text-lg font-medium text-muted-foreground">
            {t("empty")}
          </p>
        </div>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8" />
                <TableHead>{t("table.client")}</TableHead>
                <TableHead>{t("table.total")}</TableHead>
                <TableHead>{t("table.paid")}</TableHead>
                <TableHead>{t("table.balance")}</TableHead>
                <TableHead>{t("table.dueDate")}</TableHead>
                <TableHead>{t("table.status")}</TableHead>
                <TableHead className="w-40">{t("table.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredDebts.map((debt) => {
                const paid = debt.payments.reduce((s, p) => s + p.amount, 0);
                const balance = getBalance(debt);
                const isExpanded = expandedRow === debt.id;

                return (
                  <>
                    <TableRow key={debt.id}>
                      <TableCell>
                        {debt.payments.length > 0 && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 w-6 p-0"
                            onClick={() => setExpandedRow(isExpanded ? null : debt.id)}
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </Button>
                        )}
                      </TableCell>
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          <span>{debt.clientName}</span>
                          {debt.isCredit && (
                            <Badge variant="outline" className="text-xs">{t("statusEndOfMonth")}</Badge>
                          )}
                          {debt.requiresPaymentBeforeDay5 && isNearDay5() && debt.status === "active" && (
                            <Badge variant="outline" className="border-amber-500 text-amber-700 bg-amber-50 text-xs">{t("day5Warning")}</Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>{formatCurrency(debt.totalAmount, locale)}</TableCell>
                      <TableCell>{formatCurrency(paid, locale)}</TableCell>
                      <TableCell>
                        <span className={balance > 0 ? "font-semibold" : "text-muted-foreground"}>
                          {formatCurrency(balance, locale)}
                        </span>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {format(debt.dueDate.toDate(), "P", { locale: locale === "es" ? es : enUS })}
                      </TableCell>
                      <TableCell>{getStatusBadge(debt)}</TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          {debt.status === "active" && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setPaymentDialog({
                                    debtId: debt.id,
                                    clientName: debt.clientName,
                                    balance,
                                  })
                                }
                                disabled={balance <= 0}
                              >
                                {t("recordPayment")}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setWriteOffTarget(debt)}
                              >
                                {t("writeOff")}
                              </Button>
                            </>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive"
                            onClick={() => setDeleteTarget(debt)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                    {isExpanded && debt.payments.length > 0 && (
                      <TableRow key={`${debt.id}-expanded`}>
                        <TableCell colSpan={8} className="bg-muted/30 p-4">
                          <div className="space-y-2">
                            <p className="text-sm font-medium">{t("paymentHistory")}</p>
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>{t("table.date")}</TableHead>
                                  <TableHead>{t("table.amount")}</TableHead>
                                  <TableHead>{t("table.method")}</TableHead>
                                  <TableHead>{t("table.registeredBy")}</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {debt.payments.map((p, i) => (
                                  <TableRow key={i}>
                                    <TableCell>
                                      {format(p.date.toDate(), "P", { locale: locale === "es" ? es : enUS })}
                                    </TableCell>
                                    <TableCell>{formatCurrency(p.amount, locale)}</TableCell>
                                    <TableCell>{p.method}</TableCell>
                                    <TableCell>{p.registeredBy}</TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </>
                );
              })}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell colSpan={2} className="font-medium">{t("table.total")}</TableCell>
                <TableCell>{formatCurrency(filteredDebts.reduce((s, d) => s + d.totalAmount, 0), locale)}</TableCell>
                <TableCell>{formatCurrency(filteredDebts.reduce((s, d) => s + d.payments.reduce((sp, p) => sp + p.amount, 0), 0), locale)}</TableCell>
                <TableCell>{formatCurrency(filteredDebts.reduce((s, d) => s + getBalance(d), 0), locale)}</TableCell>
                <TableCell colSpan={3} />
              </TableRow>
            </TableFooter>
          </Table>
        </div>
      )}

      {/* Dialogs */}
      <DebtFormDialog open={showForm} onOpenChange={setShowForm} />

      {paymentDialog && (
        <PaymentFormDialog
          open={!!paymentDialog}
          onOpenChange={() => setPaymentDialog(null)}
          debtId={paymentDialog.debtId}
          debtClientName={paymentDialog.clientName}
          remainingBalance={paymentDialog.balance}
        />
      )}

      {/* Write-off confirmation */}
      <AlertDialog open={!!writeOffTarget} onOpenChange={() => setWriteOffTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("writeOffTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("writeOffDesc", { client: writeOffTarget?.clientName ?? "" })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{common("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (writeOffTarget) {
                  await markWrittenOff(writeOffTarget.id);
                  setWriteOffTarget(null);
                }
              }}
            >
              {t("writeOffConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("deleteDesc", { client: deleteTarget?.clientName ?? "" })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{common("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (deleteTarget) {
                  await removeDebt(deleteTarget.id);
                  setDeleteTarget(null);
                }
              }}
            >
              {t("deleteConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

