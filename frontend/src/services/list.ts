import type { Paginated } from "@/types/api";

/**
 * Tolerantly normalize list payloads: bare arrays, `{ items: [...] }`,
 * `{ data: [...] }` or `{ results: [...] }` all become `items`.
 */
export function toItems<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    for (const key of ["items", "results", "data", "rows"]) {
      if (Array.isArray(obj[key])) return obj[key] as T[];
    }
  }
  return [];
}

/** Build a Paginated envelope from whatever the API returned. */
export function toPaginated<T>(payload: unknown, limit: number, offset: number): Paginated<T> {
  const items = toItems<T>(payload);
  let total = items.length;
  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    if (typeof obj.total === "number") total = obj.total;
    else if (typeof obj.count === "number") total = obj.count;
    else if (typeof obj.total_count === "number") total = obj.total_count;
  }
  return { items, total, limit, offset };
}
