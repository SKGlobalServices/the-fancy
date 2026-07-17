"use client";

import { Fragment, useState, useMemo } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getExpandedRowModel,
  createColumnHelper,
  flexRender,
  type SortingState,
  type ColumnFiltersState,
  type ExpandedState,
} from "@tanstack/react-table";
import { format } from "date-fns";
import { enUS, es } from "date-fns/locale";
import {
  Search,
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  MoreHorizontal,
  Pencil,
  Trash2,
  RotateCcw,
  ShoppingCart,
  FileText,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useLocale } from "next-intl";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { Badge } from "@/components/ui/badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { CalendarIcon } from "lucide-react";

import { useSalesContext } from "../contexts/sales-context";
import { useClients } from "../hooks/use-clients";
import { useEmployees } from "../hooks/use-employees";
import { useServiceAreas } from "../hooks/use-service-areas";
import { useServiceTypes } from "../hooks/use-service-types";
import { usePaymentMethods } from "@/features/payment-methods/hooks/use-payment-methods";
import { SaleForm } from "./sale-form";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { useInvoices } from "@/features/invoices/hooks/use-invoices";
import { useInvoiceSettings } from "@/features/invoices/hooks/use-invoice-settings";
import type { InvoiceFormData } from "@/features/invoices/types";
import type { Sale } from "../types";
import { formatCurrency } from "@/shared/lib/currency";
import { toast } from "sonner";

// ── Helpers ──────────────────────────────────────────────────

function formatDate(ts: any, localeKey: string): string {
  if (!ts?.toDate) return "";
  const dateLocale = localeKey === "es" ? es : enUS;
  return format(ts.toDate(), "dd/MM/yyyy", { locale: dateLocale });
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function nextInvoiceNumber(count: number): string {
  return `INV${String(count + 1).padStart(4, "0")}`;
}

// ── Column Helper ────────────────────────────────────────────

const columnHelper = createColumnHelper<Sale>();

const WRAPPED_COLUMN_IDS = new Set(["clientName", "employeeName", "amount", "paymentMethod"]);

// ── Component ────────────────────────────────────────────────

export function SalesTable() {
  const { user } = useAuth();
  const locale = useLocale();
  const {
    sales,
    isLoading,
    error,
    removeSale,
    editSale,
    addSale,
    restoreSale,
    showDeleted,
    setShowDeleted,
  } = useSalesContext();

  const [sorting, setSorting] = useState<SortingState>([]);
  const [expanded, setExpanded] = useState<ExpandedState>({});
  const [globalFilter, setGlobalFilter] = useState("");
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 25 });

  // Default: no date filter (show all)
  const [dateFrom, setDateFrom] = useState<Date | undefined>(undefined);
  const [dateTo, setDateTo] = useState<Date | undefined>(undefined);

  const [editingSale, setEditingSale] = useState<Sale | undefined>();
  const [showForm, setShowForm] = useState(false);
  const [deletingSale, setDeletingSale] = useState<Sale | undefined>();

  const [employeeFilter, setEmployeeFilter] = useState<string>("all");
  const [clientFilter, setClientFilter] = useState<string>("all");
  const [areaFilter, setAreaFilter] = useState<string>("all");
  const [serviceTypeFilter, setServiceTypeFilter] = useState<string>("all");
  const [paymentFilter, setPaymentFilter] = useState<string>("all");
  const [creditFilter, setCreditFilter] = useState<string>("all");
  const [makeupFilter, setMakeupFilter] = useState<string>("all");

  const { clients } = useClients(user?.uid ?? "");
  const { employees } = useEmployees(user?.uid ?? "");
  const { areas } = useServiceAreas(user?.uid ?? "");
  const { types } = useServiceTypes(user?.uid ?? "");
  const { activeMethods: paymentMethods } = usePaymentMethods();
  const { invoices, createInvoice } = useInvoices(user?.uid ?? "");
  const { settings } = useInvoiceSettings(user?.uid ?? "");

  const t = useTranslations("sales");
  const common = useTranslations("common");

  // ── Date filter ──────────────────────────────────────────

  const filteredData = useMemo(() => {
    return sales.filter((sale) => {
      if (dateFrom || dateTo) {
        const saleDate = sale.date?.toDate?.();
        if (!saleDate) return true;
        if (dateFrom && saleDate < dateFrom) return false;
        if (dateTo) {
          const endOfDay = new Date(dateTo);
          endOfDay.setHours(23, 59, 59, 999);
          if (saleDate > endOfDay) return false;
        }
      }
      if (employeeFilter !== "all" && sale.employeeId !== employeeFilter) {
        return false;
      }
      if (clientFilter !== "all" && sale.clientId !== clientFilter) {
        return false;
      }
      if (areaFilter !== "all" && sale.serviceAreaId !== areaFilter) {
        return false;
      }
      if (serviceTypeFilter !== "all" && sale.serviceTypeId !== serviceTypeFilter) {
        return false;
      }
      if (paymentFilter !== "all" && sale.paymentMethod !== paymentFilter) {
        return false;
      }
      if (creditFilter !== "all") {
        const showCredit = creditFilter === "credit";
        if (sale.isCredit !== showCredit) return false;
      }
      if (makeupFilter !== "all") {
        const showMakeup = makeupFilter === "makeup";
        if (sale.isMakeup !== showMakeup) return false;
      }
      if (globalFilter) {
        const term = globalFilter.toLowerCase();
        const searchable = [
          sale.receiptNumber,
          sale.clientName,
          sale.employeeName,
          sale.serviceAreaName,
          sale.serviceTypeName,
          ...(sale.serviceLines?.map((line) => `${line.serviceAreaName} ${line.serviceTypeName}`) ?? []),
          sale.paymentMethodName,
          sale.observations,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!searchable.includes(term)) return false;
      }
      return true;
    });
  }, [
    sales,
    dateFrom,
    dateTo,
    employeeFilter,
    clientFilter,
    areaFilter,
    serviceTypeFilter,
    paymentFilter,
    creditFilter,
    makeupFilter,
    globalFilter,
  ]);

  // ── Payment method lookup ─────────────────────────────────

  const paymentMethodNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const pm of paymentMethods) {
      map.set(pm.id, pm.name);
    }
    return map;
  }, [paymentMethods]);

  // ── Columns ──────────────────────────────────────────────

  const columns = useMemo(
    () => [
      columnHelper.accessor("receiptNumber", {
        header: t("columns.receipt"),
        cell: (info) => info.getValue() || "-",
        enableSorting: true,
      }),
      columnHelper.accessor("date", {
        header: t("columns.date"),
        cell: (info) => formatDate(info.getValue(), locale),
        enableSorting: true,
      }),
      columnHelper.accessor("clientName", {
        header: t("columns.clientService"),
        cell: (info) => {
          const sale = info.row.original;

          return (
            <div className="min-w-[180px] max-w-[320px] space-y-1">
              <p className="font-medium leading-tight">{info.getValue()}</p>
              <div className="space-y-0.5 leading-tight text-muted-foreground">
                {(sale.serviceLines?.length ? sale.serviceLines : [
                  {
                    serviceTypeName: sale.serviceTypeName,
                    serviceAreaName: sale.serviceAreaName,
                    amount: sale.amount,
                  },
                ]).map((line, index) => (
                  <p key={`${line.serviceTypeName}-${index}`}>
                    {line.serviceTypeName}
                    <span className="ml-1 text-xs">· {formatCurrency(line.amount, locale)}</span>
                  </p>
                ))}
              </div>
            </div>
          );
        },
        enableSorting: true,
      }),
      columnHelper.accessor("employeeName", {
        header: t("columns.performedBy"),
        cell: (info) => {
          const sale = info.row.original;

          return (
            <div className="min-w-[150px] space-y-1">
              <p className="font-medium leading-tight">{info.getValue()}</p>
              <p className="leading-tight text-muted-foreground">
                {sale.serviceAreaName}
              </p>
            </div>
          );
        },
        enableSorting: true,
      }),
      columnHelper.accessor("amount", {
        header: t("columns.values"),
        cell: (info) => {
          const sale = info.row.original;
          const productDiscount = sale.productDiscount ?? 0;
          const commissionBase = sale.commissionBase ?? sale.amount;
          const employeeShare = sale.employeeShare ?? sale.amount * 0.5;

          return (
            <div className="min-w-[300px] space-y-1">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <span>
                  <span className="text-muted-foreground">{t("columns.value")} </span>
                  <span className="font-medium">{formatCurrency(info.getValue(), locale)}</span>
                </span>
                <span>
                  <span className="text-muted-foreground">{t("columns.total")} </span>
                  <span className="font-semibold">{formatCurrency(commissionBase, locale)}</span>
                </span>
                <span>
                  <span className="text-muted-foreground">{t("columns.employeeSharePct")} </span>
                  <span className="font-semibold">{formatCurrency(employeeShare, locale)}</span>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <span className="text-muted-foreground">
                  {t("columns.tip")}{" "}
                  <span className="font-medium text-foreground">
                    {formatCurrency(sale.tipAmount ?? 0, locale)}
                  </span>
                </span>
                <span className="text-muted-foreground">
                  {t("columns.productDiscount")}{" "}
                  <span
                    className={`font-medium ${
                      productDiscount > 0 ? "text-destructive" : "text-foreground"
                    }`}
                  >
                    {productDiscount > 0
                      ? `-${formatCurrency(productDiscount, locale)}`
                      : formatCurrency(productDiscount, locale)}
                  </span>
                </span>
              </div>
            </div>
          );
        },
        enableSorting: true,
      }),
      columnHelper.accessor("paymentMethod", {
        header: t("columns.paymentMethod"),
        cell: (info) => {
          const sale = info.row.original;
          // Primero usamos el nombre importado desde Excel; si no existe,
          // buscamos el catálogo actual para mantener la tabla legible.
          const methodName =
            sale.paymentMethodName ??
            paymentMethodNames.get(info.getValue()) ??
            info.getValue();

          return (
            <div className="min-w-[150px] space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium leading-tight">{methodName}</span>
                {sale.paymentFeePct > 0 && (
                  <span className="text-xs text-muted-foreground">
                    {sale.paymentFeePct}%
                  </span>
                )}
              </div>
              {(sale.isCredit || sale.isMakeup) && (
                <div className="flex flex-wrap gap-1">
                  {sale.isCredit ? (
                    <Badge variant="secondary">{t("credit")}</Badge>
                  ) : null}
                  {sale.isMakeup ? (
                    <Badge variant="outline">{t("makeup")}</Badge>
                  ) : null}
                </div>
              )}
              {sale.businessShare !== undefined && (
                <p className="text-xs text-muted-foreground">
                  {t("columns.businessShare")}:{" "}
                  <span className="font-medium text-foreground">
                    {formatCurrency(sale.businessShare, locale)}
                  </span>
                </p>
              )}
            </div>
          );
        },
        enableSorting: false,
      }),
      columnHelper.display({
        id: "expander",
        header: "",
        cell: ({ row }) => {
          const hasLines = row.original.productLines && row.original.productLines.length > 0;
          if (!hasLines) return null;
          return (
            <button
              type="button"
              onClick={row.getToggleExpandedHandler()}
              className="p-1 hover:text-foreground text-muted-foreground"
            >
              <ChevronsRight
                className={`h-4 w-4 transition-transform ${row.getIsExpanded() ? "rotate-90" : ""}`}
              />
            </button>
          );
        },
      }),
      columnHelper.display({
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-8 w-8 p-0">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {showDeleted ? (
                <DropdownMenuItem
                  onClick={() => {
                    restoreSale(row.original.id);
                  }}
                >
                  <RotateCcw className="mr-2 h-4 w-4" />
                  {common("restore")}
                </DropdownMenuItem>
              ) : (
                <>
                  <DropdownMenuItem
                    onClick={() => {
                      void handleCreateInvoiceFromSale(row.original);
                    }}
                  >
                    <FileText className="mr-2 h-4 w-4" />
                    Crear factura
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      setEditingSale(row.original);
                      setShowForm(true);
                    }}
                  >
                    <Pencil className="mr-2 h-4 w-4" />
                    {common("edit")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="text-destructive"
                    onClick={() => setDeletingSale(row.original)}
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    {common("delete")}
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        ),
      }),
    ],
    [showDeleted, restoreSale, t, common, locale, paymentMethodNames],
  );

  const table = useReactTable({
    data: filteredData,
    columns,
    state: {
      sorting,
      expanded,
      globalFilter,
      columnFilters,
      pagination,
    },
    onSortingChange: setSorting,
    onExpandedChange: setExpanded,
    onGlobalFilterChange: setGlobalFilter,
    onColumnFiltersChange: setColumnFilters,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
    getRowCanExpand: () => true,
    initialState: {
      pagination: { pageIndex: 0, pageSize: 25 },
    },
  });

  // ── Loading state ────────────────────────────────────────

  if (error) {
    return (
      <div className="rounded-lg bg-destructive/10 p-8 text-center">
        <p className="text-destructive font-medium">
          {t("title")}: {error}
        </p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-4">
          <Skeleton className="h-10 w-[250px]" />
        </div>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                {Array.from({ length: 14 }).map((_, i) => (
                  <TableHead key={i}>
                    <Skeleton className="h-4 w-20" />
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  {Array.from({ length: 14 }).map((_, j) => (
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

  // ── Empty state ──────────────────────────────────────────

  const hasFilters =
    globalFilter ||
    dateFrom !== undefined ||
    dateTo !== undefined ||
    employeeFilter !== "all" ||
    clientFilter !== "all" ||
    areaFilter !== "all" ||
    serviceTypeFilter !== "all" ||
    paymentFilter !== "all" ||
    creditFilter !== "all" ||
    makeupFilter !== "all";

  function clearFilters() {
    setGlobalFilter("");
    setDateFrom(undefined);
    setDateTo(undefined);
    setEmployeeFilter("all");
    setClientFilter("all");
    setAreaFilter("all");
    setServiceTypeFilter("all");
    setPaymentFilter("all");
    setCreditFilter("all");
    setMakeupFilter("all");
  }

  async function handleCreateInvoiceFromSale(sale: Sale) {
    if (!settings) {
      toast.error("La configuración de facturación todavía está cargando");
      return;
    }

    const client = clients.find((item) => item.id === sale.clientId);
    const services = sale.serviceLines?.length
      ? sale.serviceLines
      : [
          {
            serviceTypeName: sale.serviceTypeName,
            serviceAreaName: sale.serviceAreaName,
            amount: sale.amount,
          },
        ];

    const invoice: InvoiceFormData = {
      documentType: "invoice",
      number: nextInvoiceNumber(invoices.filter((item) => item.documentType === "invoice").length),
      status: sale.isCredit ? "sent" : "paid",
      currency: settings.defaultCurrency,
      customer: {
        name: sale.clientName,
        phone: client?.phone ?? "",
        email: "",
        address: client?.notes ?? "",
      },
      issueDate: sale.date?.toDate ? sale.date.toDate().toISOString().slice(0, 10) : todayIso(),
      dueDateLabel: sale.isCredit ? "On receipt" : "Paid",
      lines: services.map((line) => ({
        description: line.serviceTypeName,
        details: line.serviceAreaName,
        quantity: 1,
        unitPrice: line.amount,
      })),
      discountAmount: sale.productDiscount ?? 0,
      taxName: settings.taxName,
      taxRate: settings.taxRate,
      paidAmount: sale.isCredit ? 0 : Math.max(0, sale.amount - (sale.productDiscount ?? 0)),
      notes: sale.receiptNumber
        ? `Generada desde venta recibo ${sale.receiptNumber}. ${sale.observations ?? ""}`.trim()
        : sale.observations ?? "",
      terms: settings.terms,
    };

    await createInvoice(invoice);
    toast.success(`Factura ${invoice.number} creada desde ventas`);
  }

  if (filteredData.length === 0) {
    return (
      <div className="space-y-4">
        {renderFilters()}
        <div className="rounded-lg border border-dashed p-12 text-center">
          {sales.length === 0 ? (
            <>
              <ShoppingCart className="mx-auto h-12 w-12 text-muted-foreground" />
              <p className="mt-2 text-lg font-medium text-muted-foreground">
                {t("empty.noSales")}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("empty.addFirst")}
              </p>
            </>
          ) : (
            <>
              <p className="text-lg font-medium text-muted-foreground">
                {t("empty.noMatch")}
              </p>
              <Button
                variant="outline"
                className="mt-4"
                onClick={clearFilters}
              >
                {common("clearFilters")}
              </Button>
            </>
          )}
        </div>
        <SaleForm
          open={showForm}
          onOpenChange={setShowForm}
          sale={editingSale}
        />
        {deleteDialog()}
      </div>
    );
  }

  // ── Filter controls ──────────────────────────────────────

  function renderFilters() {
    return (
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Button
            variant={showDeleted ? "default" : "outline"}
            size="sm"
            onClick={() => setShowDeleted(!showDeleted)}
            type="button"
          >
            {showDeleted ? t("showingDeleted") : t("showDeleted")}
          </Button>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          {/* Global search */}
          <div className="flex-1 min-w-[200px]">
            <Label htmlFor="search" className="sr-only">
              {common("search")}
            </Label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="search"
                placeholder={t("filters.search")}
                value={globalFilter}
                onChange={(e) => setGlobalFilter(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>

          {/* Date from */}
          <div className="w-[180px]">
            <Label className="text-xs text-muted-foreground">{t("filters.dateFrom")}</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className="w-full justify-start text-left font-normal"
                  type="button"
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {dateFrom
                    ? format(dateFrom, "dd/MM/yyyy")
                    : t("filters.dateFrom")}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={dateFrom}
                  onSelect={(d) => setDateFrom(d)}
                />
              </PopoverContent>
            </Popover>
          </div>

          {/* Date to */}
          <div className="w-[180px]">
            <Label className="text-xs text-muted-foreground">{t("filters.dateTo")}</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className="w-full justify-start text-left font-normal"
                  type="button"
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {dateTo ? format(dateTo, "dd/MM/yyyy") : t("filters.dateTo")}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={dateTo}
                  onSelect={(d) => setDateTo(d)}
                />
              </PopoverContent>
            </Popover>
          </div>

          {/* Employee filter */}
          <div className="w-[160px]">
            <Label htmlFor="emp-filter" className="sr-only">
              {t("filters.employee")}
            </Label>
            <Select value={employeeFilter} onValueChange={setEmployeeFilter}>
              <SelectTrigger id="emp-filter" aria-label={t("filters.employee")}>
                <SelectValue placeholder={t("filters.employee")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{common("all")}</SelectItem>
                {employees.map((emp) => (
                  <SelectItem key={emp.id} value={emp.id}>
                    {emp.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Client filter */}
          <div className="w-[160px]">
            <Label htmlFor="client-filter" className="sr-only">
              {t("filters.client")}
            </Label>
            <Select value={clientFilter} onValueChange={setClientFilter}>
              <SelectTrigger id="client-filter" aria-label={t("filters.client")}>
                <SelectValue placeholder={t("filters.client")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{common("all")}</SelectItem>
                {clients.map((client) => (
                  <SelectItem key={client.id} value={client.id}>
                    {client.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Service area filter */}
          <div className="w-[160px]">
            <Label htmlFor="area-filter" className="sr-only">
              {t("filters.serviceArea")}
            </Label>
            <Select value={areaFilter} onValueChange={setAreaFilter}>
              <SelectTrigger id="area-filter" aria-label={t("filters.serviceArea")}>
                <SelectValue placeholder={t("filters.serviceArea")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{common("all")}</SelectItem>
                {areas.map((area) => (
                  <SelectItem key={area.id} value={area.id}>
                    {area.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Service type filter */}
          <div className="w-[180px]">
            <Label htmlFor="service-type-filter" className="sr-only">
              {t("filters.serviceType")}
            </Label>
            <Select value={serviceTypeFilter} onValueChange={setServiceTypeFilter}>
              <SelectTrigger id="service-type-filter" aria-label={t("filters.serviceType")}>
                <SelectValue placeholder={t("filters.serviceType")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{common("all")}</SelectItem>
                {types.map((type) => (
                  <SelectItem key={type.id} value={type.id}>
                    {type.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Payment method filter */}
          <div className="w-[160px]">
            <Label htmlFor="pay-filter" className="sr-only">
              {t("filters.paymentMethod")}
            </Label>
            <Select value={paymentFilter} onValueChange={setPaymentFilter}>
              <SelectTrigger id="pay-filter" aria-label={t("filters.paymentMethod")}>
                <SelectValue placeholder={t("filters.paymentMethod")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{common("all")}</SelectItem>
                {paymentMethods.map((pm) => (
                  <SelectItem key={pm.id} value={pm.id}>
                    {pm.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Credit filter */}
          <div className="w-[160px]">
            <Label htmlFor="credit-filter" className="sr-only">
              {t("filters.credit")}
            </Label>
            <Select value={creditFilter} onValueChange={setCreditFilter}>
              <SelectTrigger id="credit-filter" aria-label={t("filters.credit")}>
                <SelectValue placeholder={t("filters.credit")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{common("all")}</SelectItem>
                <SelectItem value="credit">{t("credit")}</SelectItem>
                <SelectItem value="noCredit">{t("noCredit")}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Makeup filter */}
          <div className="w-[160px]">
            <Label htmlFor="makeup-filter" className="sr-only">
              {t("filters.makeup")}
            </Label>
            <Select value={makeupFilter} onValueChange={setMakeupFilter}>
              <SelectTrigger id="makeup-filter" aria-label={t("filters.makeup")}>
                <SelectValue placeholder={t("filters.makeup")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{common("all")}</SelectItem>
                <SelectItem value="makeup">{t("makeup")}</SelectItem>
                <SelectItem value="noMakeup">{t("noMakeup")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>
    );
  }

  // ── Delete confirmation ──────────────────────────────────

  function deleteDialog() {
    return (
      <AlertDialog
        open={!!deletingSale}
        onOpenChange={(open) => {
          if (!open) setDeletingSale(undefined);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("delete.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("delete.description")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{common("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                if (deletingSale) {
                  await removeSale(deletingSale.id);
                  setDeletingSale(undefined);
                }
              }}
            >
              {t("delete.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    );
  }

  // ── Render ───────────────────────────────────────────────

  return (
    <div className="space-y-4">
      {renderFilters()}

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead key={header.id}>
                    {header.isPlaceholder ? null : (
                      <button
                        className="flex items-center gap-1 select-none"
                        onClick={header.column.getToggleSortingHandler()}
                      >
                        {flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )}
                        {header.column.getCanSort() && (
                          <>
                            {{
                              asc: <ChevronUp className="h-4 w-4" />,
                              desc: <ChevronDown className="h-4 w-4" />,
                            }[header.column.getIsSorted() as string] ?? (
                              <ChevronsUpDown className="h-4 w-4 text-muted-foreground" />
                            )}
                          </>
                        )}
                      </button>
                    )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map((row) => (
              <Fragment key={row.id}>
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell
                      key={cell.id}
                      className={WRAPPED_COLUMN_IDS.has(cell.column.id) ? "whitespace-normal" : ""}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
                {row.getIsExpanded() && row.original.productLines && row.original.productLines.length > 0 && (
                  <TableRow key={`${row.id}-detail`} className="bg-muted/30">
                    <TableCell colSpan={row.getVisibleCells().length} className="p-2">
                      <div className="px-4 py-2">
                        <p className="text-xs font-medium text-muted-foreground mb-1">
                          {t("products.title")}
                        </p>
                        <div className="space-y-1">
                          {row.original.productLines.map((line, idx) => (
                            <div key={idx} className="flex items-center justify-between text-sm">
                              <span className="flex-1">{line.productName}</span>
                              <span className="text-muted-foreground mx-2">
                                {line.quantity} × {formatCurrency(line.unitValue, locale)}
                              </span>
                              <span className="font-medium">
                                {formatCurrency(line.totalDiscount, locale)}
                              </span>
                            </div>
                          ))}
                        </div>
                        <div className="border-t mt-2 pt-1 text-xs text-muted-foreground">
                          {t("products.productDiscount")}: {formatCurrency(row.original.productDiscount ?? 0, locale)}
                        </div>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span>
            {common("pageOf", {
              page: table.getState().pagination.pageIndex + 1,
              total: table.getPageCount(),
            })}
          </span>
          <Select
            value={String(table.getState().pagination.pageSize)}
            onValueChange={(value) => {
              table.setPageSize(Number(value));
            }}
          >
            <SelectTrigger className="w-[80px]" aria-label={common("rowsPerPage")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[10, 25, 50].map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
          >
            <ChevronLeft className="h-4 w-4" />
            {common("previous")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
          >
            {common("next")}
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Edit form dialog */}
      <SaleForm
        open={showForm}
        onOpenChange={(open) => {
          setShowForm(open);
          if (!open) setEditingSale(undefined);
        }}
        sale={editingSale}
      />

      {/* Delete confirmation */}
      {deleteDialog()}
    </div>
  );
}
