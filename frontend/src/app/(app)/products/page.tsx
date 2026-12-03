"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Plus, Package, Pencil, AlertTriangle, Download } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { productService, categoryService } from "@/services/products";
import { reportService } from "@/services/reports";
import { unitLabel, isStandardUnit } from "@/lib/units";
import { downloadFile, toCsv } from "@/lib/filters";
import { PageHeader } from "@/components/shell/app-shell";
import { Money } from "@/components/money";
import { ProductFormDialog } from "@/components/products/product-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import type { Product } from "@/types/api";

export default function ProductsPage() {
  const { business } = useAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const currency = business?.currency_code ?? "NGN";

  const [search, setSearch] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  const [categoryId, setCategoryId] = React.useState("all");
  const [addOpen, setAddOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Product | null>(null);
  const [exporting, setExporting] = React.useState(false);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const categoriesQuery = useQuery({
    queryKey: ["product-categories"],
    queryFn: () => categoryService.list(),
    staleTime: 5 * 60_000,
  });
  const categories = categoriesQuery.data ?? [];

  const query = useQuery({
    queryKey: ["products", "list", { q: debounced, categoryId }],
    queryFn: () =>
      productService.list({
        q: debounced || undefined,
        category_id: categoryId === "all" ? undefined : categoryId,
        limit: 200,
      }),
    placeholderData: (previous) => previous,
  });

  const items = query.data?.items ?? [];

  const exportCsv = async () => {
    setExporting(true);
    try {
      const csv = await reportService.exportCsv({
        report: "products",
        format: "csv",
        q: debounced || undefined,
        category: categoryId === "all" ? undefined : categoryId,
      });
      downloadFile(`ledgerly-products-${new Date().toISOString().slice(0, 10)}.csv`, csv);
      toast({ title: "Export ready", description: "Your products CSV has been downloaded.", tone: "success" });
    } catch (error) {
      try {
        const headers = ["Product", "SKU", "Category", "Unit", "Cost", "Selling price", "Stock"];
        const rows = items.map((product) => [
          product.name,
          product.sku ?? "",
          product.category_name ?? "",
          unitLabel(product.unit),
          product.cost_price ?? "",
          product.selling_price,
          product.track_inventory ? product.stock_quantity ?? "" : "",
        ]);
        downloadFile(`ledgerly-products-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(headers, rows));
        toast({
          title: "Export ready (from this screen)",
          description: error instanceof Error ? error.message : "Server export unavailable.",
          tone: "info",
        });
      } catch {
        toast({ title: "Export failed", description: "Please try again.", tone: "error" });
      }
    } finally {
      setExporting(false);
    }
  };

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["products"] });
    void queryClient.invalidateQueries({ queryKey: ["product-categories"] });
  };

  const lowStockItems = items.filter((product) => {
    if (!product.track_inventory || product.stock_quantity == null) return false;
    return Number(product.stock_quantity) <= 3;
  });

  return (
    <div>
      <PageHeader
        title="Products"
        description="Your catalogue — prices used to fill sales faster."
        actions={
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              loading={exporting}
              onClick={() => void exportCsv()}
              icon={<Download className="h-4 w-4" aria-hidden />}
            >
              Export CSV
            </Button>
            <Button size="sm" onClick={() => setAddOpen(true)} icon={<Plus className="h-4 w-4" aria-hidden />}>
              Add product
            </Button>
          </div>
        }
      />

      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <Input
          aria-label="Search products"
          placeholder="Search name or SKU…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          leading={<Search className="h-4 w-4" aria-hidden />}
          className="sm:flex-1"
        />
        <Select
          aria-label="Filter by category"
          className="sm:w-52"
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
        >
          <option value="all">All categories</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </Select>
      </div>

      {query.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-[var(--radius-card)]" />
          ))}
        </div>
      ) : query.isError ? (
        <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
          <ErrorState
            message="Products couldn't be loaded. Check your connection and try again."
            onRetry={() => void query.refetch()}
          />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
          <EmptyState
            icon={<Package className="h-5 w-5" aria-hidden />}
            title={debounced || categoryId !== "all" ? "No matching products" : "No products yet"}
            description={
              debounced || categoryId !== "all"
                ? "Try a different search or category."
                : "Add products to fill sales in seconds — or keep using custom items."
            }
            action={
              <Button onClick={() => setAddOpen(true)} icon={<Plus className="h-4 w-4" aria-hidden />}>
                Add product
              </Button>
            }
          />
        </div>
      ) : (
        <div className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Product</TableHead>
                <TableHead>Category</TableHead>
                <TableHead className="text-right">Cost</TableHead>
                <TableHead className="text-right">Selling price</TableHead>
                <TableHead className="text-right">Stock</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((product) => {
                const stock = product.track_inventory && product.stock_quantity != null
                  ? Number(product.stock_quantity)
                  : null;
                const out = stock !== null && stock <= 0;
                return (
                  <TableRow key={product.id}>
                    <TableCell>
                      <span className="block font-medium text-[var(--text)]">{product.name}</span>
                      <span className="block text-[13px] text-[var(--text-secondary)]">
                        {product.sku ? `${product.sku} · ` : ""}
                        {isStandardUnit(product.unit) ? unitLabel(product.unit) : product.unit}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="text-[13px] text-[var(--text-secondary)]">
                        {product.category_name ?? "—"}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <Money value={product.cost_price || null} currency={currency} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Money value={product.selling_price} currency={currency} className="font-semibold" />
                    </TableCell>
                    <TableCell className="text-right">
                      <span className="amount text-sm text-[var(--text)]">
                        {stock !== null ? stock : "—"}
                      </span>
                    </TableCell>
                    <TableCell>
                      {out ? (
                        <Badge tone="error" dot>
                          Out of stock
                        </Badge>
                      ) : !product.is_active ? (
                        <Badge tone="neutral">Inactive</Badge>
                      ) : (
                        <Badge tone="success" dot>
                          {stock === null ? "Active" : "In stock"}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <button
                        type="button"
                        onClick={() => setEditing(product)}
                        aria-label={`Edit ${product.name}`}
                        className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--muted)] hover:text-[var(--text)]"
                      >
                        <Pencil className="h-4 w-4" aria-hidden />
                      </button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {lowStockItems.length > 0 && (
        <p className="mt-3 flex items-center gap-1.5 text-[13px] font-medium text-[var(--warning)]">
          <AlertTriangle className="h-4 w-4" aria-hidden />
          {lowStockItems.length} product{lowStockItems.length > 1 ? "s are" : " is"} running low on stock.
        </p>
      )}

      <ProductFormDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        categories={categories}
        onSaved={invalidate}
      />
      <ProductFormDialog
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        product={editing}
        categories={categories}
        onSaved={invalidate}
      />
    </div>
  );
}
