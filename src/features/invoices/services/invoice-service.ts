import {
  Timestamp,
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  type DocumentData,
  type Firestore,
} from "firebase/firestore";

import type { Invoice, InvoiceFormData, InvoiceSettings } from "../types";

const COLLECTION = "invoices";
const SETTINGS_COLLECTION = "invoiceSettings";
const SETTINGS_DOCUMENT_ID = "default";

function mapDoc<T extends { id: string }>(id: string, data: DocumentData): T {
  return { id, ...data } as T;
}

export function computeInvoiceSubtotal(invoice: Pick<InvoiceFormData, "lines">): number {
  return invoice.lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
}

export function computeInvoiceDiscount(invoice: Pick<InvoiceFormData, "discountAmount">): number {
  return invoice.discountAmount ?? 0;
}

export function computeInvoiceTax(
  invoice: Pick<InvoiceFormData, "lines" | "discountAmount" | "taxRate">,
): number {
  const taxableBase = Math.max(0, computeInvoiceSubtotal(invoice) - computeInvoiceDiscount(invoice));
  return taxableBase * ((invoice.taxRate ?? 0) / 100);
}

export function computeInvoiceTotal(
  invoice: Pick<InvoiceFormData, "lines" | "discountAmount" | "taxRate">,
): number {
  return Math.max(
    0,
    computeInvoiceSubtotal(invoice) - computeInvoiceDiscount(invoice) + computeInvoiceTax(invoice),
  );
}

export function computeInvoiceBalance(
  invoice: Pick<InvoiceFormData, "lines" | "discountAmount" | "taxRate" | "paidAmount">,
): number {
  return Math.max(0, computeInvoiceTotal(invoice) - invoice.paidAmount);
}

export const DEFAULT_INVOICE_SETTINGS: InvoiceSettings = {
  brandName: "The Fancy Faces Beauty",
  legalName: "RY FF FANCY FACES BEAUTY STUDIO",
  taxId: "",
  chamberRegistration: "Chamber of Commerce Aruba registration H59908.0",
  phone: "+297-733-1001",
  email: "ruchellary@gmail.com",
  website: "",
  address: "Sero Blanco 39 D Unit Number 6, Sero Blanco/Cumana, Oranjestad Oost",
  shortCompanyName: "RY FF Fancy Faces Beauty Studio",
  licenseNumber: "H59908.0",
  industry: "Beauty salon",
  logoSrc: "/logo.png",
  templateStyle: "minimal",
  accentColor: "#5b5f9f",
  logoSize: "medium",
  removeLogoBackground: false,
  defaultCurrency: "AWG",
  taxName: "TAX",
  taxRate: 0,
  showCompanyName: true,
  showShortCompanyName: false,
  showLicenseNumber: true,
  showDueDate: true,
  dateFormat: "short",
  showQuantityAndUnitPrice: true,
  showDiscount: true,
  showTaxes: true,
  showAmount: true,
  showCompanySignature: true,
  showThankYou: true,
  fontSize: "medium",
  lineSpacing: "normal",
  paymentInstructions:
    "RY FF FANCY FACES BEAUTY STUDIO\nRBC Royal Bank\nAccount Number\n7700000100429058",
  emailSubject: "Invoice {number} - The Fancy Faces",
  emailMessage:
    "Hello {customer},\n\nAttached is your invoice from The Fancy Faces Beauty.\n\nThank you for your business.",
  terms:
    "A 50% non-refundable deposit is required to reserve the date.\nThe reservation is confirmed only after the deposit has been received.\nThe remaining balance is due prior to the scheduled service date.",
  companySignature: "The Fancy Faces Beauty",
  signatureName: "The Fancy Faces Beauty",
  signatureImageSrc: "",
  customLabels: {
    invoice: "INVOICE",
    estimate: "PRESUPUESTO",
    billTo: "PARA:",
    number: "NÚMERO:",
    orderNumber: "Número de pedido",
    date: "FECHA:",
    dueDate: "Fecha de vencimiento",
    description: "Descripción",
    quantity: "Cantidad",
    unitPrice: "Precio por unidad",
    tax: "TAX",
    amount: "Importe",
    total: "TOTAL",
    paymentMethods: "Métodos de pago",
    notes: "Comentarios",
    terms: "Términos y condiciones",
    thankYou: "Gracias por su confianza",
  },
};

export function listenInvoices(
  db: Firestore,
  onData: (invoices: Invoice[]) => void,
  onError: (err: Error) => void,
): () => void {
  const invoicesRef = collection(db, COLLECTION);
  const q = query(invoicesRef, orderBy("createdAt", "desc"));

  return onSnapshot(
    q,
    (snapshot) => {
      const all = snapshot.docs.map((doc) => mapDoc<Invoice>(doc.id, doc.data()));
      onData(all.filter((invoice) => invoice.deletedAt == null));
    },
    onError,
  );
}

export async function createInvoice(
  db: Firestore,
  data: InvoiceFormData,
  userId: string,
): Promise<string> {
  const now = Timestamp.now();
  const ref = await addDoc(collection(db, COLLECTION), {
    ...data,
    createdBy: userId,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  });

  return ref.id;
}

export async function updateInvoice(
  db: Firestore,
  id: string,
  data: Partial<InvoiceFormData>,
): Promise<void> {
  await updateDoc(doc(db, COLLECTION, id), {
    ...data,
    updatedAt: Timestamp.now(),
  });
}

export async function markInvoiceSent(db: Firestore, id: string): Promise<void> {
  await updateDoc(doc(db, COLLECTION, id), {
    status: "sent",
    emailSentAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  });
}

export async function softDeleteInvoice(db: Firestore, id: string): Promise<void> {
  await updateDoc(doc(db, COLLECTION, id), {
    deletedAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  });
}

export async function getInvoiceSettings(db: Firestore): Promise<InvoiceSettings> {
  const snapshot = await getDoc(doc(db, SETTINGS_COLLECTION, SETTINGS_DOCUMENT_ID));

  if (!snapshot.exists()) {
    return DEFAULT_INVOICE_SETTINGS;
  }

  const savedSettings = snapshot.data() as Partial<InvoiceSettings>;
  const savedLabels =
    savedSettings.customLabels &&
    typeof savedSettings.customLabels === "object" &&
    !Array.isArray(savedSettings.customLabels)
      ? savedSettings.customLabels
      : {};

  return {
    ...DEFAULT_INVOICE_SETTINGS,
    ...savedSettings,
    customLabels: {
      ...DEFAULT_INVOICE_SETTINGS.customLabels,
      ...savedLabels,
    },
  } as InvoiceSettings;
}

export async function saveInvoiceSettings(
  db: Firestore,
  settings: InvoiceSettings,
  userId: string,
): Promise<void> {
  const now = Timestamp.now();

  await setDoc(
    doc(db, SETTINGS_COLLECTION, SETTINGS_DOCUMENT_ID),
    {
      ...settings,
      updatedBy: userId,
      updatedAt: now,
    },
    { merge: true },
  );
}
