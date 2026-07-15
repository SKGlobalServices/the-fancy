import {
  collection,
  doc,
  addDoc,
  deleteDoc,
  getDoc,
  onSnapshot,
  query,
  where,
  Timestamp,
  type Firestore,
  type DocumentData,
} from "firebase/firestore";
import type { PayrollDisbursement, DisbursementFormData } from "../types/disbursement";

const COLLECTION = "payroll-disbursements";

function mapDoc<T extends { id: string }>(id: string, data: DocumentData): T {
  return { id, ...data } as T;
}

export function listenDisbursements(
  db: Firestore,
  period: string,
  onData: (disbursements: PayrollDisbursement[]) => void,
  onError: (err: Error) => void,
): () => void {
  const ref = collection(db, COLLECTION);
  const q = query(ref, where("period", "==", period));

  return onSnapshot(
    q,
    (snapshot) => {
      const all = snapshot.docs.map((d) =>
        mapDoc<PayrollDisbursement>(d.id, d.data() as DocumentData),
      );
      onData(all);
    },
    onError,
  );
}

export async function markDisbursed(
  db: Firestore,
  data: DisbursementFormData,
  userId: string,
): Promise<string> {
  const now = Timestamp.now();
  const ref = collection(db, COLLECTION);

  const docRef = await addDoc(ref, {
    employeeId: data.employeeId,
    employeeName: data.employeeName,
    period: data.period,
    totalDisbursed: data.totalDisbursed,
    salesIds: data.salesIds,
    paidBy: userId,
    paidAt: now,
    observations: data.observations ?? "",
    createdAt: now,
    updatedAt: now,
  });

  return docRef.id;
}

export async function removeDisbursement(
  db: Firestore,
  id: string,
): Promise<void> {
  const docRef = doc(db, COLLECTION, id);

  const snap = await getDoc(docRef);
  if (!snap.exists()) {
    throw new Error("Disbursement not found");
  }

  await deleteDoc(docRef);
}
