"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { SaleRow, StockRow } from "@/lib/stock";
import type { ChangeLogRow } from "@/lib/changelog";
import type { BackupHealthReport } from "@/lib/backup-health";

export const queryKeys = {
  stock: ["stock"] as const,
  sales: ["sales"] as const,
  activeParcels: ["parcels", "active"] as const,
  items: ["items"] as const,
  parties: (type: "inbound" | "outbound" | "all") => ["parties", type] as const,
  logs: (mode: "day" | "recent", date: string, tz: number) =>
    ["logs", mode, date, tz] as const,
  dailySummary: (date: string, tz: number) => ["summary", "daily", date, tz] as const,
  backupHealth: ["health", "backups"] as const,
};

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export function useStockQuery(pollIntervalMs: number | false = false) {
  return useQuery({
    queryKey: queryKeys.stock,
    queryFn: () => fetchJson<StockRow[]>("/api/stock"),
    refetchInterval: pollIntervalMs,
  });
}

export function useSalesQuery(pollIntervalMs: number | false = false) {
  return useQuery({
    queryKey: queryKeys.sales,
    queryFn: () => fetchJson<SaleRow[]>("/api/sales"),
    refetchInterval: pollIntervalMs,
  });
}

export function useActiveParcelsQuery() {
  return useQuery({
    queryKey: queryKeys.activeParcels,
    queryFn: () =>
      fetchJson<
        {
          gr_number: string;
          item_description: string;
          quantity_remaining: number;
          primary_unit: string | null;
          party_name: string | null;
          bill_number: string | null;
        }[]
      >("/api/parcels/active"),
    refetchOnWindowFocus: true,
  });
}

export function useItemsQuery() {
  return useQuery({
    queryKey: queryKeys.items,
    queryFn: () => fetchJson<{ name: string; default_unit: string | null }[]>("/api/items"),
  });
}

export function usePartiesQuery(type: "inbound" | "outbound") {
  return useQuery({
    queryKey: queryKeys.parties(type),
    queryFn: () => fetchJson<string[]>(`/api/parties?type=${type}`),
  });
}

export type PartyRecord = { id: string; name: string; party_type: "inbound" | "outbound" };

export function useAllPartiesQuery() {
  return useQuery({
    queryKey: queryKeys.parties("all"),
    queryFn: () => fetchJson<PartyRecord[]>("/api/parties?all=1"),
  });
}

export function useLogsQuery(mode: "day" | "recent", date: string, tz: number) {
  const url =
    mode === "day"
      ? `/api/logs?date=${encodeURIComponent(date)}&tz=${tz}`
      : "/api/logs";
  return useQuery({
    queryKey: queryKeys.logs(mode, date, tz),
    queryFn: () => fetchJson<ChangeLogRow[]>(url),
  });
}

export function useDailySummaryQuery(date: string, tz: number) {
  return useQuery({
    queryKey: queryKeys.dailySummary(date, tz),
    queryFn: () =>
      fetchJson<{ date: string; text: string; telegramConfigured: boolean }>(
        `/api/summary/daily?date=${encodeURIComponent(date)}&tz=${tz}`
      ),
  });
}

export function useBackupHealthQuery() {
  return useQuery({
    queryKey: queryKeys.backupHealth,
    queryFn: () => fetchJson<BackupHealthReport>("/api/health/backups"),
    staleTime: 30_000,
  });
}

export function useInvalidateInventory() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: queryKeys.stock });
    qc.invalidateQueries({ queryKey: queryKeys.sales });
    qc.invalidateQueries({ queryKey: queryKeys.activeParcels });
    qc.invalidateQueries({ queryKey: ["logs"] });
    qc.invalidateQueries({ queryKey: ["summary"] });
  };
}
