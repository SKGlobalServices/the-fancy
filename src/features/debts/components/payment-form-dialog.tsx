"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";
import { Timestamp } from "firebase/firestore";
import { CalendarIcon, Loader2 } from "lucide-react";
import { format } from "date-fns";
import { enUS, es } from "date-fns/locale";
import { useTranslations } from "next-intl";
import { useLocale } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";

import { useDebts } from "../hooks/use-debts";
import { usePaymentMethods } from "@/features/payment-methods/hooks/use-payment-methods";
import { paymentSchema } from "../types";

interface PaymentFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  debtId: string;
  debtClientName: string;
  remainingBalance: number;
}

export function PaymentFormDialog({
  open,
  onOpenChange,
  debtId,
  debtClientName,
  remainingBalance,
}: PaymentFormDialogProps) {
  const locale = useLocale();
  const t = useTranslations("debts");
  const common = useTranslations("common");
  const { addPayment } = useDebts();
  const { activeMethods: paymentMethods } = usePaymentMethods();

  const [amount, setAmount] = useState("");
  const [date, setDate] = useState<Date>(new Date());
  const [method, setMethod] = useState("");
  const [registeredBy, setRegisteredBy] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const dateLocale = locale === "es" ? es : enUS;

  useEffect(() => {
    if (open) {
      setAmount("");
      setDate(new Date());
      setMethod("");
      setRegisteredBy("");
      setErrors({});
    }
  }, [open]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const result = paymentSchema.safeParse({
      amount: parseFloat(amount),
      date: Timestamp.fromDate(date),
      method,
      registeredBy,
    });

    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const path = issue.path.join(".");
        if (!fieldErrors[path]) fieldErrors[path] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }

    if (parseFloat(amount) > remainingBalance) {
      setErrors({ amount: t("form.paymentExceedsBalance") });
      return;
    }

    setIsSubmitting(true);
    try {
      await addPayment(debtId, result.data);
      toast.success(t("toast.paymentRecorded"));
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("toast.error"));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[450px]">
        <DialogHeader>
          <DialogTitle>{t("paymentForm.title")}</DialogTitle>
          <DialogDescription>
            {t("paymentForm.desc", { client: debtClientName, balance: remainingBalance.toFixed(2) })}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="paymentAmount">{t("paymentForm.amount")}</Label>
            <Input
              id="paymentAmount"
              type="number"
              step="0.01"
              min={0}
              max={remainingBalance}
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            {errors.amount && (
              <p className="text-sm text-destructive">{errors.amount}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label>{t("paymentForm.date")}</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className="w-full justify-start text-left font-normal">
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {format(date, "PPP", { locale: dateLocale })}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0">
                <Calendar
                  mode="single"
                  selected={date}
                  onSelect={(d) => d && setDate(d)}
                />
              </PopoverContent>
            </Popover>
          </div>

          <div className="space-y-2">
            <Label htmlFor="paymentMethod">{t("paymentForm.method")}</Label>
            <Select onValueChange={setMethod} value={method}>
              <SelectTrigger>
                <SelectValue placeholder={t("paymentForm.methodPlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                {paymentMethods.map((pm) => (
                  <SelectItem key={pm.id} value={pm.id}>
                    {pm.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.method && (
              <p className="text-sm text-destructive">{errors.method}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="registeredBy">{t("paymentForm.registeredBy")}</Label>
            <Input
              id="registeredBy"
              placeholder={t("paymentForm.registeredByPlaceholder")}
              value={registeredBy}
              onChange={(e) => setRegisteredBy(e.target.value)}
            />
            {errors.registeredBy && (
              <p className="text-sm text-destructive">{errors.registeredBy}</p>
            )}
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {common("saving")}
              </>
            ) : (
              t("paymentForm.submit")
            )}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
