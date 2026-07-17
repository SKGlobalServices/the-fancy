import {
  collection,
  doc,
  addDoc,
  updateDoc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  Timestamp,
  type Firestore,
  type DocumentData,
} from "firebase/firestore";
import type { Sale, SaleFormData, ProductLine, SaleServiceLine } from "../types";

const COLLECTION = "sales";

function mapDoc<T extends { id: string }>(id: string, data: DocumentData): T {
  return { id, ...data } as T;
}

// ── Derived field helpers ─────────────────────────────────────

function computeProductDiscount(productLines?: ProductLine[]): number {
  if (!productLines || productLines.length === 0) return 0;
  return productLines.reduce((sum, line) => sum + line.totalDiscount, 0);
}

function computeDerivedFields(
  amount: number,
  productLines?: ProductLine[],
): {
  productDiscount: number;
  commissionBase: number;
  employeeShare: number;
  businessShare: number;
} {
  const productDiscount = computeProductDiscount(productLines);
  const commissionBase = Math.max(0, amount - productDiscount);
  const employeeShare = commissionBase * 0.5;
  const businessShare = commissionBase * 0.5;
  return { productDiscount, commissionBase, employeeShare, businessShare };
}

function computeServicesAmount(serviceLines?: SaleServiceLine[], fallbackAmount = 0): number {
  if (!serviceLines || serviceLines.length === 0) return fallbackAmount;
  return serviceLines.reduce((sum, line) => sum + line.amount, 0);
}

function getPrimaryService(
  serviceLines: SaleServiceLine[] | undefined,
  catalogs: {
    areaName: string;
    typeName: string;
    typePrice: number;
    typeIsMakeup: boolean;
  },
) {
  return serviceLines?.[0] ?? {
    serviceAreaId: "",
    serviceAreaName: catalogs.areaName,
    serviceTypeId: "",
    serviceTypeName: catalogs.typeName,
    amount: catalogs.typePrice,
    isMakeup: catalogs.typeIsMakeup,
  };
}

// ── Read (real-time) ─────────────────────────────────────────

export function listenSales(
  db: Firestore,
  onData: (sales: Sale[]) => void,
  onError: (err: Error) => void,
  showDeleted?: boolean,
): () => void {
  const salesRef = collection(db, COLLECTION);
  const q = query(salesRef, orderBy("date", "desc"));

  return onSnapshot(
    q,
    (snapshot) => {
      const all = snapshot.docs.map((doc) =>
        mapDoc<Sale>(doc.id, doc.data() as DocumentData),
      );
      const sales = showDeleted
        ? all.filter((s) => s.deletedAt != null)
        : all.filter((s) => s.deletedAt == null);
      onData(sales);
    },
    onError,
  );
}

// ── Create (with denormalization + derived fields) ───────────

export async function createSale(
  db: Firestore,
  data: SaleFormData,
  userId: string,
  catalogs: {
    clientName: string;
    employeeName: string;
    areaName: string;
    typeName: string;
    typePrice: number;
    typeIsMakeup: boolean;
    paymentMethodName: string;
  },
): Promise<string> {
  const now = Timestamp.now();
  const salesRef = collection(db, COLLECTION);
  const amount = computeServicesAmount(data.serviceLines, catalogs.typePrice);
  const primaryService = getPrimaryService(data.serviceLines, catalogs);

  const derived = computeDerivedFields(amount, data.productLines);

  const docRef = await addDoc(salesRef, {
    date: data.date,
    clientId: data.clientId,
    clientName: catalogs.clientName,
    employeeId: data.employeeId,
    employeeName: catalogs.employeeName,
    serviceAreaId: data.serviceAreaId,
    serviceAreaName: primaryService.serviceAreaName,
    serviceTypeId: data.serviceTypeId,
    serviceTypeName: primaryService.serviceTypeName,
    serviceLines: data.serviceLines ?? [],
    amount,
    paymentMethod: data.paymentMethod,
    paymentMethodName: catalogs.paymentMethodName,
    paymentFeePct: data.paymentFeePct,
    isCredit: data.isCredit,
    chargeFeeToClient: data.chargeFeeToClient ?? false,
    totalCharged: data.chargeFeeToClient
      ? amount * (1 + data.paymentFeePct / 100)
      : amount,
    isMakeup: data.serviceLines?.some((line) => line.isMakeup) ?? catalogs.typeIsMakeup,
    observations: data.observations ?? "",
    productLines: data.productLines ?? [],
    productDiscount: derived.productDiscount,
    commissionBase: derived.commissionBase,
    employeeShare: derived.employeeShare,
    businessShare: derived.businessShare,
    createdBy: userId,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  });

  return docRef.id;
}

// ── Update ────────────────────────────────────────────────────

export async function updateSale(
  db: Firestore,
  id: string,
  data: Partial<SaleFormData>,
): Promise<void> {
  const docRef = doc(db, COLLECTION, id);

  const snap = await getDoc(docRef);
  if (!snap.exists) {
    throw new Error("Venta no encontrada");
  }
  const existingData = snap.data()!;
  if (existingData.deletedAt != null) {
    throw new Error("No se puede actualizar una venta eliminada");
  }

  const updatePayload: Record<string, unknown> = {
    ...data,
    updatedAt: Timestamp.now(),
  };

  // Include paymentFeePct if provided (resolved by caller)
  if (data.paymentFeePct !== undefined) {
    updatePayload.paymentFeePct = data.paymentFeePct;
  }

  // Re-compute derived fields if productLines changed
  if (data.productLines !== undefined) {
    const amount = (existingData.amount as number) ?? 0;
    const derived = computeDerivedFields(amount, data.productLines);
    updatePayload.productLines = data.productLines;
    updatePayload.productDiscount = derived.productDiscount;
    updatePayload.commissionBase = derived.commissionBase;
    updatePayload.employeeShare = derived.employeeShare;
    updatePayload.businessShare = derived.businessShare;
  }

  // Si una venta se edita con varios servicios, recalculamos el monto total
  // y dejamos los campos antiguos apuntando al primer servicio para mantener
  // compatibilidad con tablas/reportes ya existentes.
  if (data.serviceLines !== undefined && data.serviceLines.length > 0) {
    const primaryService = data.serviceLines[0];
    const amount = computeServicesAmount(data.serviceLines);
    const derived = computeDerivedFields(amount, data.productLines ?? (existingData.productLines as ProductLine[] | undefined));

    updatePayload.serviceAreaId = primaryService.serviceAreaId;
    updatePayload.serviceAreaName = primaryService.serviceAreaName;
    updatePayload.serviceTypeId = primaryService.serviceTypeId;
    updatePayload.serviceTypeName = primaryService.serviceTypeName;
    updatePayload.serviceLines = data.serviceLines;
    updatePayload.amount = amount;
    updatePayload.isMakeup = data.serviceLines.some((line) => line.isMakeup);
    updatePayload.productDiscount = derived.productDiscount;
    updatePayload.commissionBase = derived.commissionBase;
    updatePayload.employeeShare = derived.employeeShare;
    updatePayload.businessShare = derived.businessShare;
  }

  // Re-compute totalCharged when chargeFeeToClient toggles OR payment method changes
  const amount = (updatePayload.amount as number | undefined) ?? (existingData.amount as number) ?? 0;
  const prevFeePct = (existingData.paymentFeePct as number) ?? 0;
  const newFeePct = data.paymentFeePct ?? prevFeePct;
  const wasChargeToClient = (existingData.chargeFeeToClient as boolean) ?? false;

  if (data.chargeFeeToClient !== undefined) {
    updatePayload.chargeFeeToClient = data.chargeFeeToClient;
    updatePayload.totalCharged = data.chargeFeeToClient
      ? amount * (1 + newFeePct / 100)
      : amount;
  } else if (wasChargeToClient && data.paymentFeePct !== undefined && newFeePct !== prevFeePct) {
    updatePayload.totalCharged = amount * (1 + newFeePct / 100);
  }

  await updateDoc(docRef, updatePayload);
}

// ── Soft Delete ───────────────────────────────────────────────

export async function softDeleteSale(
  db: Firestore,
  id: string,
): Promise<void> {
  const docRef = doc(db, COLLECTION, id);

  const snap = await getDoc(docRef);
  if (!snap.exists) {
    throw new Error("Venta no encontrada");
  }
  const existingData = snap.data();
  if (existingData?.deletedAt != null) {
    throw new Error("La venta ya está eliminada");
  }

  const now = Timestamp.now();
  await updateDoc(docRef, {
    deletedAt: now,
    updatedAt: now,
  });
}

// ── Restore ───────────────────────────────────────────────────

export async function restoreSale(
  db: Firestore,
  id: string,
): Promise<void> {
  const docRef = doc(db, COLLECTION, id);
  const now = Timestamp.now();

  await updateDoc(docRef, {
    deletedAt: null,
    updatedAt: now,
  });
}
