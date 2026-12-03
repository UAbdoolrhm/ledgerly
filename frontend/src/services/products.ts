import { apiFetch } from "./client";
import { toItems, toPaginated } from "./list";
import type { Paginated, Product, ProductCategory, ProductInput } from "@/types/api";

export interface ProductQuery {
  q?: string;
  limit?: number;
  offset?: number;
  category_id?: string;
  include_archived?: boolean;
}

/** Product endpoints (PRD §7.6). */
export const productService = {
  async list(query: ProductQuery = {}): Promise<Paginated<Product>> {
    const limit = query.limit ?? 50;
    const offset = query.offset ?? 0;
    const res = await apiFetch("/products", {
      query: {
        q: query.q,
        search: query.q,
        limit,
        offset,
        category_id: query.category_id,
        include_archived: query.include_archived ? "true" : undefined,
      },
    });
    return toPaginated<Product>(res, limit, offset);
  },

  async get(id: string): Promise<Product> {
    return apiFetch<Product>(`/products/${id}`);
  },

  async create(input: ProductInput): Promise<Product> {
    return apiFetch<Product>("/products", { method: "POST", body: input });
  },

  async update(id: string, input: Partial<ProductInput>): Promise<Product> {
    return apiFetch<Product>(`/products/${id}`, { method: "PATCH", body: input });
  },

  async archive(id: string): Promise<void> {
    await apiFetch<void>(`/products/${id}`, { method: "DELETE" });
  },
};

/** Product category endpoints (PRD §7.6). */
export const categoryService = {
  async list(): Promise<ProductCategory[]> {
    const res = await apiFetch("/product-categories");
    return toItems<ProductCategory>(res);
  },

  async create(name: string): Promise<ProductCategory> {
    return apiFetch<ProductCategory>("/product-categories", { method: "POST", body: { name } });
  },

  async rename(id: string, name: string): Promise<ProductCategory> {
    return apiFetch<ProductCategory>(`/product-categories/${id}`, {
      method: "PATCH",
      body: { name },
    });
  },
};
