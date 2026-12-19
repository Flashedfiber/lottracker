import { z } from "zod";

const QTY_REGEX = /^\d+(\.\d{1,2})?$/;

const requiredPositiveQty = (label = "Quantity") =>
  z.preprocess(
    (v) => (v === undefined || v === null ? "" : String(v).trim()),
    z
      .string()
      .refine((s) => QTY_REGEX.test(s) && Number(s) > 0, {
        message: `Invalid ${label.toLowerCase()}.`,
      })
  );

const optionalNonNegDecimal = (label: string) =>
  z.preprocess(
    (v) => (v === undefined || v === null ? "" : String(v).trim()),
    z
      .string()
      .refine((s) => s === "" || QTY_REGEX.test(s), {
        message: `Invalid ${label}.`,
      })
  );

const optionalDateStr = (label: string) =>
  z.preprocess(
    (v) => (v === undefined || v === null ? "" : String(v).trim()),
    z
      .string()
      .refine((s) => s === "" || !Number.isNaN(new Date(s).getTime()), {
        message: `Invalid ${label}.`,
      })
  );

const requiredDateStr = (label: string) =>
  z.preprocess(
    (v) => (v === undefined || v === null ? "" : String(v).trim()),
    z
      .string()
      .min(1, `Valid ${label} is required.`)
      .refine((s) => !Number.isNaN(new Date(s).getTime()), {
        message: `Valid ${label} is required.`,
      })
  );

const trimmedString = z.preprocess(
  (v) => (typeof v === "string" ? v.trim() : v === undefined || v === null ? "" : String(v).trim()),
  z.string()
);

export const inboundSchema = z.object({
  grNumber: trimmedString.refine((s) => s.length > 0, {
    message: "GR Number is required.",
  }),
  itemDescription: trimmedString.refine((s) => s.length > 0, {
    message: "Item / Quality is required.",
  }),
  quantityIn: requiredPositiveQty("quantity"),
  primaryUnit: z.enum(["meters", "pieces"], {
    message: "Unit must be meters or pieces.",
  }),
  receivedDate: optionalDateStr("received date"),
  unitQuantity: optionalNonNegDecimal("Taka/Bales quantity"),
  purchaseRate: optionalNonNegDecimal("purchase rate"),
  partyName: trimmedString.refine((s) => s.length > 0, {
    message: "Inbound Party Name is required.",
  }),
  billNumber: trimmedString.refine((s) => s.length > 0, {
    message: "Bill Number is required.",
  }),
});

export const parcelPatchSchema = z.object({
  grNumber: trimmedString.refine((s) => s.length > 0, {
    message: "GR Number is required.",
  }),
  itemDescription: trimmedString.refine((s) => s.length > 0, {
    message: "Item / Quality is required.",
  }),
  quantityIn: requiredPositiveQty("quantity"),
  primaryUnit: z.enum(["meters", "pieces"], {
    message: "Unit must be meters or pieces.",
  }),
  receivedDate: requiredDateStr("received date"),
  unitQuantity: optionalNonNegDecimal("Taka/Bales quantity"),
  purchaseRate: optionalNonNegDecimal("purchase rate"),
  partyName: trimmedString.refine((s) => s.length > 0, {
    message: "Inbound Party Name is required.",
  }),
  billNumber: trimmedString.refine((s) => s.length > 0, {
    message: "Bill Number is required.",
  }),
});

export const outboundSchema = z
  .object({
    outboundParty: trimmedString.refine((s) => s.length > 0, {
      message: "Outbound Party (Buyer) is required.",
    }),
    buyerRef: trimmedString.refine((s) => s.length > 0, {
      message: "Invoice / Ref is required.",
    }),
    soldDate: requiredDateStr("sale date"),
    lines: z
      .array(
        z.object({
          grNumber: trimmedString.refine((s) => s.length > 0, {
            message: "Every item needs a GR Number.",
          }),
          quantity: requiredPositiveQty("quantity"),
          saleRate: optionalNonNegDecimal("sale rate"),
        })
      )
      .min(1, "Add at least one item."),
  })
  .refine((d) => new Set(d.lines.map((l) => l.grNumber)).size === d.lines.length, {
    message: "Each GR Number can appear only once per sale.",
  });

export const salePatchSchema = z.object({
  saleCode: trimmedString
    .transform((s) => s.toUpperCase())
    .refine((s) => s.length > 0, { message: "Sale Code is required." }),
  outboundParty: trimmedString.refine((s) => s.length > 0, {
    message: "Outbound Party (Buyer) is required.",
  }),
  buyerRef: trimmedString.refine((s) => s.length > 0, {
    message: "Invoice / Ref is required.",
  }),
  soldDate: requiredDateStr("sale date"),
  lines: z
    .array(
      z.object({
        lineId: trimmedString.refine((s) => s.length > 0, { message: "Invalid sale line ID." }),
        quantity: requiredPositiveQty("line quantity (max 2 decimals)"),
        saleRate: z.optional(optionalNonNegDecimal("sale rate (max 2 decimals)")),
      })
    )
    .default([]),
});

export const itemCreateSchema = z.object({
  name: trimmedString
    .transform((s) => s.replace(/\s+/g, " ").toUpperCase())
    .refine((s) => s.length > 0, { message: "Item name is required." })
    .refine((s) => s.length <= 100, { message: "Item name is too long." }),
  defaultUnit: z.preprocess(
    (v) => (v === undefined || v === null || v === "" ? null : String(v)),
    z.enum(["meters", "pieces"]).nullable()
  ),
});

export const partyCreateSchema = z.object({
  name: trimmedString
    .transform((s) => s.replace(/\s+/g, " ").toUpperCase())
    .refine((s) => s.length > 0, { message: "Party name is required." })
    .refine((s) => s.length <= 100, { message: "Party name is too long." }),
  type: z.preprocess(
    (v) => (typeof v === "string" && v.trim() ? v.trim().toLowerCase() : "inbound"),
    z.enum(["inbound", "outbound"], {
      message: "Party type must be inbound or outbound.",
    })
  ),
});

export const parcelPaySchema = z.object({
  paid: z.preprocess((v) => v !== false, z.boolean()),
  paidDate: optionalDateStr("payment date"),
  paymentNote: trimmedString.refine((s) => s.length <= 200, {
    message: "Payment note is too long (max 200 chars).",
  }),
  applyToSameBill: z.preprocess((v) => Boolean(v), z.boolean()),
});

export function firstZodError(err: z.ZodError): string {
  return err.issues[0]?.message || "Invalid request payload.";
}
