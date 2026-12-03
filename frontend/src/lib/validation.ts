import { z } from "zod";
import { money, toDecimal } from "./money";

const optionalMoney = z
  .string()
  .trim()
  .optional()
  .refine((v) => !v || Number.isFinite(Number(v.replace(/[^\d.-]/g, ""))), {
    message: "Enter a valid amount",
  });

/** Loose phone validation: digits, spaces, +, (), - ; 7–15 digits. */
export const phoneSchema = z
  .string()
  .trim()
  .optional()
  .refine(
    (v) => {
      if (!v) return true;
      const digits = v.replace(/\D/g, "");
      return digits.length >= 7 && digits.length <= 15;
    },
    { message: "Enter a valid phone number" },
  );

export const emailSchema = z
  .string()
  .trim()
  .min(1, "Email is required")
  .email("Enter a valid email address");

// ---------------------------------------------------------------------------
// Auth (Screen 1)
// ---------------------------------------------------------------------------

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required"),
});
export type LoginFormValues = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  full_name: z.string().trim().min(2, "Enter your full name"),
  email: emailSchema,
  password: z
    .string()
    .min(8, "Use at least 8 characters")
    .refine((v) => /[a-zA-Z]/.test(v) && /\d/.test(v), {
      message: "Include at least one letter and one number",
    }),
  phone_number: phoneSchema,
});
export type RegisterFormValues = z.infer<typeof registerSchema>;

export const forgotPasswordSchema = z.object({ email: emailSchema });
export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, "Use at least 8 characters")
      .refine((v) => /[a-zA-Z]/.test(v) && /\d/.test(v), {
        message: "Include at least one letter and one number",
      }),
    confirm: z.string(),
  })
  .refine((values) => values.password === values.confirm, {
    message: "Passwords do not match",
    path: ["confirm"],
  });
export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;

// ---------------------------------------------------------------------------
// Onboarding (Screen 2) — optional fields skippable
// ---------------------------------------------------------------------------

export const onboardingSchema = z.object({
  name: z.string().trim().min(2, "Business name is required"),
  business_type: z.string().trim().min(1, "Choose a business type"),
  owner_display_name: z.string().trim().optional(),
  phone_number: phoneSchema,
  email: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), { message: "Enter a valid email" }),
  address: z.string().trim().optional(),
  currency_code: z.string().length(3),
  timezone: z.string().min(1),
});
export type OnboardingFormValues = z.infer<typeof onboardingSchema>;

// ---------------------------------------------------------------------------
// New Sale (Screen 4) — the most important screen
// ---------------------------------------------------------------------------

export const saleItemSchema = z
  .object({
    product_id: z.string().optional(),
    /** "product" picks an existing product; "custom" types a name. */
    source: z.enum(["product", "custom"]),
    product_name: z.string().optional(),
    custom_name: z.string().optional(),
    quantity: z.string().trim().min(1, "Quantity is required"),
    unit: z.string().min(1, "Unit is required"),
    unit_price: z.string().trim().min(1, "Unit price is required"),
    discount: z.string().optional(),
  })
  .superRefine((item, ctx) => {
    const qty = toDecimal(item.quantity);
    if (!qty.gt(0)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["quantity"], message: "Quantity must be greater than zero" });
    }
    const price = toDecimal(item.unit_price);
    if (price.isNegative()) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["unit_price"], message: "Unit price cannot be negative" });
    }
    if (item.discount) {
      const discount = toDecimal(item.discount);
      if (discount.isNegative()) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["discount"], message: "Discount cannot be negative" });
      }
      if (discount.gt(0) && price.gt(0) && qty.gt(0) && discount.gt(price.times(qty))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["discount"],
          message: "Discount cannot exceed the line total",
        });
      }
    }
    const name = item.source === "custom" ? item.custom_name : item.product_name;
    if (!name || !name.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: item.source === "custom" ? ["custom_name"] : ["product_name"],
        message: item.source === "custom" ? "Enter an item name" : "Choose a product",
      });
    }
  });
export type SaleItemFormValues = z.infer<typeof saleItemSchema>;

export const newSaleSchema = z
  .object({
    sale_date: z.string().min(1, "Date is required"),
    customer_mode: z.enum(["existing", "walk_in", "new"]),
    customer_id: z.string().optional(),
    new_customer_name: z.string().optional(),
    new_customer_phone: phoneSchema,
    items: z.array(saleItemSchema).min(1, "Add at least one item"),
    order_discount: optionalMoney,
    amount_paid: optionalMoney,
    payment_method: z.string().optional(),
    payment_reference: z.string().trim().optional(),
    delivery_required: z.boolean(),
    delivery_address: z.string().optional(),
    delivery_expected_date: z.string().optional(),
    notes: z.string().trim().optional(),
  })
  .superRefine((values, ctx) => {
    if (values.customer_mode === "existing" && !values.customer_id) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["customer_id"], message: "Select a customer" });
    }
    if (values.customer_mode === "new" && !values.new_customer_name?.trim()) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["new_customer_name"], message: "Enter the customer's name" });
    }

    const subtotal = values.items.reduce((sum, item) => {
      const gross = toDecimal(item.quantity).times(toDecimal(item.unit_price));
      const discount = item.discount ? money(item.discount) : money(0);
      const net = gross.minus(discount);
      return sum.plus(net.isNegative() ? money(0) : net);
    }, money(0));

    const total = (() => {
      const orderDiscount = values.order_discount ? money(values.order_discount) : money(0);
      const after = subtotal.minus(orderDiscount);
      return after.isNegative() ? money(0) : money(after);
    })();

    const paid = values.amount_paid ? money(values.amount_paid) : money(0);
    if (paid.isNegative()) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["amount_paid"], message: "Amount paid cannot be negative" });
    }
    if (paid.gt(total)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["amount_paid"],
        message: "Amount paid cannot exceed the amount due",
      });
    }
    if (paid.gt(0) && !values.payment_method) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["payment_method"],
        message: "Choose a payment method",
      });
    }
    if (values.delivery_required && !values.delivery_address?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["delivery_address"],
        message: "Delivery address is required",
      });
    }
  });
export type NewSaleFormValues = z.infer<typeof newSaleSchema>;

// ---------------------------------------------------------------------------
// Record payment (Screen 9)
// ---------------------------------------------------------------------------

export const recordPaymentSchema = z
  .object({
    amount: z.string().trim().min(1, "Enter an amount"),
    payment_method: z.string().min(1, "Choose a payment method"),
    payment_reference: z.string().trim().optional(),
    payment_date: z.string().optional(),
    notes: z.string().trim().optional(),
  })
  .superRefine((values, ctx) => {
    const amount = toDecimal(values.amount);
    if (!amount.gt(0)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["amount"], message: "Payment must be greater than zero" });
    }
    if (amount.isNegative()) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["amount"], message: "Amount cannot be negative" });
    }
  });
export type RecordPaymentFormValues = z.infer<typeof recordPaymentSchema>;

/** Validate a payment against the remaining balance (≤ balance, PRD Journey C). */
export function paymentExceedsBalance(amountInput: string, balance: string): boolean {
  return toDecimal(amountInput).gt(toDecimal(balance));
}

// ---------------------------------------------------------------------------
// Customers / Products (Screens 7–8)
// ---------------------------------------------------------------------------

export const customerSchema = z.object({
  full_name: z.string().trim().min(2, "Name is required"),
  phone_number: phoneSchema,
  email: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), { message: "Enter a valid email" }),
  address: z.string().trim().optional(),
  notes: z.string().trim().optional(),
});
export type CustomerFormValues = z.infer<typeof customerSchema>;

export const productSchema = z.object({
  name: z.string().trim().min(2, "Product name is required"),
  category_id: z.string().optional(),
  description: z.string().trim().optional(),
  sku: z.string().trim().optional(),
  selling_price: z.string().trim().min(1, "Selling price is required"),
  cost_price: z.string().trim().optional(),
  unit: z.string().min(1, "Choose a unit"),
  stock_quantity: z.string().trim().optional(),
  track_inventory: z.boolean(),
  is_active: z.boolean(),
});
export type ProductFormValues = z.infer<typeof productSchema>;

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export const changePasswordSchema = z
  .object({
    current_password: z.string().min(1, "Current password is required"),
    new_password: z
      .string()
      .min(8, "Use at least 8 characters")
      .refine((v) => /[a-zA-Z]/.test(v) && /\d/.test(v), {
        message: "Include at least one letter and one number",
      }),
    confirm: z.string(),
  })
  .refine((v) => v.new_password === v.confirm, {
    message: "Passwords do not match",
    path: ["confirm"],
  });
export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;

export const voidSaleSchema = z.object({
  reason: z.string().trim().min(5, "Give a reason (at least 5 characters)"),
});
export type VoidSaleFormValues = z.infer<typeof voidSaleSchema>;
