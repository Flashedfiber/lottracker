"use client";

import { useMemo, useState } from "react";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  type ColumnDef,
  type SortingState,
  useReactTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import {
  DEFAULT_REMNANT_THRESHOLD,
  StockRow,
  daysSince,
  formatInr,
  isRemnantRow,
  toHundredths,
} from "@/lib/stock";

function SortHeader({
  label,
  sorted,
  onClick,
  align = "left",
}: {
  label: string;
  sorted: false | "asc" | "desc";
  onClick: () => void;
  align?: "left" | "right";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1 hover:text-ink transition-colors ${
        align === "right" ? "ml-auto justify-end" : ""
      }`}
    >
      <span>{label}</span>
      {sorted === "asc" ? (
        <ArrowUp className="w-3 h-3 text-accent" />
      ) : sorted === "desc" ? (
        <ArrowDown className="w-3 h-3 text-accent" />
      ) : (
        <ArrowUpDown className="w-3 h-3 opacity-45" />
      )}
    </button>
  );
}

export default function SortableStockTable({
  rows,
  hideItem = false,
  hideParty = false,
  showRates = false,
  editMode = false,
  onSelect,
  onEdit,
  onCloseRemnant,
  onMarkPaid,
  nowMs,
}: {
  rows: StockRow[];
  hideItem?: boolean;
  hideParty?: boolean;
  showRates?: boolean;
  editMode?: boolean;
  onSelect: (row: StockRow) => void;
  onEdit?: (row: StockRow) => void;
  onCloseRemnant?: (row: StockRow) => void;
  onMarkPaid: (row: StockRow) => void;
  nowMs: number;
}) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const showActionsColumn = editMode || rows.some((r) => !r.paid_at);

  const columns = useMemo<ColumnDef<StockRow>[]>(() => {
    const cols: ColumnDef<StockRow>[] = [
      {
        accessorKey: "gr_number",
        header: ({ column }) => (
          <SortHeader
            label="GR Number"
            sorted={column.getIsSorted()}
            onClick={() => column.toggleSorting()}
          />
        ),
        cell: ({ row }) => {
          const r = row.original;
          const remnant = isRemnantRow(r, DEFAULT_REMNANT_THRESHOLD);
          return (
            <div className="whitespace-nowrap">
              <button
                type="button"
                onClick={() => onSelect(r)}
                className="font-mono font-semibold text-accent hover:underline text-left"
                title="Inspect GR ledger & history"
              >
                {r.gr_number}
              </button>
              {remnant && (
                <span className="ml-1.5 inline-block rounded-full px-1.5 py-0.5 text-[10px] font-medium bg-warn-soft text-warn">
                  Remnant
                </span>
              )}
              {r.paid_at && (
                <span
                  title={`Paid on ${new Date(r.paid_at).toLocaleDateString()}${r.payment_note ? ` · ${r.payment_note}` : ""}`}
                  className="ml-1.5 inline-block rounded-full px-1.5 py-0.5 text-[10px] font-semibold bg-ok-soft text-ok"
                >
                  Paid
                </span>
              )}
            </div>
          );
        },
      },
    ];

    if (!hideItem) {
      cols.push({
        accessorKey: "item_description",
        header: ({ column }) => (
          <SortHeader
            label="Item"
            sorted={column.getIsSorted()}
            onClick={() => column.toggleSorting()}
          />
        ),
        cell: ({ row }) => <span className="font-medium">{row.original.item_description}</span>,
      });
    }

    if (!hideParty) {
      cols.push({
        accessorKey: "party_name",
        header: ({ column }) => (
          <SortHeader
            label="Supplier"
            sorted={column.getIsSorted()}
            onClick={() => column.toggleSorting()}
          />
        ),
        cell: ({ row }) => <span className="text-muted">{row.original.party_name || "—"}</span>,
      });
    }

    cols.push(
      {
        accessorKey: "bill_number",
        header: "Bill",
        cell: ({ row }) => (
          <span className="font-mono text-muted">{row.original.bill_number || "—"}</span>
        ),
      },
      {
        id: "received_date",
        accessorFn: (r) => new Date(r.received_date).getTime(),
        header: ({ column }) => (
          <SortHeader
            label="Received"
            sorted={column.getIsSorted()}
            onClick={() => column.toggleSorting()}
          />
        ),
        cell: ({ row }) => {
          const r = row.original;
          const age = r.is_active && nowMs > 0 ? daysSince(r.received_date, nowMs) : 0;
          return (
            <span className="whitespace-nowrap text-muted">
              {new Date(r.received_date).toLocaleDateString()}
              {r.is_active && age > 90 && (
                <span className="ml-1.5 inline-block rounded-full px-1.5 py-0.5 text-[10px] font-semibold bg-danger-soft text-danger">
                  {age}d
                </span>
              )}
              {r.is_active && age > 60 && age <= 90 && (
                <span className="ml-1.5 inline-block rounded-full px-1.5 py-0.5 text-[10px] font-semibold bg-warn-soft text-warn">
                  {age}d
                </span>
              )}
            </span>
          );
        },
      },
      {
        id: "quantity_in",
        accessorFn: (r) => toHundredths(r.quantity_in),
        header: ({ column }) => (
          <SortHeader
            label="In"
            align="right"
            sorted={column.getIsSorted()}
            onClick={() => column.toggleSorting()}
          />
        ),
        cell: ({ row }) => (
          <div className="text-right whitespace-nowrap tabular-nums text-muted">
            {row.original.quantity_in} <span className="text-subtle">{row.original.primary_unit}</span>
          </div>
        ),
      },
      {
        id: "quantity_sold",
        accessorFn: (r) => toHundredths(r.quantity_sold),
        header: ({ column }) => (
          <SortHeader
            label="Sold"
            align="right"
            sorted={column.getIsSorted()}
            onClick={() => column.toggleSorting()}
          />
        ),
        cell: ({ row }) => (
          <div className="text-right tabular-nums text-muted">{row.original.quantity_sold}</div>
        ),
      },
      {
        id: "quantity_remaining",
        accessorFn: (r) => toHundredths(r.quantity_remaining),
        header: ({ column }) => (
          <SortHeader
            label="Remaining"
            align="right"
            sorted={column.getIsSorted()}
            onClick={() => column.toggleSorting()}
          />
        ),
        cell: ({ row }) => (
          <div className="text-right font-semibold whitespace-nowrap tabular-nums">
            {row.original.quantity_remaining}{" "}
            <span className="text-subtle font-normal">{row.original.primary_unit}</span>
          </div>
        ),
      }
    );

    if (showRates) {
      cols.push({
        id: "purchase_rate",
        accessorFn: (r) => (r.purchase_rate !== null && r.purchase_rate !== undefined ? Number(r.purchase_rate) : -1),
        header: ({ column }) => (
          <SortHeader
            label="Rate / Value"
            align="right"
            sorted={column.getIsSorted()}
            onClick={() => column.toggleSorting()}
          />
        ),
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="text-right whitespace-nowrap tabular-nums">
              {r.purchase_rate !== null && r.purchase_rate !== undefined ? (
                <div>
                  <span className="text-muted">₹{r.purchase_rate}</span>
                  {r.is_active && (
                    <span className="block text-[10px] font-semibold text-ok">
                      {formatInr((toHundredths(r.quantity_remaining) / 100) * Number(r.purchase_rate))}
                    </span>
                  )}
                </div>
              ) : (
                <span className="text-subtle">—</span>
              )}
            </div>
          );
        },
      });
    }

    cols.push({
      id: "taka_bales",
      header: "Taka/Bales",
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-muted">
          {row.original.unit_quantity ? `${row.original.unit_quantity} T/B` : "—"}
        </span>
      ),
    });

    if (showActionsColumn) {
      cols.push({
        id: "actions",
        header: () => <span className="block text-right">Action</span>,
        cell: ({ row }) => {
          const r = row.original;
          const remnant = r.is_active && isRemnantRow(r, DEFAULT_REMNANT_THRESHOLD);
          return (
            <div className="text-right whitespace-nowrap">
              <span className="inline-flex items-center gap-1.5">
                {!r.paid_at && (
                  <button
                    type="button"
                    onClick={() => onMarkPaid(r)}
                    className="rounded-md border border-ok/30 bg-ok-soft px-2 py-1 text-[11px] font-medium text-ok hover:opacity-85 transition-opacity"
                  >
                    {r.is_active ? "Pay" : "Mark Paid"}
                  </button>
                )}
                {editMode && onCloseRemnant && remnant && (
                  <button
                    type="button"
                    onClick={() => onCloseRemnant(r)}
                    className="rounded-md border border-danger/30 bg-danger-soft px-2 py-1 text-[11px] font-medium text-danger hover:opacity-85 transition-opacity"
                    title="Short-close remnant lot"
                  >
                    Close
                  </button>
                )}
                {editMode && onEdit && (
                  <button
                    type="button"
                    onClick={() => onEdit(r)}
                    className="rounded-md border px-2 py-1 text-[11px] font-medium text-muted hover:text-ink hover:bg-soft transition-colors"
                  >
                    Edit
                  </button>
                )}
              </span>
            </div>
          );
        },
      });
    }

    return cols;
  }, [
    hideItem,
    hideParty,
    showRates,
    editMode,
    showActionsColumn,
    onSelect,
    onEdit,
    onCloseRemnant,
    onMarkPaid,
    nowMs,
  ]);

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs border-collapse">
        <thead>
          {table.getHeaderGroups().map((hg) => (
            <tr
              key={hg.id}
              className="border-b bg-soft/45 text-left text-[11px] uppercase tracking-wider text-subtle"
            >
              {hg.headers.map((header, idx) => (
                <th
                  key={header.id}
                  className={`py-2.5 font-medium ${
                    idx === 0
                      ? "pl-4 pr-3"
                      : idx === hg.headers.length - 1
                        ? "pr-4 pl-2"
                        : "pr-3"
                  }`}
                >
                  {header.isPlaceholder
                    ? null
                    : flexRender(header.column.columnDef.header, header.getContext())}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody className="divide-y divide-line">
          {table.getRowModel().rows.map((row) => (
            <tr
              key={row.original.id || row.original.gr_number}
              className={`hover:bg-surface-hover transition-colors ${
                !row.original.is_active ? "text-subtle" : ""
              }`}
            >
              {row.getVisibleCells().map((cell, idx) => (
                <td
                  key={cell.id}
                  className={`py-2.5 ${
                    idx === 0
                      ? "pl-4 pr-3"
                      : idx === row.getVisibleCells().length - 1
                        ? "pr-4 pl-2"
                        : "pr-3"
                  }`}
                >
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
