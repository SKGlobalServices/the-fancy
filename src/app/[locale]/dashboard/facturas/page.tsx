"use client";

import Image from "next/image";
import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Copy, FileText, Mail, Plus, Printer, Settings, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { getIdToken } from "@/features/auth/services/auth-service";
import { useInvoiceSettings } from "@/features/invoices/hooks/use-invoice-settings";
import { useInvoices } from "@/features/invoices/hooks/use-invoices";
import {
  DEFAULT_INVOICE_SETTINGS,
  computeInvoiceBalance,
  computeInvoiceDiscount,
  computeInvoiceSubtotal,
  computeInvoiceTax,
  computeInvoiceTotal,
} from "@/features/invoices/services/invoice-service";
import {
  invoiceFormSchema,
  invoiceSettingsSchema,
  type Invoice,
  type InvoiceCurrency,
  type InvoiceDocumentType,
  type InvoiceFormData,
  type InvoiceLine,
  type InvoiceSettings,
} from "@/features/invoices/types";

const EMPTY_LINE: InvoiceLine = {
  description: "",
  details: "",
  quantity: 1,
  unitPrice: 0,
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function nextDocumentNumber(count: number, documentType: InvoiceDocumentType): string {
  const prefix = documentType === "invoice" ? "INV" : "EST";

  return `${prefix}${String(count + 1).padStart(4, "0")}`;
}

function formatInvoiceMoney(value: number, currency: InvoiceCurrency): string {
  const locale = currency === "AWG" ? "nl-AW" : "en-US";
  const prefix = currency === "AWG" ? "Afl" : "USD ";

  return `${prefix}${value.toLocaleString(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function buildInitialForm(
  number: string,
  settings: InvoiceSettings,
  documentType: InvoiceDocumentType,
): InvoiceFormData {
  return {
    documentType,
    number,
    status: "draft",
    currency: settings.defaultCurrency,
    customer: {
      name: "",
      phone: "",
      email: "",
      address: "",
    },
    issueDate: todayIso(),
    dueDateLabel: "On receipt",
    lines: [
      {
        description: "DO IT YOURSELF MAKEUP CLASS",
        details: "Makeup Workshop",
        quantity: 1,
        unitPrice: 275,
      },
    ],
    discountAmount: 0,
    taxName: settings.taxName,
    taxRate: settings.taxRate,
    paidAmount: 0,
    notes: "",
    terms: settings.terms,
  };
}

function applyTemplateTokens(template: string, invoice: InvoiceFormData): string {
  return template
    .replaceAll("{number}", invoice.number)
    .replaceAll("{customer}", invoice.customer.name || "customer");
}

const accentPresets = [
  "#111111",
  "#5b5f9f",
  "#0057d8",
  "#008c95",
  "#ff7a1a",
  "#d81b60",
  "#7b3f98",
  "#8b6f47",
];

function formatInvoiceDate(value: string, settings: InvoiceSettings): string {
  if (settings.dateFormat === "long") {
    return new Date(`${value}T00:00:00`).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }

  return value;
}

function getLogoWidth(settings: InvoiceSettings): number {
  if (settings.logoSize === "small") return 86;
  if (settings.logoSize === "large") return 160;
  return 130;
}

function getPreviewTypography(settings: InvoiceSettings): string {
  const sizeClass =
    settings.fontSize === "small"
      ? "text-[92%]"
      : settings.fontSize === "large"
        ? "text-[108%]"
        : "";
  const spacingClass =
    settings.lineSpacing === "compact"
      ? "leading-tight"
      : settings.lineSpacing === "relaxed"
        ? "leading-relaxed"
        : "leading-normal";

  return `${sizeClass} ${spacingClass}`;
}

function InvoicePreview({
  invoice,
  settings,
}: {
  invoice: InvoiceFormData;
  settings: InvoiceSettings;
}) {
  const subtotal = computeInvoiceSubtotal(invoice);
  const discount = computeInvoiceDiscount(invoice);
  const tax = computeInvoiceTax(invoice);
  const total = computeInvoiceTotal(invoice);
  const balance = computeInvoiceBalance(invoice);
  const isClassic = settings.templateStyle === "classic";
  const isModern = settings.templateStyle === "modern";
  const isMinimal = settings.templateStyle === "minimal";
  const logoWidth = getLogoWidth(settings);
  const documentTitle =
    invoice.documentType === "estimate"
      ? settings.customLabels.estimate
      : settings.customLabels.invoice;
  const typographyClass = getPreviewTypography(settings);

  if (isMinimal) {
    return (
      <div className={`min-h-[900px] bg-white p-10 text-[#2c3139] shadow-sm print:shadow-none ${typographyClass}`}>
        <div className="mt-28 flex items-end justify-between border-b-2 pb-3">
          <div>
            {settings.showCompanyName ? (
              <p className="text-2xl font-bold">{settings.legalName}</p>
            ) : null}
            {settings.showShortCompanyName ? (
              <p className="text-sm text-[#777]">{settings.shortCompanyName || settings.brandName}</p>
            ) : null}
            {settings.showLicenseNumber ? (
              <div className="mt-2 space-y-0.5 text-xs leading-snug text-[#777]">
                <p>{settings.chamberRegistration}</p>
                {settings.licenseNumber ? <p>License / registration: {settings.licenseNumber}</p> : null}
                <p>{settings.address}</p>
              </div>
            ) : null}
          </div>
          <p className="text-2xl font-bold uppercase">{documentTitle}</p>
        </div>

        <div className="grid grid-cols-[1fr_220px] gap-8 py-5">
          <div className="grid grid-cols-[70px_1fr] gap-x-4 text-sm">
            <p className="font-bold uppercase text-[color:var(--accent)]" style={{ "--accent": settings.accentColor } as CSSProperties}>
              {settings.customLabels.billTo}
            </p>
            <div>
              <p className="text-lg font-bold">{invoice.customer.name || "Customer name"}</p>
              <p className="text-[#777]">{invoice.customer.email}</p>
              <p className="whitespace-pre-line text-[#777]">{invoice.customer.address}</p>
            </div>
          </div>
          <div className="grid grid-cols-[90px_1fr] gap-x-2 text-right text-sm">
            <p className="font-bold text-[color:var(--accent)]" style={{ "--accent": settings.accentColor } as CSSProperties}>
              {settings.customLabels.number}
            </p>
            <p>{invoice.number}</p>
            <p className="font-bold text-[color:var(--accent)]" style={{ "--accent": settings.accentColor } as CSSProperties}>
              {settings.customLabels.date}
            </p>
            <p>{formatInvoiceDate(invoice.issueDate, settings)}</p>
            {settings.showDueDate ? (
              <>
                <p className="font-bold text-[color:var(--accent)]" style={{ "--accent": settings.accentColor } as CSSProperties}>
                  {settings.customLabels.dueDate}
                </p>
                <p>{invoice.dueDateLabel}</p>
              </>
            ) : null}
          </div>
        </div>

        <div
          className={`grid ${
            settings.showQuantityAndUnitPrice || settings.showAmount
              ? "grid-cols-[1fr_100px_140px_90px_130px]"
              : "grid-cols-1"
          } px-5 py-3 text-sm font-bold text-white`}
          style={{ background: settings.accentColor }}
        >
          <p>{settings.customLabels.description}</p>
          {settings.showQuantityAndUnitPrice ? <p className="text-center">{settings.customLabels.quantity}</p> : null}
          {settings.showQuantityAndUnitPrice ? <p className="text-right">{settings.customLabels.unitPrice}</p> : null}
          {settings.showTaxes ? <p className="text-right">{settings.customLabels.tax}</p> : null}
          {settings.showAmount ? <p className="text-right">{settings.customLabels.amount}</p> : null}
        </div>

        {invoice.lines.map((line, index) => (
          <div
            key={index}
            className={`grid ${
              settings.showQuantityAndUnitPrice || settings.showAmount
                ? "grid-cols-[1fr_100px_140px_90px_130px]"
                : "grid-cols-1"
            } border-b px-5 py-4 text-sm`}
          >
            <div>
              <p className="font-bold">{line.description || "Service description"}</p>
              {line.details ? <p className="mt-1 text-[#777]">{line.details}</p> : null}
            </div>
            {settings.showQuantityAndUnitPrice ? <p className="text-center">{line.quantity}</p> : null}
            {settings.showQuantityAndUnitPrice ? <p className="text-right">{formatInvoiceMoney(line.unitPrice, invoice.currency)}</p> : null}
            {settings.showTaxes ? <p className="text-right">{invoice.taxRate ?? 0} %</p> : null}
            {settings.showAmount ? <p className="text-right">{formatInvoiceMoney(line.quantity * line.unitPrice, invoice.currency)}</p> : null}
          </div>
        ))}

        <div className="ml-auto mt-8 w-[360px] space-y-1 text-right text-sm">
          <div className="grid grid-cols-2">
            <p className="font-bold">SUBTOTAL:</p>
            <p>{formatInvoiceMoney(subtotal, invoice.currency)}</p>
          </div>
          {settings.showDiscount && discount > 0 ? (
            <div className="grid grid-cols-2">
              <p className="font-bold">DISCOUNT:</p>
              <p>-{formatInvoiceMoney(discount, invoice.currency)}</p>
            </div>
          ) : null}
          {settings.showTaxes && (invoice.taxRate ?? 0) > 0 ? (
            <div className="grid grid-cols-2">
              <p className="font-bold">{invoice.taxName || settings.taxName}:</p>
              <p>{formatInvoiceMoney(tax, invoice.currency)}</p>
            </div>
          ) : null}
          <div className="mt-4 grid grid-cols-2 px-5 py-3 text-xl font-bold text-white" style={{ background: "#242424" }}>
            <p>{settings.customLabels.total}</p>
            <p>{formatInvoiceMoney(total, invoice.currency)}</p>
          </div>
          {invoice.paidAmount > 0 ? (
            <div className="grid grid-cols-2">
              <p className="font-bold">PAID:</p>
              <p>{formatInvoiceMoney(invoice.paidAmount, invoice.currency)}</p>
            </div>
          ) : null}
          {balance !== total ? (
            <div className="grid grid-cols-2 font-bold">
              <p>BALANCE DUE:</p>
              <p>{formatInvoiceMoney(balance, invoice.currency)}</p>
            </div>
          ) : null}
        </div>

        {invoice.notes ? (
          <div className="mt-12 text-sm">
            <p className="font-bold">{settings.customLabels.notes}</p>
            <p className="whitespace-pre-line text-[#777]">{invoice.notes}</p>
          </div>
        ) : null}

        {settings.terms ? (
          <div className="mt-10 text-sm text-[#777]">
            <p className="font-bold text-[#2c3139]">{settings.customLabels.terms}</p>
            <p className="whitespace-pre-line">{invoice.terms}</p>
          </div>
        ) : null}

        {settings.showCompanySignature ? (
          <div className="mt-16 text-right text-sm">
            {settings.signatureImageSrc ? (
              <Image
                src={settings.signatureImageSrc}
                alt={settings.signatureName}
                width={180}
                height={80}
                className="ml-auto h-auto"
                unoptimized
              />
            ) : (
              <p className="font-semibold">{settings.companySignature}</p>
            )}
            <p className="text-[#777]">{settings.signatureName}</p>
          </div>
        ) : null}

        {settings.showThankYou ? (
          <p className="mt-8 text-center text-sm font-semibold text-[#777]">
            {settings.customLabels.thankYou}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className={`min-h-[900px] bg-white p-10 text-[#2c3139] shadow-sm print:shadow-none ${typographyClass}`}>
      <div
        className={`flex items-start justify-between ${
          isModern ? "rounded-t-xl p-6 text-white" : ""
        }`}
        style={isModern ? { background: settings.accentColor } : undefined}
      >
        <div className="space-y-3">
          <Image
            src={settings.logoSrc || "/logo.png"}
            alt={settings.brandName}
            width={logoWidth}
            height={logoWidth}
            className={`h-auto ${settings.removeLogoBackground ? "mix-blend-multiply" : ""}`}
            style={{ width: logoWidth }}
            unoptimized
          />
        </div>
        <div className="max-w-[430px] text-right">
          <p className={`text-5xl font-light tracking-wide ${isModern ? "text-white" : "text-[#2b3038]"}`}>
            {documentTitle}
          </p>
          <div className="mt-7 text-lg leading-snug text-[#969696]">
            {settings.showCompanyName ? <p className="font-semibold">{settings.legalName}</p> : null}
            {settings.showShortCompanyName ? <p>{settings.brandName}</p> : null}
            {settings.showLicenseNumber ? <p>{settings.chamberRegistration}</p> : null}
            <p>{settings.phone}</p>
            <p>{settings.email}</p>
            {settings.website ? <p>{settings.website}</p> : null}
            <p className="whitespace-pre-line">{settings.address}</p>
          </div>
        </div>
      </div>

      <div className="mt-12 grid grid-cols-2 gap-10">
        <div>
          <p className="text-lg font-bold tracking-wide">BILL TO:</p>
          <p className="mt-4 text-xl font-semibold">
            {invoice.customer.name || "Customer name"}
          </p>
          <p className="text-lg text-[#9a9a9a]">{invoice.customer.phone}</p>
          <p className="text-lg text-[#9a9a9a]">{invoice.customer.email}</p>
          <p className="whitespace-pre-line text-lg text-[#9a9a9a]">
            {invoice.customer.address}
          </p>
        </div>
        <div className="grid grid-cols-[1fr_1fr] content-start gap-x-6 text-right text-lg">
          <p className="font-bold">Number:</p>
          <p className="text-[#969696]">{invoice.number}</p>
          <p className="font-bold">Date:</p>
          <p className="text-[#969696]">{formatInvoiceDate(invoice.issueDate, settings)}</p>
          {settings.showDueDate ? (
            <>
              <p className="font-bold">Due date:</p>
              <p className="text-[#969696]">{invoice.dueDateLabel}</p>
            </>
          ) : null}
        </div>
      </div>

      <div className="mt-12 overflow-hidden">
        <div
          className={`grid ${
            settings.showQuantityAndUnitPrice || settings.showAmount
              ? "grid-cols-[1fr_120px_140px_150px]"
              : "grid-cols-1"
          } px-5 py-4 text-lg font-bold text-white`}
          style={{ background: isClassic ? `linear-gradient(90deg, #555, ${settings.accentColor})` : settings.accentColor }}
        >
          <p>Description</p>
          {settings.showQuantityAndUnitPrice ? <p className="text-center">Quantity</p> : null}
          {settings.showQuantityAndUnitPrice ? <p className="text-right">Unit price</p> : null}
          {settings.showAmount ? <p className="text-right">Amount</p> : null}
        </div>
        {invoice.lines.map((line, index) => (
          <div
            key={index}
            className={`grid ${
              settings.showQuantityAndUnitPrice || settings.showAmount
                ? "grid-cols-[1fr_120px_140px_150px]"
                : "grid-cols-1"
            } px-5 py-5 text-lg`}
          >
            <div>
              <p className="font-bold uppercase">
                {line.description || "Service description"}
              </p>
              {line.details ? (
                <p className="mt-3 whitespace-pre-line font-semibold text-[#969696]">
                  {line.details}
                </p>
              ) : null}
            </div>
            {settings.showQuantityAndUnitPrice ? <p className="text-center">{line.quantity}</p> : null}
            {settings.showQuantityAndUnitPrice ? <p className="text-right">{formatInvoiceMoney(line.unitPrice, invoice.currency)}</p> : null}
            {settings.showAmount ? <p className="text-right">
              {formatInvoiceMoney(line.quantity * line.unitPrice, invoice.currency)}
            </p> : null}
          </div>
        ))}
      </div>

      <div className="mt-6 border-t-2 border-[#dedede] pt-8">
        <div className="ml-auto grid w-[520px] grid-cols-[1fr_1fr] gap-y-2 text-xl">
          <p className="font-bold">SUBTOTAL:</p>
          <p className="text-right font-semibold">{formatInvoiceMoney(subtotal, invoice.currency)}</p>
          {settings.showDiscount && discount > 0 ? (
            <>
              <p className="font-bold">DISCOUNT:</p>
              <p className="text-right font-semibold">
                -{formatInvoiceMoney(discount, invoice.currency)}
              </p>
            </>
          ) : null}
          {settings.showTaxes && (invoice.taxRate ?? 0) > 0 ? (
            <>
              <p className="font-bold">{invoice.taxName || settings.taxName}:</p>
              <p className="text-right font-semibold">{formatInvoiceMoney(tax, invoice.currency)}</p>
            </>
          ) : null}
          <p className="font-bold">TOTAL:</p>
          <p className="text-right font-semibold">{formatInvoiceMoney(total, invoice.currency)}</p>
          <p className="font-bold">PAID:</p>
          <p className="text-right font-semibold">{formatInvoiceMoney(invoice.paidAmount, invoice.currency)}</p>
          <div className="col-span-2 my-2 border-t-4" style={{ borderColor: settings.accentColor }} />
          <p className="text-3xl font-bold">BALANCE DUE</p>
          <p className="text-right text-3xl font-bold">
            {formatInvoiceMoney(balance, invoice.currency)}
          </p>
        </div>
      </div>

      <div className="mt-10 grid grid-cols-2 gap-10">
        <div className="text-lg">
          <p className="font-bold">Payment instructions</p>
          <p className="whitespace-pre-line">{settings.paymentInstructions}</p>
        </div>
      </div>

      {invoice.notes ? (
        <div className="mt-10 text-[#777]">
          <p className="text-xl font-bold">Notes</p>
          <p className="whitespace-pre-line">{invoice.notes}</p>
        </div>
      ) : null}

      <div className="mt-16 text-[#989898]">
        <p className="text-2xl font-bold">Terms and conditions</p>
        <p className="whitespace-pre-line text-base">{invoice.terms}</p>
      </div>

      {settings.showCompanySignature ? (
        <p className="mt-16 whitespace-pre-line text-right text-lg text-[#777]">
          {settings.companySignature}
        </p>
      ) : null}

      {settings.showThankYou ? (
        <p className="mt-10 text-right text-xl font-bold text-[#4b4b4b]">
          THANK YOU FOR YOUR BUSINESS
        </p>
      ) : null}
    </div>
  );
}

export default function InvoicesPage() {
  const { user } = useAuth();
  const { invoices, createInvoice, deleteInvoice, markInvoiceSent } = useInvoices(user?.uid ?? "");
  const {
    settings,
    setSettings,
    saveSettings,
    isLoading: settingsLoading,
  } = useInvoiceSettings(user?.uid ?? "");
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [documentType, setDocumentType] = useState<InvoiceDocumentType>("invoice");
  const [statusFilter, setStatusFilter] = useState<"all" | "paid" | "unpaid">("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [form, setForm] = useState<InvoiceFormData>(() =>
    buildInitialForm("INV0001", DEFAULT_INVOICE_SETTINGS, "invoice"),
  );
  const settingsAppliedRef = useRef(false);

  useEffect(() => {
    if (settingsLoading || settingsAppliedRef.current) return;

    // Apply saved Invoice Fly-style defaults once when the settings finish loading.
    setForm((prev) => ({
      ...prev,
      currency: settings.defaultCurrency,
      taxName: settings.taxName,
      taxRate: settings.taxRate,
      terms: settings.terms,
    }));
    settingsAppliedRef.current = true;
  }, [settings, settingsLoading]);

  const selectedInvoice = invoices.find((invoice) => invoice.id === selectedInvoiceId);
  const previewInvoice = selectedInvoice ?? form;
  const invoiceDocuments = useMemo(
    () => invoices.filter((invoice) => (invoice.documentType ?? "invoice") === "invoice"),
    [invoices],
  );
  const estimateDocuments = useMemo(
    () => invoices.filter((invoice) => invoice.documentType === "estimate"),
    [invoices],
  );
  const invoiceTotal = useMemo(
    () => invoiceDocuments.reduce((sum, invoice) => sum + computeInvoiceTotal(invoice), 0),
    [invoiceDocuments],
  );
  const estimateTotal = useMemo(
    () => estimateDocuments.reduce((sum, invoice) => sum + computeInvoiceTotal(invoice), 0),
    [estimateDocuments],
  );
  const visibleDocuments = useMemo(() => {
    return invoices.filter((invoice) => {
      const savedType = invoice.documentType ?? "invoice";
      const query = searchTerm.trim().toLowerCase();
      const matchesType = savedType === documentType;
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "paid" && invoice.status === "paid") ||
        (statusFilter === "unpaid" && invoice.status !== "paid");
      const matchesSearch =
        !query ||
        invoice.number.toLowerCase().includes(query) ||
        invoice.customer.name.toLowerCase().includes(query) ||
        (invoice.customer.email ?? "").toLowerCase().includes(query);

      return matchesType && matchesStatus && matchesSearch;
    });
  }, [documentType, invoices, searchTerm, statusFilter]);
  const paidCount = useMemo(
    () => visibleDocuments.filter((invoice) => invoice.status === "paid").length,
    [visibleDocuments],
  );
  const subtotal = useMemo(() => computeInvoiceSubtotal(form), [form]);
  const total = useMemo(() => computeInvoiceTotal(form), [form]);
  const balance = useMemo(() => computeInvoiceBalance(form), [form]);

  function updateLine(index: number, patch: Partial<InvoiceLine>) {
    setForm((prev) => ({
      ...prev,
      lines: prev.lines.map((line, lineIndex) =>
        lineIndex === index ? { ...line, ...patch } : line,
      ),
    }));
  }

  function updateSetting<K extends keyof InvoiceSettings>(key: K, value: InvoiceSettings[K]) {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSaveSettings() {
    const parsedSettings = invoiceSettingsSchema.safeParse(settings);
    if (!parsedSettings.success) {
      toast.error("Revisa los datos de empresa, email, moneda e impuestos.");
      return;
    }

    await saveSettings(parsedSettings.data);
    toast.success("Configuración de factura guardada en test/local");
  }

  async function handleSave() {
    const parsedInvoice = invoiceFormSchema.safeParse({
      ...form,
      documentType,
      number: form.number || nextDocumentNumber(visibleDocuments.length, documentType),
    });
    if (!parsedInvoice.success) {
      toast.error("Revisa cliente, email, servicio y valores antes de guardar.");
      return;
    }

    const id = await createInvoice(parsedInvoice.data);
    setSelectedInvoiceId(id);
    setForm(buildInitialForm(nextDocumentNumber(visibleDocuments.length + 1, documentType), settings, documentType));
    toast.success(
      documentType === "estimate"
        ? "Presupuesto guardado en test/local"
        : "Factura guardada en test/local",
    );
  }

  function handleSwitchDocumentType(nextType: InvoiceDocumentType) {
    setDocumentType(nextType);
    setSelectedInvoiceId(null);
    const nextCount = nextType === "invoice" ? invoiceDocuments.length : estimateDocuments.length;
    setForm(buildInitialForm(nextDocumentNumber(nextCount, nextType), settings, nextType));
  }

  function handleConvertEstimate(estimate: Invoice) {
    const nextNumber = nextDocumentNumber(invoiceDocuments.length, "invoice");

    setDocumentType("invoice");
    setSelectedInvoiceId(null);
    setForm({
      ...estimate,
      documentType: "invoice",
      number: nextNumber,
      status: "draft",
      paidAmount: 0,
      notes: estimate.notes ?? "",
      terms: estimate.terms ?? settings.terms,
    });
    toast.success("Presupuesto copiado como nueva factura. Revísalo y guárdalo.");
  }

  function handlePrint(invoice: Invoice | InvoiceFormData = previewInvoice) {
    const printWindow = window.open("", "_blank", "width=900,height=1200");
    if (!printWindow) return;

    // The print window uses the same preview DOM to preserve the exact visual template.
    printWindow.document.write(`
      <html>
        <head>
          <title>${invoice.number}</title>
          <style>
            body { margin: 0; font-family: Arial, sans-serif; background: white; }
            @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
          </style>
        </head>
        <body>${document.getElementById("invoice-preview")?.innerHTML ?? ""}</body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  }

  async function handleSend(invoice: Invoice) {
    if (invoice.documentType === "estimate") {
      toast.error("Primero convierte/replica el presupuesto como factura para enviarlo.");
      return;
    }

    if (!invoice.customer.email) {
      toast.error("Esta factura no tiene email de cliente.");
      return;
    }

    const idToken = await getIdToken();
    const response = await fetch("/api/invoices/send", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      },
      body: JSON.stringify({ invoice, settings }),
    });
    const result = await response.json();

    if (!response.ok) {
      toast.error(result.message ?? "No se pudo enviar la factura");
      return;
    }

    await markInvoiceSent(invoice.id);
    toast.success("Factura enviada");
  }

  const flyNavigationItems = [
    {
      label: "Inicio",
      detail: "Resumen",
      active: false,
      onClick: () => window.scrollTo({ top: 0, behavior: "smooth" }),
    },
    {
      label: "Facturas",
      detail: `${invoiceDocuments.length} docs`,
      active: documentType === "invoice",
      onClick: () => handleSwitchDocumentType("invoice"),
    },
    {
      label: "Presupuestos",
      detail: `${estimateDocuments.length} docs`,
      active: documentType === "estimate",
      onClick: () => handleSwitchDocumentType("estimate"),
    },
    {
      label: "Crear",
      detail: documentType === "estimate" ? "Nuevo presupuesto" : "Nueva factura",
      active: false,
      onClick: () => {
        setSelectedInvoiceId(null);
        setForm(buildInitialForm(nextDocumentNumber(visibleDocuments.length, documentType), settings, documentType));
      },
    },
    {
      label: "Plantillas",
      detail: "Personalizar",
      active: false,
      onClick: () => document.getElementById("invoice-customize-panel")?.scrollIntoView({ behavior: "smooth" }),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Facturas</h1>
          <p className="text-sm text-muted-foreground">
            Crea facturas y presupuestos tipo Invoice Fly, personaliza la plantilla, imprime y envía por correo.
          </p>
        </div>
        <Button
          onClick={() => {
            setSelectedInvoiceId(null);
            setForm(buildInitialForm(nextDocumentNumber(visibleDocuments.length, documentType), settings, documentType));
          }}
        >
          <Plus className="mr-2 h-4 w-4" />
          {documentType === "estimate" ? "Nuevo presupuesto" : "Nueva factura"}
        </Button>
      </div>

      <div className="rounded-[28px] border bg-[#f4f2ef] p-2 shadow-sm">
        <div className="flex gap-2 overflow-x-auto">
          {flyNavigationItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={item.onClick}
              className={`min-w-[160px] rounded-[22px] px-4 py-3 text-left transition ${
                item.active
                  ? "bg-white text-[#1f2328] shadow-sm"
                  : "text-muted-foreground hover:bg-white/70 hover:text-foreground"
              }`}
            >
              <span className="block text-sm font-semibold">{item.label}</span>
              <span className="block text-xs">{item.detail}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <button
          className={`rounded-xl border p-4 text-left transition-colors ${
            documentType === "invoice" ? "border-primary bg-primary/10" : "bg-card"
          }`}
          onClick={() => handleSwitchDocumentType("invoice")}
        >
          <p className="text-sm text-muted-foreground">Facturas</p>
          <p className="text-2xl font-semibold">{formatInvoiceMoney(invoiceTotal, settings.defaultCurrency)}</p>
        </button>
        <button
          className={`rounded-xl border p-4 text-left transition-colors ${
            documentType === "estimate" ? "border-primary bg-primary/10" : "bg-card"
          }`}
          onClick={() => handleSwitchDocumentType("estimate")}
        >
          <p className="text-sm text-muted-foreground">Presupuestos</p>
          <p className="text-2xl font-semibold">
            {estimateDocuments.length} · {formatInvoiceMoney(estimateTotal, settings.defaultCurrency)}
          </p>
        </button>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-sm text-muted-foreground">Estado</p>
          <p className="text-2xl font-semibold">
            {paidCount} pagadas · {Math.max(0, visibleDocuments.length - paidCount)} pendientes
          </p>
        </div>
      </div>

      <Tabs defaultValue="invoice" className="space-y-4">
        <TabsList>
          <TabsTrigger value="invoice">
            <FileText className="mr-2 h-4 w-4" />
            Crear factura
          </TabsTrigger>
          <TabsTrigger value="settings">
            <Settings className="mr-2 h-4 w-4" />
            Personalizar
          </TabsTrigger>
        </TabsList>

        <TabsContent value="invoice">
          <div className="grid gap-6 xl:grid-cols-[430px_1fr]">
            <div className="space-y-4">
              <Card>
                <CardContent className="space-y-3 pt-6">
                  <Input
                    placeholder={
                      documentType === "estimate"
                        ? "Buscar presupuestos..."
                        : "Buscar facturas..."
                    }
                    value={searchTerm}
                    onChange={(event) => setSearchTerm(event.target.value)}
                  />
                  <Select
                    value={statusFilter}
                    onValueChange={(value) => setStatusFilter(value as typeof statusFilter)}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas</SelectItem>
                      <SelectItem value="paid">Pagada</SelectItem>
                      <SelectItem value="unpaid">No pagada</SelectItem>
                    </SelectContent>
                  </Select>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="space-y-4 pt-6">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>{documentType === "estimate" ? "Número presupuesto" : "Número factura"}</Label>
                      <Input
                        value={form.number}
                        onChange={(event) =>
                          setForm((prev) => ({ ...prev, number: event.target.value }))
                        }
                      />
                    </div>
                    <div>
                      <Label>Moneda</Label>
                      <Select
                        value={form.currency}
                        onValueChange={(value) =>
                          setForm((prev) => ({ ...prev, currency: value as InvoiceCurrency }))
                        }
                      >
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="AWG">Florín (AWG)</SelectItem>
                          <SelectItem value="USD">Dólar (USD)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Fecha</Label>
                      <Input
                        type="date"
                        value={form.issueDate}
                        onChange={(event) =>
                          setForm((prev) => ({ ...prev, issueDate: event.target.value }))
                        }
                      />
                    </div>
                    <div>
                      <Label>Vence</Label>
                      <Input
                        value={form.dueDateLabel}
                        onChange={(event) =>
                          setForm((prev) => ({ ...prev, dueDateLabel: event.target.value }))
                        }
                      />
                    </div>
                  </div>

                  <div className="rounded-lg border p-3">
                    <p className="mb-3 text-sm font-medium">Cliente</p>
                    <Label>Nombre</Label>
                    <Input
                      value={form.customer.name}
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          customer: { ...prev.customer, name: event.target.value },
                        }))
                      }
                    />
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <div>
                        <Label>Teléfono</Label>
                        <Input
                          value={form.customer.phone}
                          onChange={(event) =>
                            setForm((prev) => ({
                              ...prev,
                              customer: { ...prev.customer, phone: event.target.value },
                            }))
                          }
                        />
                      </div>
                      <div>
                        <Label>Email</Label>
                        <Input
                          value={form.customer.email}
                          onChange={(event) =>
                            setForm((prev) => ({
                              ...prev,
                              customer: { ...prev.customer, email: event.target.value },
                            }))
                          }
                        />
                      </div>
                    </div>
                    <Label className="mt-3 block">Dirección</Label>
                    <Textarea
                      value={form.customer.address}
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          customer: { ...prev.customer, address: event.target.value },
                        }))
                      }
                    />
                  </div>

                  {form.lines.map((line, index) => (
                    <div key={index} className="rounded-lg border p-3">
                      <Label>Servicio / concepto</Label>
                      <Input
                        value={line.description}
                        onChange={(event) => updateLine(index, { description: event.target.value })}
                      />
                      <Label className="mt-3 block">Detalle</Label>
                      <Textarea
                        value={line.details}
                        onChange={(event) => updateLine(index, { details: event.target.value })}
                      />
                      <div className="mt-3 grid grid-cols-2 gap-3">
                        <div>
                          <Label>Cantidad</Label>
                          <Input
                            type="number"
                            value={line.quantity}
                            onChange={(event) =>
                              updateLine(index, { quantity: Number(event.target.value) })
                            }
                          />
                        </div>
                        <div>
                          <Label>Precio unitario</Label>
                          <Input
                            type="number"
                            value={line.unitPrice}
                            onChange={(event) =>
                              updateLine(index, { unitPrice: Number(event.target.value) })
                            }
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                  <Button
                    variant="outline"
                    onClick={() =>
                      setForm((prev) => ({ ...prev, lines: [...prev.lines, EMPTY_LINE] }))
                    }
                  >
                    Agregar producto / servicio
                  </Button>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Descuento</Label>
                      <Input
                        type="number"
                        value={form.discountAmount ?? 0}
                        onChange={(event) =>
                          setForm((prev) => ({
                            ...prev,
                            discountAmount: Number(event.target.value),
                          }))
                        }
                      />
                    </div>
                    <div>
                      <Label>Pagado</Label>
                      <Input
                        type="number"
                        value={form.paidAmount}
                        onChange={(event) =>
                          setForm((prev) => ({ ...prev, paidAmount: Number(event.target.value) }))
                        }
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Nombre impuesto</Label>
                      <Input
                        value={form.taxName ?? settings.taxName}
                        onChange={(event) =>
                          setForm((prev) => ({ ...prev, taxName: event.target.value }))
                        }
                      />
                    </div>
                    <div>
                      <Label>% Impuesto</Label>
                      <Input
                        type="number"
                        value={form.taxRate ?? 0}
                        onChange={(event) =>
                          setForm((prev) => ({ ...prev, taxRate: Number(event.target.value) }))
                        }
                      />
                    </div>
                  </div>

                  <div>
                    <Label>Notas</Label>
                    <Textarea
                      value={form.notes}
                      placeholder="Los comentarios aparecerán en la parte inferior de la factura"
                      onChange={(event) =>
                        setForm((prev) => ({ ...prev, notes: event.target.value }))
                      }
                    />
                  </div>
                  <div>
                    <Label>Términos</Label>
                    <Textarea
                      value={form.terms}
                      onChange={(event) =>
                        setForm((prev) => ({ ...prev, terms: event.target.value }))
                      }
                    />
                  </div>

                  <div className="rounded-lg bg-muted p-3 text-sm">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span>{formatInvoiceMoney(subtotal, form.currency)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Total</span>
                      <span>{formatInvoiceMoney(total, form.currency)}</span>
                    </div>
                    <div className="flex justify-between font-semibold">
                      <span>Balance</span>
                      <span>{formatInvoiceMoney(balance, form.currency)}</span>
                    </div>
                  </div>

                  <Button className="w-full" onClick={handleSave}>Guardar factura</Button>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="space-y-2 pt-6">
                  {visibleDocuments.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {documentType === "estimate"
                        ? "Todavía no hay presupuestos guardados."
                        : "Todavía no hay facturas guardadas."}
                    </p>
                  ) : (
                    visibleDocuments.map((invoice) => (
                      <div key={invoice.id} className="flex items-center justify-between rounded-lg border p-3">
                        <button className="text-left" onClick={() => setSelectedInvoiceId(invoice.id)}>
                          <p className="font-medium">{invoice.customer.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {invoice.number} · {formatInvoiceMoney(computeInvoiceBalance(invoice), invoice.currency)}
                          </p>
                        </button>
                        <div className="flex gap-1">
                          {invoice.documentType === "estimate" ? (
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => handleConvertEstimate(invoice)}
                            >
                              <Copy className="h-4 w-4" />
                            </Button>
                          ) : null}
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => {
                              flushSync(() => setSelectedInvoiceId(invoice.id));
                              handlePrint(invoice);
                            }}
                          >
                            <Printer className="h-4 w-4" />
                          </Button>
                          <Button size="icon" variant="ghost" onClick={() => handleSend(invoice)}>
                            <Mail className="h-4 w-4" />
                          </Button>
                          <Button size="icon" variant="ghost" onClick={() => deleteInvoice(invoice.id)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>

            <div id="invoice-preview" className="overflow-auto rounded-xl border bg-muted p-4">
              <InvoicePreview invoice={previewInvoice} settings={settings} />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="settings" id="invoice-customize-panel">
          <div className="grid gap-6 xl:grid-cols-[520px_1fr]">
            <Card>
              <CardContent className="space-y-4 pt-6">
                <div>
                  <h2 className="text-lg font-semibold">Personalización de factura</h2>
                  <p className="text-sm text-muted-foreground">
                    Estos datos alimentan la vista previa, impresión y email automático.
                  </p>
                </div>

                <div className="rounded-lg border p-3">
                  <p className="mb-3 text-sm font-medium">Plantilla</p>
                  <div className="grid grid-cols-3 gap-2">
                    {(["classic", "modern", "minimal"] as const).map((style) => (
                      <Button
                        key={style}
                        type="button"
                        variant={settings.templateStyle === style ? "default" : "outline"}
                        onClick={() => updateSetting("templateStyle", style)}
                      >
                        {style === "classic" ? "Clásica" : style === "modern" ? "Moderna" : "Minimal"}
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Marca visible</Label>
                    <Input
                      value={settings.brandName}
                      onChange={(event) => updateSetting("brandName", event.target.value)}
                    />
                  </div>
                  <div>
                    <Label>Razón social</Label>
                    <Input
                      value={settings.legalName}
                      onChange={(event) => updateSetting("legalName", event.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>NIF / Tax ID</Label>
                    <Input
                      value={settings.taxId}
                      onChange={(event) => updateSetting("taxId", event.target.value)}
                    />
                  </div>
                  <div>
                    <Label>Nombre comercial abreviado</Label>
                    <Input
                      value={settings.shortCompanyName}
                      onChange={(event) => updateSetting("shortCompanyName", event.target.value)}
                    />
                  </div>
                </div>

                <div>
                  <Label>Registro Cámara de Comercio</Label>
                  <Input
                    value={settings.chamberRegistration}
                    onChange={(event) => updateSetting("chamberRegistration", event.target.value)}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Teléfono</Label>
                    <Input
                      value={settings.phone}
                      onChange={(event) => updateSetting("phone", event.target.value)}
                    />
                  </div>
                  <div>
                    <Label>Email del negocio</Label>
                    <Input
                      value={settings.email}
                      onChange={(event) => updateSetting("email", event.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Número de licencia</Label>
                    <Input
                      value={settings.licenseNumber}
                      onChange={(event) => updateSetting("licenseNumber", event.target.value)}
                    />
                  </div>
                  <div>
                    <Label>Industria</Label>
                    <Input
                      value={settings.industry}
                      onChange={(event) => updateSetting("industry", event.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Website</Label>
                    <Input
                      value={settings.website}
                      onChange={(event) => updateSetting("website", event.target.value)}
                    />
                  </div>
                  <div>
                    <Label>Logo</Label>
                    <Input
                      value={settings.logoSrc}
                      onChange={(event) => updateSetting("logoSrc", event.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <Label>Tamaño logo</Label>
                    <Select
                      value={settings.logoSize}
                      onValueChange={(value) =>
                        updateSetting("logoSize", value as InvoiceSettings["logoSize"])
                      }
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="small">Pequeño</SelectItem>
                        <SelectItem value="medium">Mediano</SelectItem>
                        <SelectItem value="large">Grande</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Fondo logo</Label>
                    <Select
                      value={settings.removeLogoBackground ? "remove" : "keep"}
                      onValueChange={(value) =>
                        updateSetting("removeLogoBackground", value === "remove")
                      }
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="keep">Normal</SelectItem>
                        <SelectItem value="remove">Eliminar fondo</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Color</Label>
                    <Input
                      value={settings.accentColor}
                      onChange={(event) => updateSetting("accentColor", event.target.value)}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {accentPresets.map((color) => (
                    <button
                      key={color}
                      type="button"
                      className="h-8 w-8 rounded-full border"
                      style={{ background: color }}
                      onClick={() => updateSetting("accentColor", color)}
                      aria-label={`Color ${color}`}
                    />
                  ))}
                </div>

                <div>
                  <Label>Dirección</Label>
                  <Textarea
                    value={settings.address}
                    onChange={(event) => updateSetting("address", event.target.value)}
                  />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <Label>Moneda default</Label>
                    <Select
                      value={settings.defaultCurrency}
                      onValueChange={(value) =>
                        updateSetting("defaultCurrency", value as InvoiceCurrency)
                      }
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="AWG">AWG</SelectItem>
                        <SelectItem value="USD">USD</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Impuesto</Label>
                    <Input
                      value={settings.taxName}
                      onChange={(event) => updateSetting("taxName", event.target.value)}
                    />
                  </div>
                  <div>
                    <Label>%</Label>
                    <Input
                      type="number"
                      value={settings.taxRate}
                      onChange={(event) => updateSetting("taxRate", Number(event.target.value))}
                    />
                  </div>
                </div>

                <div className="rounded-lg border p-3">
                  <p className="mb-3 text-sm font-medium">Opciones de cabecera</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {[
                      ["showCompanyName", "Mostrar razón social"],
                      ["showShortCompanyName", "Mostrar marca visible"],
                      ["showLicenseNumber", "Mostrar número de licencia"],
                      ["showDueDate", "Mostrar fecha de vencimiento"],
                    ].map(([key, label]) => (
                      <label key={key} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={Boolean(settings[key as keyof InvoiceSettings])}
                          onChange={(event) =>
                            updateSetting(
                              key as keyof InvoiceSettings,
                              event.target.checked as never,
                            )
                          }
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                  <div className="mt-3">
                    <Label>Formato de fecha</Label>
                    <Select
                      value={settings.dateFormat}
                      onValueChange={(value) =>
                        updateSetting("dateFormat", value as InvoiceSettings["dateFormat"])
                      }
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="short">2026-07-17</SelectItem>
                        <SelectItem value="long">Jul 17, 2026</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="rounded-lg border p-3">
                  <p className="mb-3 text-sm font-medium">Contenido de la tabla y resumen</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {[
                      ["showQuantityAndUnitPrice", "Mostrar cantidad y precio unitario"],
                      ["showDiscount", "Mostrar descuento"],
                      ["showTaxes", "Mostrar impuestos"],
                      ["showAmount", "Mostrar importe"],
                      ["showCompanySignature", "Mostrar firma de empresa"],
                      ["showThankYou", "Mostrar agradecimiento"],
                    ].map(([key, label]) => (
                      <label key={key} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={Boolean(settings[key as keyof InvoiceSettings])}
                          onChange={(event) =>
                            updateSetting(
                              key as keyof InvoiceSettings,
                              event.target.checked as never,
                            )
                          }
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Tamaño de fuente</Label>
                    <Select
                      value={settings.fontSize}
                      onValueChange={(value) =>
                        updateSetting("fontSize", value as InvoiceSettings["fontSize"])
                      }
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="small">S</SelectItem>
                        <SelectItem value="medium">M</SelectItem>
                        <SelectItem value="large">L</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Interlineado</Label>
                    <Select
                      value={settings.lineSpacing}
                      onValueChange={(value) =>
                        updateSetting("lineSpacing", value as InvoiceSettings["lineSpacing"])
                      }
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="compact">Compacto</SelectItem>
                        <SelectItem value="normal">Normal</SelectItem>
                        <SelectItem value="relaxed">Amplio</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div>
                  <Label>Instrucciones de pago</Label>
                  <Textarea
                    value={settings.paymentInstructions}
                    onChange={(event) => updateSetting("paymentInstructions", event.target.value)}
                  />
                </div>

                <div>
                  <Label>Asunto del email</Label>
                  <Input
                    value={settings.emailSubject}
                    onChange={(event) => updateSetting("emailSubject", event.target.value)}
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    Puedes usar {"{number}"} y {"{customer}"}.
                  </p>
                </div>

                <div>
                  <Label>Mensaje del email</Label>
                  <Textarea
                    value={settings.emailMessage}
                    onChange={(event) => updateSetting("emailMessage", event.target.value)}
                  />
                </div>

                <div>
                  <Label>Términos por defecto</Label>
                  <p className="mb-2 text-xs text-muted-foreground">
                    Puedes incluir políticas de devolución, garantía, privacidad, descargos o normas de la transacción.
                  </p>
                  <Textarea
                    value={settings.terms}
                    onChange={(event) => updateSetting("terms", event.target.value)}
                  />
                </div>

                <div>
                  <Label>Nombre de la firma</Label>
                  <Input
                    value={settings.signatureName}
                    onChange={(event) => updateSetting("signatureName", event.target.value)}
                  />
                </div>

                <div>
                  <Label>Firma de empresa / texto visible</Label>
                  <Textarea
                    value={settings.companySignature}
                    onChange={(event) => updateSetting("companySignature", event.target.value)}
                  />
                </div>

                <div>
                  <Label>Imagen de firma</Label>
                  <Input
                    value={settings.signatureImageSrc}
                    placeholder="/firma.png o URL"
                    onChange={(event) => updateSetting("signatureImageSrc", event.target.value)}
                  />
                </div>

                <div className="rounded-lg border p-3">
                  <p className="mb-3 text-sm font-medium">Etiquetas personalizadas</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {(Object.keys(settings.customLabels) as Array<keyof InvoiceSettings["customLabels"]>).map((key) => (
                      <div key={key}>
                        <Label>{key}</Label>
                        <Input
                          value={settings.customLabels[key]}
                          onChange={(event) =>
                            updateSetting("customLabels", {
                              ...settings.customLabels,
                              [key]: event.target.value,
                            })
                          }
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <Button className="w-full" onClick={handleSaveSettings}>
                  Guardar personalización
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-4 pt-6">
                <h2 className="text-lg font-semibold">Vista tipo Invoice Fly</h2>
                <div className="rounded-xl border bg-muted p-4">
                  <InvoicePreview
                    invoice={{
                      ...form,
                      customer: {
                        ...form.customer,
                        name: form.customer.name || "Cliente de ejemplo",
                      },
                    }}
                    settings={settings}
                  />
                </div>
                <div className="rounded-lg border p-3 text-sm text-muted-foreground">
                  <p className="font-medium text-foreground">Preview email</p>
                  <p className="mt-2 font-medium">
                    {applyTemplateTokens(settings.emailSubject, form)}
                  </p>
                  <p className="mt-2 whitespace-pre-line">
                    {applyTemplateTokens(settings.emailMessage, form)}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
