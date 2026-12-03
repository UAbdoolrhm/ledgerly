"use client";

import * as React from "react";
import { brand } from "@/lib/brand";

/** Renders "© {current year} {brand}" — year computed client-side to keep prerender pure. */
export function CopyrightYear() {
  const [year, setYear] = React.useState<number | null>(null);
  React.useEffect(() => setYear(new Date().getFullYear()), []);
  return (
    <span>
      © {year ?? ""} {brand.name}. Built for small businesses.
    </span>
  );
}
