"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
export function usePages<T>(rows: T[], search = "", size = 24, loadMoreLabel?: string) {
  const [cursor, set] = useState({ search, page: 0 });
  const count = Math.ceil(rows.length / size);
  const page = cursor.search === search ? Math.max(0, Math.min(cursor.page, count - 1)) : 0;
  const start = page * size;
  if (loadMoreLabel) {
    const end = start + size;
    return {
      rows: rows.slice(0, end),
      controls:
        end < rows.length ? (
          <div className="flex flex-col items-center gap-2 py-4">
            <span className="text-muted-foreground text-sm" aria-live="polite">
              {end} of {rows.length} orders
            </span>
            <Button
              variant="outline"
              className="rounded-full px-6"
              onClick={() => set({ search, page: page + 1 })}
            >
              {loadMoreLabel}
            </Button>
          </div>
        ) : null,
    };
  }
  const controls =
    count > 1 ? (
      <nav
        aria-label="Page navigation"
        className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm"
      >
        <span>
          {start + 1}–{Math.min(start + size, rows.length)} of {rows.length}
        </span>
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={!page}
            onClick={() => set({ search, page: page - 1 })}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            disabled={page + 1 >= count}
            onClick={() => set({ search, page: page + 1 })}
          >
            Next
          </Button>
        </div>
      </nav>
    ) : null;
  return { rows: rows.slice(start, start + size), controls };
}
