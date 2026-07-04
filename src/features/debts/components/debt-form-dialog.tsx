"use client";

import { useState, useEffect, useMemo } from "react";
import { toast } from "sonner";
import { Timestamp } from "firebase/firestore";
import { CalendarIcon, Loader2, CreditCard } from "lucide-react";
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
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";

import { useDebts } from "../hooks/use-debts";
import { useClients } from "@/features/sales/hooks/use-clients";
import { debtFormSchema } from "../types";

interface DebtFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DebtFormDialog({ open, onOpenChange }: DebtFormDialogProps) {
  const locale = useLocale();
  const t = useTranslations("debts");
  const common = useTranslations("common");
  const { addDebt } = useDebts();
  const { clients } = useClients("");

  const [clientId, setClientId] = useState("");
  const [clientName, setClientName] = useState("");
  const [totalAmount, setTotalAmount] = useState("");
  const [dueDate, setDueDate] = useState<Date>(new Date());
  const [isCredit, setIsCredit] = useState(false);
  const [observations, setObservations] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const dateLocale = locale === "es" ? es : enUS;

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === clientId),
    [clients, clientId],
  );

  useEffect(() => {
    if (open) {
      setClientId("");
      setClientName("");
      setTotalAmount("");
      setDueDate(new Date());
      setIsCredit(false);
      setObservations("");
      setErrors({});
    }
  }, [open]);

  useEffect(() => {
    if (selectedClient) {
      setClientName(selectedClient.name);
    }
  }, [selectedClient]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const result = debtFormSchema.safeParse({
      clientId,
      clientName,
      totalAmount: parseFloat(totalAmount),
      dueDate: Timestamp.fromDate(dueDate),
      isCredit,
      observations: observations || undefined,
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

    setIsSubmitting(true);
    try {
      await addDebt(result.data);
      toast.success(t("toast.created"));
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("toast.error"));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{t("form.titleNew")}</DialogTitle>
          <DialogDescription>{t("form.descNew")}</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="client">{t("form.client")}</Label>
            <Select onValueChange={setClientId} value={clientId}>
              <SelectTrigger>
                <SelectValue placeholder={t("form.clientPlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                {clients.length === 0 ? (
                  <SelectItem value="__none__" disabled>
                    {t("form.clientEmpty")}
                  </SelectItem>
                ) : (
                  clients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
            {errors.clientId && (
              <p className="text-sm text-destructive">{errors.clientId}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="totalAmount">{t("form.totalAmount")}</Label>
            <Input
              id="totalAmount"
              type="number"
              step="0.01"
              min={0}
              placeholder="0.00"
              value={totalAmount}
              onChange={(e) => setTotalAmount(e.target.value)}
            />
            {errors.totalAmount && (
              <p className="text-sm text-destructive">{errors.totalAmount}</p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Checkbox
              id="isCredit"
              checked={isCredit}
              onCheckedChange={(checked) => setIsCredit(checked === true)}
            />
            <Label htmlFor="isCredit" className="cursor-pointer text-sm font-normal">
              {t("form.isCredit")}
            </Label>
          </div>

          <div className="space-y-2">
            <Label>{t("form.dueDate")}</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className="w-full justify-start text-left font-normal">
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {format(dueDate, "PPP", { locale: dateLocale })}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0">
                <Calendar
                    mode="single"
                    selected={dueDate}
                    onSelect={(d) => d && setDueDate(d)}
                  />
              </PopoverContent>
            </Popover>
            {errors.dueDate && (
              <p className="text-sm text-destructive">{errors.dueDate}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="observations">{t("form.observations")}</Label>
            <Textarea
              id="observations"
              placeholder={t("form.observationsPlaceholder")}
              value={observations}
              onChange={(e) => setObservations(e.target.value)}
            />
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {common("saving")}
              </>
            ) : (
              t("form.submitNew")
            )}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
