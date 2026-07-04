import {
  collection,
  doc,
  addDoc,
  updateDoc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  where,
  Timestamp,
  type Firestore,
  type DocumentData,
} from "firebase/firestore";
import type { Debt, DebtFormData, Payment } from "../types";

const COLLECTION = "debts";

function mapDoc<T extends { id: string }>(id: string, data: DocumentData): T {
  return { id, ...data } as T;
}

export function listenDebts(
  db: Firestore,
  onData: (debts: Debt[]) => void,
  onError: (err: Error) => void,
): () => void {
  const ref = collection(db, COLLECTION);
  const q = query(ref, where("deletedAt", "==", null), orderBy("createdAt", "desc"));

  return onSnapshot(
    q,
    (snapshot) => {
      const all = snapshot.docs.map((d) =>
        mapDoc<Debt>(d.id, d.data() as DocumentData),
      );
      onData(all);
    },
    onError,
  );
}

function computeRequiresPaymentBeforeDay5(dueDate: Timestamp, isCredit?: boolean): boolean {
  if (isCredit) return true;
  const dayOfMonth = dueDate.toDate().getDate();
  return dayOfMonth <= 5;
}

export async function createDebt(
  db: Firestore,
  data: DebtFormData,
  userId: string,
): Promise<string> {
  const now = Timestamp.now();
  const ref = collection(db, COLLECTION);

  const docRef = await addDoc(ref, {
    clientId: data.clientId,
    clientName: data.clientName.trim(),
    totalAmount: data.totalAmount,
    payments: [],
    dueDate: data.dueDate,
    status: "active",
    isCredit: data.isCredit ?? false,
    requiresPaymentBeforeDay5: computeRequiresPaymentBeforeDay5(data.dueDate, data.isCredit),
    observations: data.observations ?? "",
    createdBy: userId,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  });

  return docRef.id;
}

export async function updateDebt(
  db: Firestore,
  id: string,
  data: Partial<DebtFormData>,
): Promise<void> {
  const docRef = doc(db, COLLECTION, id);

  const snap = await getDoc(docRef);
  if (!snap.exists) {
    throw new Error("Deuda no encontrada");
  }
  const existing = snap.data() as DocumentData;
  if (existing.deletedAt != null) {
    throw new Error("No se puede actualizar una deuda eliminada");
  }

  const now = Timestamp.now();
  const updatePayload: Record<string, unknown> = {
    ...data,
    updatedAt: now,
  };

  if (data.clientName !== undefined) {
    updatePayload.clientName = data.clientName.trim();
  }

  await updateDoc(docRef, updatePayload);
}

export async function recordDebtPayment(
  db: Firestore,
  id: string,
  payment: Payment,
): Promise<void> {
  const docRef = doc(db, COLLECTION, id);

  const snap = await getDoc(docRef);
  if (!snap.exists) {
    throw new Error("Deuda no encontrada");
  }
  const existing = snap.data() as DocumentData;
  if (existing.deletedAt != null) {
    throw new Error("No se puede pagar una deuda eliminada");
  }

  const now = Timestamp.now();
  const currentPayments = (existing.payments as Payment[]) ?? [];
  const totalPaid = currentPayments.reduce((s, p) => s + p.amount, 0) + payment.amount;
  const totalAmount = existing.totalAmount as number;
  const newStatus = totalPaid >= totalAmount ? "paid" : "active";

  await updateDoc(docRef, {
    payments: [...currentPayments, payment],
    status: newStatus,
    updatedAt: now,
  });
}

export async function writeOffDebt(
  db: Firestore,
  id: string,
): Promise<void> {
  const docRef = doc(db, COLLECTION, id);

  const snap = await getDoc(docRef);
  if (!snap.exists) {
    throw new Error("Deuda no encontrada");
  }
  const existing = snap.data() as DocumentData;
  if (existing.deletedAt != null) {
    throw new Error("La deuda ya está eliminada");
  }

  const now = Timestamp.now();
  await updateDoc(docRef, {
    status: "writtenOff",
    updatedAt: now,
  });
}

export async function softDeleteDebt(
  db: Firestore,
  id: string,
): Promise<void> {
  const docRef = doc(db, COLLECTION, id);

  const snap = await getDoc(docRef);
  if (!snap.exists) {
    throw new Error("Deuda no encontrada");
  }
  const existing = snap.data() as DocumentData;
  if (existing.deletedAt != null) {
    throw new Error("La deuda ya está eliminada");
  }

  const now = Timestamp.now();
  await updateDoc(docRef, {
    deletedAt: now,
    updatedAt: now,
  });
}
