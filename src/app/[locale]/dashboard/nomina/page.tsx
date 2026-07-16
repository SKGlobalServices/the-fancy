"use client";

import { useEffect, useState, useMemo } from "react";
import {
  Calculator,
  ChevronDown,
  ChevronRight,
  DollarSign,
  Download,
  Printer,
  CheckCircle2,
  Clock,
  CreditCard,
  Banknote,
  AlertCircle,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useLocale } from "next-intl";
import { format } from "date-fns";
import { enUS, es } from "date-fns/locale";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableFooter,
} from "@/components/ui/table";
import {
  useReactTable,
  getCoreRowModel,
  getExpandedRowModel,
  createColumnHelper,
  flexRender,
  type ExpandedState,
} from "@tanstack/react-table";

import { SalesProvider, useSalesContext } from "@/features/sales/contexts/sales-context";
import { useDisbursements } from "@/features/payroll/hooks/use-disbursements";
import { formatCurrency } from "@/shared/lib/currency";
import type { Sale } from "@/features/sales/types";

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

function saleDateToDate(ts: Sale["date"]): Date | null {
  // Las ventas históricas pueden venir de importaciones, pero deben seguir
  // llegando como Timestamp de Firestore desde el servicio de ventas.
  if (!ts?.toDate) return null;
  return ts.toDate();
}

function formatDate(ts: Sale["date"], localeKey: string): string {
  const date = saleDateToDate(ts);
  if (!date) return "";
  const dateLocale = localeKey === "es" ? es : enUS;
  return format(date, "dd/MM/yyyy", { locale: dateLocale });
}

interface PaymentMethodBreakdown {
  method: string;
  total: number;
  count: number;
}

interface EmployeeAggregate {
  employeeId: string;
  employeeName: string;
  serviceCount: number;
  totalGrossAmount: number;
  totalProductDiscount: number;
  totalCommissionBase: number;
  employeeShare: number;
  businessShare: number;
  paymentMethodBreakdown: PaymentMethodBreakdown[];
  sales: Sale[];
}

const columnHelper = createColumnHelper<EmployeeAggregate>();

export default function NominaPage() {
  return (
    <SalesProvider>
      <NominaPageContent />
    </SalesProvider>
  );
}

function NominaPageContent() {
  const locale = useLocale();
  const t = useTranslations("payroll");
  const { sales, isLoading, error } = useSalesContext();

  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth();
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [expanded, setExpanded] = useState<ExpandedState>({});

  const period = `${selectedYear}-${String(selectedMonth + 1).padStart(2, "0")}`;
  const { disbursements, markPaid, removePaid } = useDisbursements(period);

  const monthNames = MONTH_NAMES[locale] ?? MONTH_NAMES.en;

  const years = useMemo(() => {
    const current = new Date().getFullYear();
    return Array.from({ length: 5 }, (_, i) => current - 2 + i);
  }, []);

  const latestSalesPeriod = useMemo(() => {
    let latest: Date | null = null;

    for (const sale of sales) {
      const saleDate = saleDateToDate(sale.date);
      if (!saleDate) continue;
      if (!latest || saleDate > latest) latest = saleDate;
    }

    return latest ? { month: latest.getMonth(), year: latest.getFullYear() } : null;
  }, [sales]);

  const hasSelectedPeriodSales = useMemo(
    () =>
      sales.some((sale) => {
        const saleDate = saleDateToDate(sale.date);
        return (
          saleDate?.getMonth() === selectedMonth &&
          saleDate.getFullYear() === selectedYear
        );
      }),
    [sales, selectedMonth, selectedYear],
  );

  useEffect(() => {
    if (isLoading || hasSelectedPeriodSales || !latestSalesPeriod) return;

    // Si el mes actual está vacío (por ejemplo julio) pero ya existe data
    // importada de un mes anterior, mostramos automáticamente ese periodo.
    setSelectedMonth(latestSalesPeriod.month);
    setSelectedYear(latestSalesPeriod.year);
  }, [hasSelectedPeriodSales, isLoading, latestSalesPeriod]);

  const employeeData = useMemo(() => {
    const filteredSales = sales.filter((s) => {
      const d = saleDateToDate(s.date);
      if (!d) return false;
      return d.getMonth() === selectedMonth && d.getFullYear() === selectedYear;
    });

    const grouped = new Map<string, EmployeeAggregate>();

    for (const sale of filteredSales) {
      const key = sale.employeeId;
      if (!grouped.has(key)) {
        grouped.set(key, {
          employeeId: sale.employeeId,
          employeeName: sale.employeeName,
          serviceCount: 0,
          totalGrossAmount: 0,
          totalProductDiscount: 0,
          totalCommissionBase: 0,
          employeeShare: 0,
          businessShare: 0,
          paymentMethodBreakdown: [],
          sales: [],
        });
      }
      const group = grouped.get(key)!;
      group.serviceCount += 1;
      group.totalGrossAmount += sale.amount;
      group.totalProductDiscount += sale.productDiscount ?? 0;
      group.totalCommissionBase += sale.commissionBase ?? sale.amount;
      group.employeeShare += sale.employeeShare ?? (sale.commissionBase ?? sale.amount) * 0.5;
      group.businessShare += sale.businessShare ?? (sale.commissionBase ?? sale.amount) * 0.5;

      // Payment method breakdown
      const method = sale.paymentMethod || "unknown";
      const existingMethod = group.paymentMethodBreakdown.find((m) => m.method === method);
      if (existingMethod) {
        existingMethod.total += sale.amount;
        existingMethod.count += 1;
      } else {
        group.paymentMethodBreakdown.push({ method, total: sale.amount, count: 1 });
      }

      group.sales.push(sale);
    }

    return Array.from(grouped.values());
  }, [sales, selectedMonth, selectedYear]);

  const totalServices = employeeData.reduce((sum, e) => sum + e.serviceCount, 0);
  const totalGross = employeeData.reduce((sum, e) => sum + e.totalGrossAmount, 0);
  const totalDiscounts = employeeData.reduce((sum, e) => sum + e.totalProductDiscount, 0);
  const totalBase = employeeData.reduce((sum, e) => sum + e.totalCommissionBase, 0);
  const totalEmployee = employeeData.reduce((sum, e) => sum + e.employeeShare, 0);
  const totalBusiness = employeeData.reduce((sum, e) => sum + e.businessShare, 0);

  const [disburseDialogOpen, setDisburseDialogOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<EmployeeAggregate | null>(null);

  function handleDisburseClick(emp: EmployeeAggregate) {
    setSelectedEmployee(emp);
    setDisburseDialogOpen(true);
  }

  async function confirmDisburse() {
    if (!selectedEmployee) return;
    await markPaid({
      employeeId: selectedEmployee.employeeId,
      employeeName: selectedEmployee.employeeName,
      period,
      totalDisbursed: selectedEmployee.employeeShare,
      salesIds: selectedEmployee.sales.map((s) => s.id),
    });
    setDisburseDialogOpen(false);
    setSelectedEmployee(null);
  }

  function downloadCSV() {
    const monthName = monthNames[selectedMonth];
    const rows = [
      [
        "Empleado",
        "Servicios",
        "Monto Bruto",
        "Desc. Productos",
        "Base Comisión",
        "Empleado (50%)",
        "Negocio (50%)",
        "Métodos de Pago",
        "Estado",
      ],
    ];
    for (const emp of employeeData) {
      const disbursed = disbursements.find((d) => d.employeeId === emp.employeeId);
      const methods = emp.paymentMethodBreakdown
        .map((m) => `${m.method}: ${m.total.toFixed(2)}`)
        .join(" | ");
      rows.push([
        emp.employeeName,
        String(emp.serviceCount),
        emp.totalGrossAmount.toFixed(2),
        emp.totalProductDiscount.toFixed(2),
        emp.totalCommissionBase.toFixed(2),
        emp.employeeShare.toFixed(2),
        emp.businessShare.toFixed(2),
        methods,
        disbursed ? "Pagado" : "Pendiente",
      ]);
    }
    rows.push([
      "TOTAL",
      String(totalServices),
      totalGross.toFixed(2),
      totalDiscounts.toFixed(2),
      totalBase.toFixed(2),
      totalEmployee.toFixed(2),
      totalBusiness.toFixed(2),
      "",
      "",
    ]);
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nomina-${monthName}-${selectedYear}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const columns = useMemo(
    () => [
      columnHelper.display({
        id: "expander",
        header: "",
        cell: ({ row }) => (
          <button
            type="button"
            onClick={row.getToggleExpandedHandler()}
            className="p-1 hover:text-foreground text-muted-foreground"
          >
            {row.getIsExpanded() ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </button>
        ),
      }),
      columnHelper.accessor("employeeName", {
        header: t("employee"),
        footer: t("total"),
      }),
      columnHelper.accessor("serviceCount", {
        header: t("services"),
        footer: () => totalServices,
      }),
      columnHelper.accessor("totalGrossAmount", {
        header: t("grossAmount"),
        cell: (info) => formatCurrency(info.getValue(), locale),
        footer: () => formatCurrency(totalGross, locale),
      }),
      columnHelper.accessor("totalProductDiscount", {
        header: t("productDiscounts"),
        cell: (info) => {
          const val = info.getValue();
          return val > 0 ? (
            <span className="text-destructive">-{formatCurrency(val, locale)}</span>
          ) : (
            <span className="text-muted-foreground">-</span>
          );
        },
        footer: () => (
          <span className="text-destructive">
            {totalDiscounts > 0 ? `-${formatCurrency(totalDiscounts, locale)}` : "-"}
          </span>
        ),
      }),
      columnHelper.accessor("totalCommissionBase", {
        header: t("commissionBase"),
        cell: (info) => formatCurrency(info.getValue(), locale),
        footer: () => formatCurrency(totalBase, locale),
      }),
      columnHelper.accessor("employeeShare", {
        header: t("employeeShare"),
        cell: (info) => (
          <span className="font-medium">{formatCurrency(info.getValue(), locale)}</span>
        ),
        footer: () => (
          <span className="font-medium">{formatCurrency(totalEmployee, locale)}</span>
        ),
      }),
      columnHelper.accessor("businessShare", {
        header: t("businessShare"),
        cell: (info) => formatCurrency(info.getValue(), locale),
        footer: () => formatCurrency(totalBusiness, locale),
      }),
      columnHelper.accessor("paymentMethodBreakdown", {
        header: t("paymentMethods"),
        cell: (info) => {
          const breakdown = info.getValue();
          return (
            <div className="flex flex-wrap gap-1">
              {breakdown.map((m) => (
                <Badge key={m.method} variant="secondary" className="text-xs">
                  {m.method}: {formatCurrency(m.total, locale)}
                </Badge>
              ))}
            </div>
          );
        },
        footer: () => null,
      }),
      columnHelper.accessor("employeeId", {
        header: t("status"),
        cell: (info) => {
          const emp = info.row.original;
          const disbursed = disbursements.find((d) => d.employeeId === emp.employeeId);
          if (disbursed) {
            return (
              <Badge variant="default" className="bg-green-600 hover:bg-green-700">
                <CheckCircle2 className="mr-1 h-3 w-3" />
                {t("paid")}
              </Badge>
            );
          }
          return (
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleDisburseClick(emp)}
              className="h-7 text-xs"
            >
              <Clock className="mr-1 h-3 w-3" />
              {t("markPaid")}
            </Button>
          );
        },
        footer: () => null,
      }),
    ],
    [t, locale, totalServices, totalGross, totalDiscounts, totalBase, totalEmployee, totalBusiness, disbursements],
  );

  const table = useReactTable({
    data: employeeData,
    columns,
    state: {
      expanded,
    },
    onExpandedChange: setExpanded,
    getCoreRowModel: getCoreRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
    getRowCanExpand: () => true,
  });

  if (error) {
    return (
      <div className="rounded-lg bg-destructive/10 p-8 text-center">
        <p className="text-destructive font-medium">{t("title")}: {error}</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-60 mt-2" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="py-4">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-8 w-32 mt-2" />
              </CardContent>
            </Card>
          ))}
        </div>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                {Array.from({ length: 9 }).map((_, i) => (
                  <TableHead key={i}>
                    <Skeleton className="h-4 w-20" />
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {Array.from({ length: 4 }).map((_, i) => (
                <TableRow key={i}>
                  {Array.from({ length: 9 }).map((_, j) => (
                    <TableCell key={j}>
                      <Skeleton className="h-4 w-full" />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("description")}</p>
        </div>
        <div className="flex items-center gap-2">
          <Select
            value={String(selectedMonth)}
            onValueChange={(v) => setSelectedMonth(Number(v))}
          >
            <SelectTrigger className="w-[140px]" aria-label={t("selectMonth")}>
              <SelectValue placeholder={monthNames[selectedMonth]} />
            </SelectTrigger>
            <SelectContent>
              {monthNames.map((name, idx) => (
                <SelectItem key={idx} value={String(idx)}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={String(selectedYear)}
            onValueChange={(v) => setSelectedYear(Number(v))}
          >
            <SelectTrigger className="w-[100px]" aria-label={t("selectYear")}>
              <SelectValue placeholder={String(selectedYear)} />
            </SelectTrigger>
            <SelectContent>
              {years.map((year) => (
                <SelectItem key={year} value={String(year)}>
                  {year}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={downloadCSV} disabled={employeeData.length === 0}>
            <Download className="mr-2 h-4 w-4" />
            CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()} disabled={employeeData.length === 0}>
            <Printer className="mr-2 h-4 w-4" />
            {t("printReport")}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="flex items-center gap-4 py-4">
            <div className="rounded-full bg-primary/10 p-3">
              <Calculator className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">{t("summaryEmployees")}</p>
              <p className="text-2xl font-bold">{employeeData.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 py-4">
            <div className="rounded-full bg-primary/10 p-3">
              <DollarSign className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">{t("summaryGross")}</p>
              <p className="text-2xl font-bold">{formatCurrency(totalGross, locale)}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 py-4">
            <div className="rounded-full bg-primary/10 p-3">
              <DollarSign className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">{t("summaryCommissions")}</p>
              <p className="text-2xl font-bold">{formatCurrency(totalEmployee, locale)}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 py-4">
            <div className="rounded-full bg-primary/10 p-3">
              <Calculator className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">{t("summaryServices")}</p>
              <p className="text-2xl font-bold">{totalServices}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {employeeData.length === 0 ? (
        <div className="rounded-lg border border-dashed p-12 text-center">
          <Calculator className="mx-auto h-12 w-12 text-muted-foreground" />
          <p className="mt-2 text-lg font-medium text-muted-foreground">
            {t("noData")}
          </p>
        </div>
      ) : (
        <div className="rounded-md border overflow-x-auto">
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id}>
                  {headerGroup.headers.map((header) => (
                    <TableHead key={header.id}>
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {table.getRowModel().rows.map((row) => (
                <>
                  <TableRow key={row.id}>
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    ))}
                  </TableRow>
                  {row.getIsExpanded() && (
                    <TableRow key={`${row.id}-detail`} className="bg-muted/30">
                      <TableCell
                        colSpan={row.getVisibleCells().length}
                        className="p-0"
                      >
                        <div className="px-6 py-3">
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="border-b text-xs text-muted-foreground">
                                <th className="text-left py-1 pr-4 font-medium">{t("detailDate")}</th>
                                <th className="text-left py-1 pr-4 font-medium">{t("detailClient")}</th>
                                <th className="text-left py-1 pr-4 font-medium">{t("detailService")}</th>
                                <th className="text-left py-1 pr-4 font-medium">{t("detailPaymentMethod")}</th>
                                <th className="text-right py-1 pr-4 font-medium">{t("detailAmount")}</th>
                                <th className="text-right py-1 pr-4 font-medium">{t("detailProductDiscount")}</th>
                                <th className="text-right py-1 pr-4 font-medium">{t("commissionBase")}</th>
                                <th className="text-right py-1 font-medium">{t("employeeShare")}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {row.original.sales.map((sale) => (
                                <tr key={sale.id} className="border-b border-muted/50 last:border-0">
                                  <td className="py-1.5 pr-4">{formatDate(sale.date, locale)}</td>
                                  <td className="py-1.5 pr-4">{sale.clientName}</td>
                                  <td className="py-1.5 pr-4">{sale.serviceTypeName}</td>
                                  <td className="py-1.5 pr-4">
                                    <Badge variant="outline" className="text-xs">
                                      {sale.paymentMethod}
                                    </Badge>
                                  </td>
                                  <td className="py-1.5 pr-4 text-right">{formatCurrency(sale.amount, locale)}</td>
                                  <td className="py-1.5 pr-4 text-right">
                                    {(sale.productDiscount ?? 0) > 0 ? (
                                      <span className="text-destructive">-{formatCurrency(sale.productDiscount ?? 0, locale)}</span>
                                    ) : (
                                      <span className="text-muted-foreground">-</span>
                                    )}
                                  </td>
                                  <td className="py-1.5 pr-4 text-right">{formatCurrency(sale.commissionBase ?? sale.amount, locale)}</td>
                                  <td className="py-1.5 text-right font-medium">{formatCurrency(sale.employeeShare ?? (sale.commissionBase ?? sale.amount) * 0.5, locale)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </>
              ))}
            </TableBody>
            <TableFooter>
              {table.getFooterGroups().map((footerGroup) => (
                <TableRow key={footerGroup.id}>
                  {footerGroup.headers.map((header) => (
                    <TableCell key={header.id} className="font-medium">
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.footer,
                            header.getContext(),
                          )}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableFooter>
          </Table>
        </div>
      )}

      {/* Disburse Dialog */}
      <Dialog open={disburseDialogOpen} onOpenChange={setDisburseDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("disburseTitle")}</DialogTitle>
            <DialogDescription>
              {t("disburseDescription", {
                employee: selectedEmployee?.employeeName ?? "",
                amount: selectedEmployee ? formatCurrency(selectedEmployee.employeeShare, locale) : "",
              })}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t("detailServices")}</span>
              <span className="font-medium">{selectedEmployee?.serviceCount ?? 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t("grossAmount")}</span>
              <span className="font-medium">{formatCurrency(selectedEmployee?.totalGrossAmount ?? 0, locale)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t("productDiscounts")}</span>
              <span className="text-destructive">-{formatCurrency(selectedEmployee?.totalProductDiscount ?? 0, locale)}</span>
            </div>
            <div className="flex justify-between border-t pt-2">
              <span className="font-medium">{t("employeeShare")}</span>
              <span className="font-bold">{formatCurrency(selectedEmployee?.employeeShare ?? 0, locale)}</span>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDisburseDialogOpen(false)}>
              {t("cancel")}
            </Button>
            <Button onClick={confirmDisburse}>
              <CheckCircle2 className="mr-2 h-4 w-4" />
              {t("confirmDisburse")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
