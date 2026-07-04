import { z } from "zod";
import { Timestamp } from "firebase/firestore";

export type DebtStatus = "active" | "paid" | "writtenOff";

export interface Payment {
  amount: number;
  date: Timestamp;
  method: string;
  registeredBy: string;
  observations?: string;
}

export const paymentSchema = z.object({
  amount: z.number().positive("El monto debe ser mayor a 0"),
  date: z.instanceof(Timestamp, { message: "La fecha es obligatoria" }),
  method: z.string().min(1, "Seleccioná un método de pago"),
  registeredBy: z.string().min(1, "El registro es obligatorio"),
  observations: z.string().optional(),
});

export interface Debt {
  id: string;
  clientId: string;
  clientName: string;
  totalAmount: number;
  payments: Payment[];
  dueDate: Timestamp;
  status: DebtStatus;
  isCredit?: boolean;
  requiresPaymentBeforeDay5?: boolean;
  saleId?: string;
  observations?: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  deletedAt: Timestamp | null;
}

export interface DebtFormData {
  clientId: string;
  clientName: string;
  totalAmount: number;
  dueDate: Timestamp;
  isCredit?: boolean;
  observations?: string;
}

export const debtFormSchema = z.object({
  clientId: z.string().min(1, "Seleccioná un cliente"),
  clientName: z.string().min(1, "El nombre del cliente es obligatorio"),
  totalAmount: z.number().positive("El monto debe ser mayor a 0"),
  dueDate: z.instanceof(Timestamp, { message: "La fecha de vencimiento es obligatoria" }),
  isCredit: z.boolean().optional(),
  observations: z.string().optional(),
});
