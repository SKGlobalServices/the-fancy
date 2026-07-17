import { z } from "zod";
import { Timestamp } from "firebase/firestore";

// ── Product Line Types ───────────────────────────────────────

export interface ProductLine {
  productId: string;
  productName: string;
  unit: string;
  quantity: number;
  unitValue: number;
  totalDiscount: number;
}

// ── Service Line Types ───────────────────────────────────────

export interface SaleServiceLine {
  serviceAreaId: string;
  serviceAreaName: string;
  serviceTypeId: string;
  serviceTypeName: string;
  amount: number;
  isMakeup: boolean;
}

export const saleServiceLineSchema = z.object({
  serviceAreaId: z.string().min(1),
  serviceAreaName: z.string().min(1),
  serviceTypeId: z.string().min(1),
  serviceTypeName: z.string().min(1),
  amount: z.number().min(0),
  isMakeup: z.boolean(),
});

export const productLineSchema = z.object({
  productId: z.string().min(1),
  productName: z.string().min(1),
  unit: z.enum(["spoon", "oz", "ml", "unit"]),
  quantity: z.number().positive("La cantidad debe ser mayor a 0"),
  unitValue: z.number().min(0),
  totalDiscount: z.number().min(0),
});

// ── Interfaces ───────────────────────────────────────────────

export interface Sale {
  id: string;
  date: Timestamp;
  clientId: string;
  clientName: string;
  employeeId: string;
  employeeName: string;
  serviceAreaId: string;
  serviceAreaName: string;
  serviceTypeId: string;
  serviceTypeName: string;
  serviceLines?: SaleServiceLine[];
  // Campos opcionales usados por importaciones históricas desde Excel.
  receiptNumber?: string;
  amount: number;
  tipAmount?: number;
  paymentMethod: string;
  paymentMethodName?: string;
  paymentFeePct: number;
  isCredit: boolean;
  isMakeup: boolean;
  observations?: string;
  productLines?: ProductLine[];
  productDiscount?: number;
  commissionBase?: number;
  employeeShare?: number;
  businessShare?: number;
  chargeFeeToClient?: boolean;
  totalCharged?: number;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  deletedAt: Timestamp | null;
}

export interface SaleFormData {
  date: Timestamp;
  clientId: string;
  employeeId: string;
  serviceAreaId: string;
  serviceTypeId: string;
  serviceLines?: SaleServiceLine[];
  paymentMethod: string;
  paymentFeePct: number;
  isCredit: boolean;
  observations?: string;
  productLines?: ProductLine[];
  chargeFeeToClient?: boolean;
}

// ── Zod Schemas ──────────────────────────────────────────────

export const saleFormSchema = z.object({
  date: z.instanceof(Timestamp, { message: "La fecha es obligatoria" }),
  clientId: z.string().min(1, "Seleccioná un cliente"),
  employeeId: z.string().min(1, "Seleccioná un empleado"),
  serviceAreaId: z.string().min(1, "Seleccioná un área de servicio"),
  serviceTypeId: z.string().min(1, "Seleccioná un tipo de servicio"),
  serviceLines: z.array(saleServiceLineSchema).optional(),
  paymentMethod: z.string().min(1, "Seleccioná un método de pago"),
  paymentFeePct: z.number().min(0, "El fee no puede ser negativo"),
  isCredit: z.boolean(),
  observations: z.string().optional(),
  productLines: z.array(productLineSchema).optional(),
  chargeFeeToClient: z.boolean().optional(),
});
