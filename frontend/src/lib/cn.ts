/** Tiny class-name joiner (clsx-lite). */
export type ClassValue = string | number | bigint | boolean | null | undefined | ClassValue[];

export function cn(...values: ClassValue[]): string {
  const out: string[] = [];
  for (const v of values) {
    if (v === null || v === undefined || v === false || v === true) continue;
    if (typeof v === "string") {
      if (v) out.push(v);
    } else if (Array.isArray(v)) {
      const nested = cn(...v);
      if (nested) out.push(nested);
    } else if (typeof v === "number" && Number.isFinite(v)) {
      out.push(String(v));
    }
  }
  return out.join(" ");
}
