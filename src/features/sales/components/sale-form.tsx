"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { toast } from "sonner";
import { Timestamp } from "firebase/firestore";
import { CalendarIcon, Loader2, Plus, UserPlus, X } from "lucide-react";
import { format } from "date-fns";
import { enUS, es } from "date-fns/locale";
import { useTranslations } from "next-intl";
import { useLocale } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Switch } from "@/components/ui/switch";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";

import { useSalesContext } from "../contexts/sales-context";
import { useClients } from "../hooks/use-clients";
import { useEmployees } from "../hooks/use-employees";
import { useServiceAreas } from "../hooks/use-service-areas";
import { useServiceTypes } from "../hooks/use-service-types";
import { usePaymentMethods } from "@/features/payment-methods/hooks/use-payment-methods";
import { useProducts } from "@/features/products/hooks/use-products";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { EmployeeFormDialog } from "./employee-form-dialog";
import type { Sale, ProductLine, SaleServiceLine } from "../types";
import { saleFormSchema } from "../types";
import { formatCurrency } from "@/shared/lib/currency";

// ── Props ────────────────────────────────────────────────────

interface SaleFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sale?: Sale;
}

type FormErrors = Partial<Record<string, string>>;

// ── Component ────────────────────────────────────────────────

export function SaleForm({ open, onOpenChange, sale }: SaleFormProps) {
  const { user } = useAuth();
  const locale = useLocale();
  const { clients } = useClients(user?.uid ?? "");
  const { employees } = useEmployees(user?.uid ?? "");
  const { areas } = useServiceAreas(user?.uid ?? "");
  const { types } = useServiceTypes(user?.uid ?? "");
  const { activeMethods: paymentMethods } = usePaymentMethods();
  const { activeProducts, isLoading: productsLoading } = useProducts(user?.uid ?? "");
  const { addSale, editSale } = useSalesContext();
  const t = useTranslations("sales");
  const common = useTranslations("common");

  const [date, setDate] = useState<Date>(new Date());
  const [clientId, setClientId] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [serviceAreaId, setServiceAreaId] = useState("");
  const [serviceTypeId, setServiceTypeId] = useState("");
  const [serviceLines, setServiceLines] = useState<SaleServiceLine[]>([]);
  const [paymentMethod, setPaymentMethod] = useState("");
  const [isCredit, setIsCredit] = useState(false);
  const [chargeFeeToClient, setChargeFeeToClient] = useState(false);
  const [observations, setObservations] = useState("");
  const [productLines, setProductLines] = useState<ProductLine[]>([]);
  const [selectedProductId, setSelectedProductId] = useState("");
  const [lineQuantity, setLineQuantity] = useState(1);

  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [showEmployeeForm, setShowEmployeeForm] = useState(false);

  const isEditing = !!sale;

  // ── Derived values from selected service type ────────────

  const selectedType = useMemo(() => {
    if (!serviceTypeId) return null;
    return types.find((t) => t.id === serviceTypeId) ?? null;
  }, [types, serviceTypeId]);

  const amount = useMemo(() => {
    if (serviceLines.length > 0) {
      return serviceLines.reduce((sum, line) => sum + line.amount, 0);
    }

    return selectedType?.price ?? 0;
  }, [selectedType?.price, serviceLines]);
  const isMakeup = selectedType?.isMakeup ?? false;
  const selectedPaymentMethod = useMemo(() => {
    if (!paymentMethod) return null;
    return paymentMethods.find((pm) => pm.id === paymentMethod) ?? null;
  }, [paymentMethods, paymentMethod]);
  const paymentFeePct = selectedPaymentMethod?.feePct ?? 0;
  const totalCharged = chargeFeeToClient ? amount * (1 + paymentFeePct / 100) : amount;

  const productDiscount = useMemo(() => {
    return productLines.reduce((sum, line) => sum + line.totalDiscount, 0);
  }, [productLines]);

  const commissionBase = Math.max(0, amount - productDiscount);
  const employeeShare = commissionBase * 0.5;
  const businessShare = commissionBase * 0.5;

  const selectedProductForLine = useMemo(() => {
    if (!selectedProductId) return null;
    return activeProducts.find((p) => p.id === selectedProductId) ?? null;
  }, [activeProducts, selectedProductId]);

  const lineTotalPreview = useMemo(() => {
    if (!selectedProductForLine) return 0;
    return selectedProductForLine.unitPrice * lineQuantity;
  }, [selectedProductForLine, lineQuantity]);

  // ── Filtered service types by selected area ─────────────

  const filteredTypes = useMemo(() => {
    if (!serviceAreaId) return [];
    return types.filter((t) => t.areaId === serviceAreaId);
  }, [types, serviceAreaId]);

  // ── Populate form when editing ──────────────────────────

  useEffect(() => {
    if (sale) {
      setDate(sale.date.toDate());
      setClientId(sale.clientId);
      setEmployeeId(sale.employeeId);
      setServiceAreaId(sale.serviceAreaId);
      setServiceTypeId(sale.serviceTypeId);
      setServiceLines(
        sale.serviceLines?.length
          ? sale.serviceLines
          : [
              {
                serviceAreaId: sale.serviceAreaId,
                serviceAreaName: sale.serviceAreaName,
                serviceTypeId: sale.serviceTypeId,
                serviceTypeName: sale.serviceTypeName,
                amount: sale.amount,
                isMakeup: sale.isMakeup,
              },
            ],
      );
      setPaymentMethod(sale.paymentMethod ?? "");
      setIsCredit(sale.isCredit);
      setChargeFeeToClient(sale.chargeFeeToClient ?? false);
      setObservations(sale.observations ?? "");
      setProductLines(sale.productLines ?? []);
    }
  }, [sale]);

  // ── Reset when opening for create ───────────────────────

  useEffect(() => {
    if (open && !sale) {
      setDate(new Date());
      setClientId("");
      setEmployeeId("");
      setServiceAreaId("");
      setServiceTypeId("");
      setServiceLines([]);
      setPaymentMethod("");
      setIsCredit(false);
      setChargeFeeToClient(false);
      setObservations("");
      setProductLines([]);
      setSelectedProductId("");
      setLineQuantity(1);
      setErrors({});
      setSubmitError(null);
    }
  }, [open, sale]);

  function validate(): FormErrors {
    const primaryService = serviceLines[0];
    const result = saleFormSchema.safeParse({
      date: Timestamp.fromDate(date),
      clientId,
      employeeId,
      serviceAreaId: primaryService?.serviceAreaId ?? serviceAreaId,
      serviceTypeId: primaryService?.serviceTypeId ?? serviceTypeId,
      serviceLines:
        serviceLines.length > 0
          ? serviceLines
          : selectedType && serviceAreaId && serviceTypeId
            ? [
                {
                  serviceAreaId,
                  serviceAreaName: areas.find((area) => area.id === serviceAreaId)?.name ?? "",
                  serviceTypeId,
                  serviceTypeName: selectedType.name,
                  amount: selectedType.price,
                  isMakeup: selectedType.isMakeup,
                },
              ]
            : undefined,
      paymentMethod,
      paymentFeePct,
      isCredit,
      observations: observations || undefined,
    });

    if (result.success) return {};

    const fieldErrors: FormErrors = {};
    for (const issue of result.error.issues) {
      const path = issue.path.join(".");
      if (!fieldErrors[path]) {
        fieldErrors[path] = issue.message;
      }
    }
    return fieldErrors;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const validationErrors = validate();
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    setIsSubmitting(true);
    setSubmitError(null);

    const normalizedServiceLines =
      serviceLines.length > 0
        ? serviceLines
        : selectedType
          ? [
              {
                serviceAreaId,
                serviceAreaName: areas.find((area) => area.id === serviceAreaId)?.name ?? "",
                serviceTypeId,
                serviceTypeName: selectedType.name,
                amount: selectedType.price,
                isMakeup: selectedType.isMakeup,
              },
            ]
          : [];

    const formData = {
      date: Timestamp.fromDate(date),
      clientId,
      employeeId,
      serviceAreaId: normalizedServiceLines[0]?.serviceAreaId ?? serviceAreaId,
      serviceTypeId: normalizedServiceLines[0]?.serviceTypeId ?? serviceTypeId,
      serviceLines: normalizedServiceLines.length > 0 ? normalizedServiceLines : undefined,
      paymentMethod,
      paymentFeePct,
      isCredit,
      chargeFeeToClient: chargeFeeToClient || undefined,
      observations: observations || undefined,
      productLines: productLines.length > 0 ? productLines : undefined,
    };

    try {
      if (isEditing && sale) {
        await editSale(sale.id, formData);
        toast.success(t("toast.updated"));
      } else {
        // Resolve catalog names for denormalization
        const client = clients.find((c) => c.id === clientId);
        const employee = employees.find((e) => e.id === employeeId);
        const area = areas.find((a) => a.id === formData.serviceAreaId);
        const type = types.find((t) => t.id === formData.serviceTypeId);
        const pm = paymentMethods.find((m) => m.id === paymentMethod);

        if (!client || !employee || !area || !type || !pm) {
          throw new Error("Error al resolver datos del catálogo");
        }

        await addSale(formData, {
          clientName: client.name,
          employeeName: employee.name,
          areaName: area.name,
          typeName: type.name,
          typePrice: type.price,
          typeIsMakeup: type.isMakeup,
          paymentMethodName: pm.name,
        });
        toast.success(t("toast.created"));
      }
      onOpenChange(false);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Error al guardar la venta";
      setSubmitError(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  function getError(field: string): string | undefined {
    return errors[field];
  }

  const dateLocale = locale === "es" ? es : enUS;

  function getPaymentMethodName(methodId: string): string {
    const pm = paymentMethods.find((m) => m.id === methodId);
    return pm?.name ?? methodId;
  }

  const handleAddLine = useCallback(() => {
    if (!selectedProductForLine || lineQuantity <= 0) return;
    const line: ProductLine = {
      productId: selectedProductForLine.id,
      productName: selectedProductForLine.name,
      unit: selectedProductForLine.unit,
      quantity: lineQuantity,
      unitValue: selectedProductForLine.unitPrice,
      totalDiscount: selectedProductForLine.unitPrice * lineQuantity,
    };
    setProductLines((prev) => [...prev, line]);
    setSelectedProductId("");
    setLineQuantity(1);
  }, [selectedProductForLine, lineQuantity]);

  const handleRemoveLine = useCallback((index: number) => {
    setProductLines((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const handleAddServiceLine = useCallback(() => {
    if (!selectedType || !serviceAreaId) return;
    const area = areas.find((a) => a.id === serviceAreaId);
    if (!area) return;

    setServiceLines((prev) => [
      ...prev,
      {
        serviceAreaId,
        serviceAreaName: area.name,
        serviceTypeId: selectedType.id,
        serviceTypeName: selectedType.name,
        amount: selectedType.price,
        isMakeup: selectedType.isMakeup,
      },
    ]);
    setServiceTypeId("");
  }, [areas, selectedType, serviceAreaId]);

  const handleRemoveServiceLine = useCallback((index: number) => {
    setServiceLines((prev) => prev.filter((_, i) => i !== index));
  }, []);

  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[550px]">
        <DialogHeader>
          <DialogTitle>{isEditing ? t("form.titleEdit") : t("form.titleNew")}</DialogTitle>
          <DialogDescription>
            {isEditing ? t("form.descEdit") : t("form.descNew")}
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="max-h-[calc(90vh-120px)] pr-4">
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Date */}
            <div className="space-y-2">
              <Label htmlFor="date">{t("form.date")}</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    id="date"
                    variant="outline"
                    className="w-full pl-3 text-left font-normal"
                    type="button"
                  >
                    {date ? (
                      format(date, "PPP", { locale: dateLocale })
                    ) : (
                      <span className="text-muted-foreground">
                        {t("form.datePlaceholder")}
                      </span>
                    )}
                    <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={date}
                    onSelect={(d) => d && setDate(d)}
                    disabled={(d: Date) =>
                      d > new Date() || d < new Date("2020-01-01")
                    }
                  />
                </PopoverContent>
              </Popover>
              {getError("date") && (
                <p className="text-sm text-destructive">{getError("date")}</p>
              )}
            </div>

            {/* Client */}
            <div className="space-y-2">
              <Label htmlFor="client">{t("form.client")}</Label>
              <Select onValueChange={setClientId} value={clientId}>
                <SelectTrigger id="client" aria-label={t("form.client")}>
                  <SelectValue placeholder={t("form.clientPlaceholder")} />
                </SelectTrigger>
                <SelectContent>
                  {clients.length === 0 ? (
                    <SelectItem value="__none__" disabled>
                      {t("form.clientEmpty")}
                    </SelectItem>
                  ) : (
                    clients.map((client) => (
                      <SelectItem key={client.id} value={client.id}>
                        {client.name}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
              {getError("clientId") && (
                <p className="text-sm text-destructive">{getError("clientId")}</p>
              )}
            </div>

            {/* Employee */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="employee">{t("form.employee")}</Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-xs text-muted-foreground hover:text-foreground"
                  onClick={() => setShowEmployeeForm(true)}
                >
                  <UserPlus className="h-3 w-3 mr-1" />
                  {t("form.addEmployee")}
                </Button>
              </div>
              <Select onValueChange={setEmployeeId} value={employeeId}>
                <SelectTrigger id="employee" aria-label={t("form.employee")}>
                  <SelectValue placeholder={t("form.employeePlaceholder")} />
                </SelectTrigger>
                <SelectContent>
                  {employees.length === 0 ? (
                    <SelectItem value="__none__" disabled>
                      {t("form.employeeEmpty")}
                    </SelectItem>
                  ) : (
                    employees.map((emp) => (
                      <SelectItem key={emp.id} value={emp.id}>
                        {emp.name}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
              {getError("employeeId") && (
                <p className="text-sm text-destructive">{getError("employeeId")}</p>
              )}
            </div>

            {/* Service Area */}
            <div className="space-y-2">
              <Label htmlFor="area">{t("form.serviceArea")}</Label>
              <Select onValueChange={(v) => { setServiceAreaId(v); setServiceTypeId(""); }} value={serviceAreaId}>
                <SelectTrigger id="area" aria-label={t("form.serviceArea")}>
                  <SelectValue placeholder={t("form.areaPlaceholder")} />
                </SelectTrigger>
                <SelectContent>
                  {areas.length === 0 ? (
                    <SelectItem value="__none__" disabled>
                      {t("form.areaEmpty")}
                    </SelectItem>
                  ) : (
                    areas.map((area) => (
                      <SelectItem key={area.id} value={area.id}>
                        {area.name}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
              {getError("serviceAreaId") && (
                <p className="text-sm text-destructive">{getError("serviceAreaId")}</p>
              )}
            </div>

            {/* Service Type */}
            <div className="space-y-2">
              <Label htmlFor="type">{t("form.serviceType")}</Label>
              <div className="flex gap-2">
                <Select
                  onValueChange={setServiceTypeId}
                  value={serviceTypeId}
                  disabled={!serviceAreaId}
                >
                  <SelectTrigger id="type" aria-label={t("form.serviceType")}>
                    <SelectValue
                      placeholder={
                        !serviceAreaId
                          ? t("form.typeNoArea")
                          : t("form.typePlaceholder")
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {filteredTypes.length === 0 ? (
                      <SelectItem value="__none__" disabled>
                        {t("form.typeEmpty")}
                      </SelectItem>
                    ) : (
                      filteredTypes.map((type) => (
                        <SelectItem key={type.id} value={type.id}>
                          {type.name} — {formatCurrency(type.price, locale)}
                          {type.isMakeup ? ` (${t("makeup")})` : ""}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleAddServiceLine}
                  disabled={!selectedType}
                >
                  <Plus className="mr-2 h-4 w-4" />
                  Agregar
                </Button>
              </div>
              {getError("serviceTypeId") && (
                <p className="text-sm text-destructive">{getError("serviceTypeId")}</p>
              )}
            </div>

            {/* Derived values display */}
            {(selectedType || serviceLines.length > 0) && (
              <div className="rounded-lg border bg-muted/50 p-3 space-y-1">
                {serviceLines.length > 0 && (
                  <div className="mb-2 space-y-1">
                    {serviceLines.map((line, index) => (
                      <div key={`${line.serviceTypeId}-${index}`} className="flex items-center justify-between rounded-md bg-background px-2 py-1 text-sm">
                        <span>
                          {line.serviceTypeName}
                          <span className="ml-2 text-xs text-muted-foreground">{line.serviceAreaName}</span>
                        </span>
                        <span className="flex items-center gap-2 font-medium">
                          {formatCurrency(line.amount, locale)}
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-6 w-6 p-0 text-muted-foreground hover:text-destructive"
                            onClick={() => handleRemoveServiceLine(index)}
                          >
                            <X className="h-3 w-3" />
                          </Button>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">{t("form.amount")}</span>
                  <span className="font-medium">{formatCurrency(amount, locale)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">{t("form.paymentFee")}</span>
                  <span className="font-medium">{paymentFeePct}%</span>
                </div>
                {chargeFeeToClient && paymentFeePct > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">{t("form.totalCharged")}</span>
                    <span className="font-medium">{formatCurrency(totalCharged, locale)}</span>
                  </div>
                )}
                {isMakeup && (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">{t("form.makeupLabel")}</span>
                    <Badge variant="outline">{t("makeup")}</Badge>
                  </div>
                )}
              </div>
            )}

            {/* Products Section */}
            {selectedType && (
              <div className="rounded-lg border bg-muted/50 p-3 space-y-3">
                <h3 className="text-sm font-medium">{t("products.title")}</h3>

                {/* Add line controls */}
                <div className="flex items-end gap-2">
                  <div className="flex-1 space-y-1">
                    <Label htmlFor="product-select" className="text-xs">{t("products.product")}</Label>
                    <Select onValueChange={setSelectedProductId} value={selectedProductId}>
                      <SelectTrigger id="product-select" className="w-full">
                        <SelectValue placeholder={t("products.selectProduct")} />
                      </SelectTrigger>
                      <SelectContent>
                        {productsLoading ? (
                          <SelectItem value="__loading__" disabled>
                            {common("loading")}
                          </SelectItem>
                        ) : activeProducts.length === 0 ? (
                          <SelectItem value="__none__" disabled>
                            {t("products.noProducts")}
                          </SelectItem>
                        ) : (
                          activeProducts.map((product) => (
                            <SelectItem key={product.id} value={product.id}>
                              {product.name} — {formatCurrency(product.unitPrice, locale)} /{product.unit}
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="w-20 space-y-1">
                    <Label htmlFor="product-qty" className="text-xs">{t("products.quantity")}</Label>
                    <Input
                      id="product-qty"
                      type="number"
                      min={1}
                      value={lineQuantity}
                      onChange={(e) => setLineQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleAddLine}
                    disabled={!selectedProductForLine || lineQuantity <= 0}
                  >
                    <Plus className="h-4 w-4 mr-1" />
                    {t("products.addProduct")}
                  </Button>
                </div>

                {/* Line items list */}
                {productLines.length > 0 && (
                  <div className="space-y-1">
                    {productLines.map((line, index) => (
                      <div key={index} className="flex items-center justify-between text-sm bg-background rounded px-2 py-1">
                        <span className="flex-1">{line.productName}</span>
                        <span className="text-muted-foreground mx-2">
                          {line.quantity} × {formatCurrency(line.unitValue, locale)}
                        </span>
                        <span className="font-medium min-w-[80px] text-right">
                          {formatCurrency(line.totalDiscount, locale)}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 w-6 p-0 ml-1 text-muted-foreground hover:text-destructive"
                          onClick={() => handleRemoveLine(index)}
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Summary */}
                {productLines.length > 0 && (
                  <div className="border-t pt-2 space-y-1 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">{t("products.productDiscount")}</span>
                      <span className="font-medium text-destructive">-{formatCurrency(productDiscount, locale)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">{t("products.commissionBase")}</span>
                      <span className="font-medium">{formatCurrency(commissionBase, locale)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">{t("products.employeeShare")}</span>
                      <span className="font-medium">{formatCurrency(employeeShare, locale)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">{t("products.businessShare")}</span>
                      <span className="font-medium">{formatCurrency(businessShare, locale)}</span>
                    </div>
                  </div>
                )}
              </div>
            )}

              {/* Payment Method */}
              <div className="space-y-2">
                <Label htmlFor="paymentMethod">{t("form.paymentMethod")}</Label>
                <Select onValueChange={setPaymentMethod} value={paymentMethod}>
                  <SelectTrigger id="paymentMethod" aria-label={t("form.paymentMethod")}>
                    <SelectValue placeholder={t("form.paymentMethodPlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {paymentMethods.length === 0 ? (
                      <SelectItem value="__none__" disabled>
                        {t("form.paymentMethodEmpty")}
                      </SelectItem>
                    ) : (
                      paymentMethods.map((pm) => (
                        <SelectItem key={pm.id} value={pm.id}>
                          {pm.name}
                          {pm.feePct > 0 && (
                            <span className="ml-2 text-xs text-muted-foreground">
                              ({pm.feePct}%)
                            </span>
                          )}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
                {getError("paymentMethod") && (
                  <p className="text-sm text-destructive">{getError("paymentMethod")}</p>
                )}
              </div>

            {/* Charge fee to client */}
            {paymentFeePct > 0 && (
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div className="space-y-0.5">
                  <Label htmlFor="chargeFeeToClient">{t("form.chargeFeeToClient")}</Label>
                  <p className="text-xs text-muted-foreground">
                    {t("form.chargeFeeToClientHint", { fee: paymentFeePct })}
                  </p>
                </div>
                <Switch
                  id="chargeFeeToClient"
                  checked={chargeFeeToClient}
                  onCheckedChange={setChargeFeeToClient}
                />
              </div>
            )}

            {/* Is Credit */}
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div className="space-y-0.5">
                <Label htmlFor="isCredit">{t("form.isCredit")}</Label>
                <p className="text-xs text-muted-foreground">
                  {t("form.isCreditHint")}
                </p>
              </div>
              <Switch
                id="isCredit"
                checked={isCredit}
                onCheckedChange={setIsCredit}
              />
            </div>

            {/* Observations */}
            <div className="space-y-2">
              <Label htmlFor="observations">{t("form.observations")}</Label>
              <Input
                id="observations"
                placeholder={t("form.observationsPlaceholder")}
                value={observations}
                onChange={(e) => setObservations(e.target.value)}
              />
              {getError("observations") && (
                <p className="text-sm text-destructive">
                  {getError("observations")}
                </p>
              )}
            </div>

            {/* Submit error */}
            {submitError && (
              <div
                role="alert"
                className="rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive"
              >
                {submitError}
              </div>
            )}

            {/* Submit button */}
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {common("saving")}
                </>
              ) : (
                isEditing ? t("form.submitEdit") : t("form.submitNew")
              )}
            </Button>
          </form>
        </ScrollArea>
      </DialogContent>
    </Dialog>

    {/* Quick employee creation */}
    <EmployeeFormDialog
      open={showEmployeeForm}
      onOpenChange={setShowEmployeeForm}
      onCreated={(id) => {
        setEmployeeId(id);
        setShowEmployeeForm(false);
      }}
    />
    </>
  );
}
