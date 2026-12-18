export type StockRow = {
  id: string;
  gr_number: string;
  item_description: string;
  received_date: string;
  quantity_in: number | string;
  primary_unit: string | null;
  quantity_sold: number | string;
  quantity_remaining: number | string;
  unit_quantity: number | string | null;
  quantity_unit: string | null;
  party_name: string | null;
  bill_number: string | null;
  is_active: boolean;
  paid_at: string | null;
  payment_note: string | null;
  purchase_rate: number | string | null;
};

export type SaleRow = {
  sale_id: string;
  line_id: string;
  sale_code: string;
  gr_number: string;
  item_description: string;
  party_name: string | null;
  outbound_party_name: string | null;
  bill_number: string | null;
  quantity_sold: number | string;
  sale_rate: number | string | null;
  primary_unit: string | null;
  buyer_ref: string | null;
  sold_date: string;
  voided_at: string | null;
  parcel_settled?: boolean;
};

export const CHART_COLORS = [
  "#0ea5e9", // sky
  "#10b981", // emerald
  "#f59e0b", // amber
  "#8b5cf6", // violet
  "#f43f5e", // rose
  "#06b6d4", // cyan
  "#f97316", // orange
  "#ec4899", // pink
  "#84cc16", // lime
] as const;

export const OTHER_SLICE_COLOR = "#64748b"; // slate

export const DEFAULT_REMNANT_THRESHOLD = 10;

export function toHundredths(value: number | string | null | undefined): number {
  if (value === null || value === undefined || value === "") return 0;
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

export function formatHundredths(hundredths: number): string {
  const n = hundredths / 100;
  return n.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export function formatNumber(value: number | string | null | undefined): string {
  return formatHundredths(toHundredths(value));
}

export function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export function computeInventoryValuation(rows: StockRow[]): {
  totalValue: number;
  pricedCount: number;
  totalCount: number;
} {
  let totalValue = 0;
  let pricedCount = 0;
  for (const r of rows) {
    if (!r.is_active) continue;
    const rate = r.purchase_rate !== null && r.purchase_rate !== undefined && r.purchase_rate !== "" ? Number(r.purchase_rate) : NaN;
    if (Number.isFinite(rate) && rate >= 0) {
      pricedCount += 1;
      totalValue += (toHundredths(r.quantity_remaining) / 100) * rate;
    }
  }
  return {
    totalValue: Math.round(totalValue * 100) / 100,
    pricedCount,
    totalCount: rows.filter((r) => r.is_active).length,
  };
}

export function sumByUnit(rows: StockRow[]): Record<string, number> {
  return rows.reduce<Record<string, number>>((acc, s) => {
    const unit = s.primary_unit || "unknown";
    acc[unit] = (acc[unit] || 0) + toHundredths(s.quantity_remaining);
    return acc;
  }, {});
}

export function formatTotals(totals: Record<string, number>): string {
  const entries = Object.entries(totals);
  if (entries.length === 0) return "0";
  return entries.map(([unit, total]) => `${formatHundredths(total)} ${unit}`).join(" + ");
}

export function daysSince(isoDate: string, nowMs = Date.now()): number {
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return 0;
  return Math.max(0, Math.floor((nowMs - ts) / 86_400_000));
}

export function toDateInputValue(isoDate: string): string {
  if (!isoDate) return "";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function dateKeyInOffset(isoDate: string, tzOffsetMinutes = 0): string {
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return "";
  const shifted = new Date(ts - tzOffsetMinutes * 60_000);
  return shifted.toISOString().slice(0, 10);
}

export type SalesFilterOptions = {
  q?: string;
  from?: string;
  to?: string;
  status?: "all" | "active" | "voided";
  saleId?: string;
  tzOffsetMinutes?: number;
};

export function matchesSalesFilters(sale: SaleRow, filters: SalesFilterOptions): boolean {
  if (filters.saleId && sale.sale_id !== filters.saleId) return false;

  const status = filters.status ?? "all";
  if (status === "active" && sale.voided_at) return false;
  if (status === "voided" && !sale.voided_at) return false;

  const from = (filters.from ?? "").trim();
  const to = (filters.to ?? "").trim();
  if (from || to) {
    const key = dateKeyInOffset(sale.sold_date, filters.tzOffsetMinutes ?? 0);
    if (!key) return false;
    if (from && key < from) return false;
    if (to && key > to) return false;
  }

  const q = (filters.q ?? "").trim().toLowerCase();
  if (q) {
    const matched =
      sale.gr_number.toLowerCase().includes(q) ||
      sale.item_description.toLowerCase().includes(q) ||
      (sale.bill_number || "").toLowerCase().includes(q) ||
      (sale.outbound_party_name || "").toLowerCase().includes(q) ||
      (sale.buyer_ref || "").toLowerCase().includes(q) ||
      (sale.sale_code || "").toLowerCase().includes(q) ||
      (sale.party_name || "").toLowerCase().includes(q);
    if (!matched) return false;
  }

  return true;
}

export function sumSalesByUnit(rows: SaleRow[], includeVoided = false): Record<string, number> {
  return rows.reduce<Record<string, number>>((acc, s) => {
    if (!includeVoided && s.voided_at) return acc;
    const unit = s.primary_unit || "unknown";
    acc[unit] = (acc[unit] || 0) + toHundredths(s.quantity_sold);
    return acc;
  }, {});
}

export function isRemnantRow(row: StockRow, threshold = DEFAULT_REMNANT_THRESHOLD): boolean {
  if (!row.is_active || threshold <= 0) return false;
  return toHundredths(row.quantity_remaining) <= Math.round(threshold * 100);
}

export function isSettledRow(row: StockRow): boolean {
  return !row.is_active && Boolean(row.paid_at);
}

export type AgeBucketId = "0-30" | "31-60" | "61-90" | "90+";

export type AgeBucketMeta = {
  id: AgeBucketId;
  label: string;
  shortLabel: string;
  color: string;
  minDays: number;
  maxDays: number | null;
};

export const AGE_BUCKETS: AgeBucketMeta[] = [
  { id: "0-30", label: "0–30 days", shortLabel: "Fresh", color: "#10b981", minDays: 0, maxDays: 30 },
  { id: "31-60", label: "31–60 days", shortLabel: "Moderate", color: "#0ea5e9", minDays: 31, maxDays: 60 },
  { id: "61-90", label: "61–90 days", shortLabel: "Aging", color: "#f59e0b", minDays: 61, maxDays: 90 },
  { id: "90+", label: "90+ days", shortLabel: "Stale", color: "#f43f5e", minDays: 91, maxDays: null },
];

export function ageBucketFor(days: number): AgeBucketId {
  if (days <= 30) return "0-30";
  if (days <= 60) return "31-60";
  if (days <= 90) return "61-90";
  return "90+";
}

export function groupAnchor(groupBy: "item" | "party", name: string): string {
  return `${groupBy}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
}

export function getAvailableUnits(rows: StockRow[]): string[] {
  const counts = new Map<string, number>();
  for (const r of rows) {
    const u = r.primary_unit || "unknown";
    counts.set(u, (counts.get(u) || 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([u]) => u);
}
