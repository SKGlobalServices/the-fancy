import { z } from "zod";

export type InvoiceStatus = "draft" | "sent" | "paid" | "overdue" | "void";
export type InvoiceCurrency = "AWG" | "USD";
export type InvoiceDocumentType = "invoice" | "estimate";

export interface InvoiceLine {
  description: string;
  details?: string;
  quantity: number;
  unitPrice: number;
}

export interface InvoiceCustomer {
  name: string;
  phone?: string;
  email?: string;
  address?: string;
}

export interface Invoice {
  id: string;
  documentType: InvoiceDocumentType;
  number: string;
  status: InvoiceStatus;
  currency: InvoiceCurrency;
  customer: InvoiceCustomer;
  issueDate: string;
  dueDateLabel: string;
  lines: InvoiceLine[];
  discountAmount?: number;
  taxName?: string;
  taxRate?: number;
  paidAmount: number;
  notes?: string;
  terms?: string;
  emailSentAt?: unknown;
  createdBy: string;
  createdAt: unknown;
  updatedAt: unknown;
  deletedAt: unknown;
}

export type InvoiceFormData = Omit<
  Invoice,
  "id" | "createdBy" | "createdAt" | "updatedAt" | "deletedAt" | "emailSentAt"
>;

export interface InvoiceSettings {
  brandName: string;
  legalName: string;
  taxId?: string;
  chamberRegistration: string;
  phone: string;
  email: string;
  website?: string;
  address: string;
  shortCompanyName?: string;
  licenseNumber?: string;
  industry?: string;
  logoSrc: string;
  templateStyle: "classic" | "modern" | "minimal";
  accentColor: string;
  logoSize: "small" | "medium" | "large";
  removeLogoBackground: boolean;
  defaultCurrency: InvoiceCurrency;
  taxName: string;
  taxRate: number;
  showCompanyName: boolean;
  showShortCompanyName: boolean;
  showLicenseNumber: boolean;
  showDueDate: boolean;
  dateFormat: "short" | "long";
  showQuantityAndUnitPrice: boolean;
  showDiscount: boolean;
  showTaxes: boolean;
  showAmount: boolean;
  showCompanySignature: boolean;
  showThankYou: boolean;
  fontSize: "small" | "medium" | "large";
  lineSpacing: "compact" | "normal" | "relaxed";
  paymentInstructions: string;
  emailSubject: string;
  emailMessage: string;
  terms: string;
  companySignature: string;
  signatureName: string;
  signatureImageSrc?: string;
  customLabels: {
    invoice: string;
    estimate: string;
    billTo: string;
    number: string;
    orderNumber: string;
    date: string;
    dueDate: string;
    description: string;
    quantity: string;
    unitPrice: string;
    tax: string;
    amount: string;
    total: string;
    paymentMethods: string;
    notes: string;
    terms: string;
    thankYou: string;
  };
}

export const invoiceLineSchema = z.object({
  description: z.string().min(1, "Description is required"),
  details: z.string().optional(),
  quantity: z.number().positive(),
  unitPrice: z.number().nonnegative(),
});

export const invoiceFormSchema = z.object({
  documentType: z.enum(["invoice", "estimate"]),
  number: z.string().min(1),
  status: z.enum(["draft", "sent", "paid", "overdue", "void"]),
  currency: z.enum(["AWG", "USD"]),
  customer: z.object({
    name: z.string().min(1),
    phone: z.string().optional(),
    email: z.string().email().optional().or(z.literal("")),
    address: z.string().optional(),
  }),
  issueDate: z.string().min(1),
  dueDateLabel: z.string().min(1),
  lines: z.array(invoiceLineSchema).min(1),
  discountAmount: z.number().nonnegative().optional(),
  taxName: z.string().optional(),
  taxRate: z.number().min(0).max(100).optional(),
  paidAmount: z.number().nonnegative(),
  notes: z.string().optional(),
  terms: z.string().optional(),
});

export const invoiceSettingsSchema = z.object({
  brandName: z.string().min(1),
  legalName: z.string().min(1),
  taxId: z.string().optional(),
  chamberRegistration: z.string().min(1),
  phone: z.string().min(1),
  email: z.string().email().or(z.literal("")),
  website: z.string().optional(),
  address: z.string().min(1),
  shortCompanyName: z.string().optional(),
  licenseNumber: z.string().optional(),
  industry: z.string().optional(),
  logoSrc: z.string().min(1),
  templateStyle: z.enum(["classic", "modern", "minimal"]),
  accentColor: z.string().min(1),
  logoSize: z.enum(["small", "medium", "large"]),
  removeLogoBackground: z.boolean(),
  defaultCurrency: z.enum(["AWG", "USD"]),
  taxName: z.string().min(1),
  taxRate: z.number().min(0).max(100),
  showCompanyName: z.boolean(),
  showShortCompanyName: z.boolean(),
  showLicenseNumber: z.boolean(),
  showDueDate: z.boolean(),
  dateFormat: z.enum(["short", "long"]),
  showQuantityAndUnitPrice: z.boolean(),
  showDiscount: z.boolean(),
  showTaxes: z.boolean(),
  showAmount: z.boolean(),
  showCompanySignature: z.boolean(),
  showThankYou: z.boolean(),
  fontSize: z.enum(["small", "medium", "large"]),
  lineSpacing: z.enum(["compact", "normal", "relaxed"]),
  paymentInstructions: z.string().min(1),
  emailSubject: z.string().min(1),
  emailMessage: z.string().min(1),
  terms: z.string().min(1),
  companySignature: z.string(),
  signatureName: z.string(),
  signatureImageSrc: z.string().optional(),
  customLabels: z.object({
    invoice: z.string().min(1),
    estimate: z.string().min(1),
    billTo: z.string().min(1),
    number: z.string().min(1),
    orderNumber: z.string().min(1),
    date: z.string().min(1),
    dueDate: z.string().min(1),
    description: z.string().min(1),
    quantity: z.string().min(1),
    unitPrice: z.string().min(1),
    tax: z.string().min(1),
    amount: z.string().min(1),
    total: z.string().min(1),
    paymentMethods: z.string().min(1),
    notes: z.string().min(1),
    terms: z.string().min(1),
    thankYou: z.string().min(1),
  }),
});
