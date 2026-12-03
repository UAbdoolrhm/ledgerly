import type { Metadata } from "next";
import { NewSaleForm } from "@/components/sales/new-sale-form";
import { PageHeader } from "@/components/shell/app-shell";

export const metadata: Metadata = { title: "New sale" };

export default function NewSalePage() {
  return (
    <div>
      <PageHeader
        title="New sale"
        description="Record what was sold, who bought it and how much they paid."
      />
      <NewSaleForm />
    </div>
  );
}
