"use client";

import { useState, useMemo } from "react";
import { Calculator, ChevronDown, ChevronRight, DollarSign, Download, Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLocale } from "next-intl";
import { format } from "date-fns";
import { enUS, es } from "date-fns/locale";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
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

function formatDate(ts: any, localeKey: string): string {
  if (!ts?.toDate) return "";
  const dateLocale = localeKey === "es" ? es : enUS;
  return format(ts.toDate(), "dd/MM/yyyy", { locale: dateLocale });
}

interface EmployeeAggregate {
  employeeId: string;
  employeeName: string;
  serviceCount: number;
  totalCommissionBase: number;
  employeeShare: number;
  businessShare: number;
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

  const monthNames = MONTH_NAMES[locale] ?? MONTH_NAMES.en;

  const years = useMemo(() => {
    const current = new Date().getFullYear();
    return Array.from({ length: 5 }, (_, i) => current - 2 + i);
  }, []);

  const employeeData = useMemo(() => {
    const filteredSales = sales.filter((s) => {
      if (!s.date?.toDate) return false;
      const d = s.date.toDate();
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
          totalCommissionBase: 0,
          employeeShare: 0,
          businessShare: 0,
          sales: [],
        });
      }
      const group = grouped.get(key)!;
      group.serviceCount += 1;
      group.totalCommissionBase += sale.commissionBase ?? sale.amount;
      group.employeeShare += sale.employeeShare ?? (sale.commissionBase ?? sale.amount) * 0.5;
      group.businessShare += sale.businessShare ?? (sale.commissionBase ?? sale.amount) * 0.5;
      group.sales.push(sale);
    }

    return Array.from(grouped.values());
  }, [sales, selectedMonth, selectedYear]);

  const totalServices = employeeData.reduce((sum, e) => sum + e.serviceCount, 0);
  const totalBase = employeeData.reduce((sum, e) => sum + e.totalCommissionBase, 0);
  const totalEmployee = employeeData.reduce((sum, e) => sum + e.employeeShare, 0);
  const totalBusiness = employeeData.reduce((sum, e) => sum + e.businessShare, 0);

  function downloadCSV() {
    const monthName = monthNames[selectedMonth];
    const rows = [["Empleado", "Servicios", "Base Comisión", "Empleado (50%)", "Negocio (50%)"]];
    for (const emp of employeeData) {
      rows.push([
        emp.employeeName,
        String(emp.serviceCount),
        emp.totalCommissionBase.toFixed(2),
        emp.employeeShare.toFixed(2),
        emp.businessShare.toFixed(2),
      ]);
    }
    rows.push(["TOTAL", String(totalServices), totalBase.toFixed(2), totalEmployee.toFixed(2), totalBusiness.toFixed(2)]);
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
      columnHelper.accessor("totalCommissionBase", {
        header: t("commissionBase"),
        cell: (info) => formatCurrency(info.getValue(), locale),
        footer: () => formatCurrency(totalBase, locale),
      }),
      columnHelper.accessor("employeeShare", {
        header: t("employeeShare"),
        cell: (info) => formatCurrency(info.getValue(), locale),
        footer: () => formatCurrency(totalEmployee, locale),
      }),
      columnHelper.accessor("businessShare", {
        header: t("businessShare"),
        cell: (info) => formatCurrency(info.getValue(), locale),
        footer: () => formatCurrency(totalBusiness, locale),
      }),
    ],
    [t, locale, totalServices, totalBase, totalEmployee, totalBusiness],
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
                {Array.from({ length: 6 }).map((_, i) => (
                  <TableHead key={i}>
                    <Skeleton className="h-4 w-20" />
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {Array.from({ length: 4 }).map((_, i) => (
                <TableRow key={i}>
                  {Array.from({ length: 6 }).map((_, j) => (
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

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
        <div className="rounded-md border">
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
                                <th className="text-right py-1 pr-4 font-medium">{t("detailAmount")}</th>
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
                                  <td className="py-1.5 pr-4 text-right">{formatCurrency(sale.amount, locale)}</td>
                                  <td className="py-1.5 pr-4 text-right">{formatCurrency(sale.commissionBase ?? sale.amount, locale)}</td>
                                  <td className="py-1.5 text-right">{formatCurrency(sale.employeeShare ?? (sale.commissionBase ?? sale.amount) * 0.5, locale)}</td>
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
    </div>
  );
}
