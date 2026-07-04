import { z } from "zod";
import { Timestamp } from "firebase/firestore";

// ── Types ────────────────────────────────────────────────────

export type ProductUnit = "spoon" | "oz" | "ml" | "unit";
export type ProductCategory =
  | "dye"
  | "bleach"
  | "keratin"
  | "amino"
  | "straightening"
  | "other";

// ── Interface ────────────────────────────────────────────────

export interface Product {
  id: string;
  name: string;
  unit: ProductUnit;
  unitPrice: number;
  category: ProductCategory;
  isActive: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type ProductFormData = Omit<Product, "id" | "createdAt" | "updatedAt">;

// ── Zod Schema ───────────────────────────────────────────────

export const productSchema = z.object({
  name: z.string().min(1, "El nombre es obligatorio"),
  unit: z.enum(["spoon", "oz", "ml", "unit"]),
  unitPrice: z.number().positive("El precio debe ser mayor a 0"),
  category: z.enum([
    "dye",
    "bleach",
    "keratin",
    "amino",
    "straightening",
    "other",
  ]),
  isActive: z.boolean().default(true),
});
