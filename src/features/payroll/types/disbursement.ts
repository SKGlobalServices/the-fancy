import { z } from "zod";
import { Timestamp } from "firebase/firestore";

export interface PayrollDisbursement {
  id: string;
  employeeId: string;
  employeeName: string;
  period: string; // "YYYY-MM"
  totalDisbursed: number;
  salesIds: string[];
  paidBy: string;
  paidAt: Timestamp;
  observations?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface DisbursementFormData {
  employeeId: string;
  employeeName: string;
  period: string;
  totalDisbursed: number;
  salesIds: string[];
  observations?: string;
}

export const disbursementFormSchema = z.object({
  employeeId: z.string().min(1),
  employeeName: z.string().min(1),
  period: z.string().regex(/^\d{4}-\d{2}$/, "Formato: YYYY-MM"),
  totalDisbursed: z.number().min(0),
  salesIds: z.array(z.string()),
  observations: z.string().optional(),
});
