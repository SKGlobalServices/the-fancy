import { NextResponse } from "next/server";
import { z } from "zod";

import { verifyFirebaseToken } from "@/lib/verify-firebase-token";
import { invoiceFormSchema, invoiceSettingsSchema } from "@/features/invoices/types";

const sendInvoiceSchema = z.object({
  invoice: invoiceFormSchema.extend({
    id: z.string().min(1),
  }),
  settings: invoiceSettingsSchema,
});

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatInvoiceMoney(value: number, currency: "AWG" | "USD"): string {
  const locale = currency === "AWG" ? "nl-AW" : "en-US";
  const prefix = currency === "AWG" ? "Afl" : "USD ";

  return `${prefix}${value.toLocaleString(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function applyTemplateTokens(
  template: string,
  invoice: z.infer<typeof sendInvoiceSchema>["invoice"],
): string {
  return template
    .replaceAll("{number}", invoice.number)
    .replaceAll("{customer}", invoice.customer.name || "customer");
}

function buildInvoiceEmailHtml(
  invoice: z.infer<typeof sendInvoiceSchema>["invoice"],
  settings: z.infer<typeof sendInvoiceSchema>["settings"],
) {
  const subtotal = invoice.lines.reduce(
    (sum, line) => sum + line.quantity * line.unitPrice,
    0,
  );
  const discount = invoice.discountAmount ?? 0;
  const taxableBase = Math.max(0, subtotal - discount);
  const tax = taxableBase * ((invoice.taxRate ?? 0) / 100);
  const total = Math.max(0, subtotal - discount + tax);
  const balance = Math.max(0, total - invoice.paidAmount);

  return `
    <div style="font-family:Arial,sans-serif;color:#2c3139;line-height:1.5">
      <h1 style="letter-spacing:3px;font-weight:300">INVOICE ${escapeHtml(invoice.number)}</h1>
      <p><strong>${escapeHtml(settings.legalName)}</strong><br/>
      ${escapeHtml(settings.chamberRegistration)}<br/>
      ${escapeHtml(settings.phone)}<br/>
      ${escapeHtml(settings.email)}<br/>
      ${escapeHtml(settings.address).replaceAll("\n", "<br/>")}</p>

      <p style="margin-top:24px;white-space:pre-line">${escapeHtml(
        applyTemplateTokens(settings.emailMessage, invoice),
      ).replaceAll("\n", "<br/>")}</p>

      <h2 style="font-size:16px;margin-top:28px">Bill to</h2>
      <p><strong>${escapeHtml(invoice.customer.name)}</strong><br/>
      ${escapeHtml(invoice.customer.phone ?? "")}<br/>
      ${escapeHtml(invoice.customer.email ?? "")}<br/>
      ${escapeHtml(invoice.customer.address ?? "").replaceAll("\n", "<br/>")}</p>

      <table style="border-collapse:collapse;width:100%;margin-top:24px">
        <thead>
          <tr style="background:#555;color:white">
            <th style="padding:10px;text-align:left">Description</th>
            <th style="padding:10px;text-align:center">Quantity</th>
            <th style="padding:10px;text-align:right">Unit price</th>
            <th style="padding:10px;text-align:right">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${invoice.lines
            .map(
              (line) => `
                <tr>
                  <td style="padding:12px;border-bottom:1px solid #eee">
                    <strong>${escapeHtml(line.description)}</strong><br/>
                    <span style="color:#777">${escapeHtml(line.details ?? "").replaceAll("\n", "<br/>")}</span>
                  </td>
                  <td style="padding:12px;border-bottom:1px solid #eee;text-align:center">${line.quantity}</td>
                  <td style="padding:12px;border-bottom:1px solid #eee;text-align:right">${formatInvoiceMoney(line.unitPrice, invoice.currency)}</td>
                  <td style="padding:12px;border-bottom:1px solid #eee;text-align:right">${formatInvoiceMoney(line.quantity * line.unitPrice, invoice.currency)}</td>
                </tr>
              `,
            )
            .join("")}
        </tbody>
      </table>

      <div style="margin-top:24px;text-align:right">
        <p><strong>Subtotal:</strong> ${formatInvoiceMoney(subtotal, invoice.currency)}</p>
        ${
          discount > 0
            ? `<p><strong>Discount:</strong> -${formatInvoiceMoney(discount, invoice.currency)}</p>`
            : ""
        }
        ${
          (invoice.taxRate ?? 0) > 0
            ? `<p><strong>${escapeHtml(invoice.taxName || settings.taxName)}:</strong> ${formatInvoiceMoney(tax, invoice.currency)}</p>`
            : ""
        }
        <p><strong>Total:</strong> ${formatInvoiceMoney(total, invoice.currency)}</p>
        <p><strong>Paid:</strong> ${formatInvoiceMoney(invoice.paidAmount, invoice.currency)}</p>
        <p style="font-size:20px"><strong>Balance due:</strong> ${formatInvoiceMoney(balance, invoice.currency)}</p>
      </div>

      <h2 style="font-size:16px;margin-top:28px">Payment instructions</h2>
      <p>${escapeHtml(settings.paymentInstructions).replaceAll("\n", "<br/>")}</p>

      <h2 style="font-size:16px;margin-top:28px">Terms and conditions</h2>
      <p>${escapeHtml(invoice.terms ?? "").replaceAll("\n", "<br/>")}</p>

      <p style="margin-top:36px"><strong>THANK YOU FOR YOUR BUSINESS</strong></p>
    </div>
  `;
}

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json(
        { message: "Sesión inválida. Inicia sesión nuevamente." },
        { status: 401 },
      );
    }

    // Verify the signed-in Firebase user before allowing an email send.
    await verifyFirebaseToken(authHeader.split("Bearer ")[1]);

    const parsedBody = sendInvoiceSchema.safeParse(await request.json());
    if (!parsedBody.success) {
      return NextResponse.json(
        { message: "La factura tiene datos incompletos o inválidos." },
        { status: 400 },
      );
    }

    const { invoice, settings } = parsedBody.data;
    if (!invoice.customer.email) {
      return NextResponse.json(
        { message: "La factura no tiene email de cliente." },
        { status: 400 },
      );
    }

    const apiKey = process.env.RESEND_API_KEY;
    const fromEmail =
      process.env.INVOICE_FROM_EMAIL ?? "The Fancy Faces <onboarding@resend.dev>";

    if (!apiKey) {
      return NextResponse.json(
        {
          message:
            "El envío de correo todavía no está configurado en test. Falta RESEND_API_KEY.",
        },
        { status: 501 },
      );
    }

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [invoice.customer.email],
        subject: applyTemplateTokens(settings.emailSubject, invoice),
        html: buildInvoiceEmailHtml(invoice, settings),
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      console.error("Invoice email send failed:", error);
      return NextResponse.json(
        { message: "No se pudo enviar el correo de la factura." },
        { status: 502 },
      );
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    console.error("Invoice send error:", error);
    return NextResponse.json(
      { message: "Error interno enviando la factura." },
      { status: 500 },
    );
  }
}
