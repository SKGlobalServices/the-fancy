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
import type { Product, ProductFormData } from "../types";

const COLLECTION = "products";

function mapDoc<T extends { id: string }>(id: string, data: DocumentData): T {
  return { id, ...data } as T;
}

// ── Read (real-time) ─────────────────────────────────────────

export function listenProducts(
  db: Firestore,
  onData: (products: Product[]) => void,
  onError: (err: Error) => void,
): () => void {
  const ref = collection(db, COLLECTION);
  const q = query(ref, orderBy("name", "asc"));

  return onSnapshot(
    q,
    (snapshot) => {
      const all = snapshot.docs.map((d) =>
        mapDoc<Product>(d.id, d.data() as DocumentData),
      );
      onData(all);
    },
    onError,
  );
}

// ── Create ────────────────────────────────────────────────────

export async function createProduct(
  db: Firestore,
  data: ProductFormData,
  userId: string,
): Promise<string> {
  const now = Timestamp.now();
  const ref = collection(db, COLLECTION);

  const docRef = await addDoc(ref, {
    name: data.name.trim(),
    unit: data.unit,
    unitPrice: data.unitPrice,
    category: data.category,
    isActive: data.isActive ?? true,
    createdBy: userId,
    createdAt: now,
    updatedAt: now,
  });

  return docRef.id;
}

// ── Update ────────────────────────────────────────────────────

export async function updateProduct(
  db: Firestore,
  id: string,
  data: Partial<ProductFormData>,
): Promise<void> {
  const docRef = doc(db, COLLECTION, id);

  const snap = await getDoc(docRef);
  if (!snap.exists) {
    throw new Error("Producto no encontrado");
  }

  const now = Timestamp.now();
  const updatePayload: Record<string, unknown> = {
    ...data,
    updatedAt: now,
  };

  if (data.name !== undefined) {
    updatePayload.name = data.name.trim();
  }

  await updateDoc(docRef, updatePayload);
}

// ── Soft Delete ───────────────────────────────────────────────

export async function softDeleteProduct(
  db: Firestore,
  id: string,
): Promise<void> {
  const docRef = doc(db, COLLECTION, id);

  const snap = await getDoc(docRef);
  if (!snap.exists) {
    throw new Error("Producto no encontrado");
  }

  const now = Timestamp.now();
  await updateDoc(docRef, {
    isActive: false,
    updatedAt: now,
  });
}
