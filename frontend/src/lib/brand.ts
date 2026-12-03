/**
 * Single source of truth for product branding.
 * Never hard-code brand strings in components — import from here.
 */
export interface BrandConfig {
  /** Product name shown in UI, manifest and documents. */
  name: string;
  /** Short name used for the PWA manifest / home screen. */
  shortName: string;
  /** Positioning line. */
  tagline: string;
  /** Default currency for new businesses (ISO 4217). */
  defaultCurrency: string;
  /** Default IANA timezone for new businesses. */
  defaultTimezone: string;
  /** Support contact email. */
  supportEmail: string;
  /** Help center route inside the app. */
  helpRoute: string;
  privacyRoute: string;
  termsRoute: string;
  /** Optional WhatsApp number for support in international format (e.g. "2348000000000"). Empty disables the link. */
  supportWhatsapp: string;
}

export const brand: BrandConfig = {
  name: "Ledgerly",
  shortName: "Ledgerly",
  tagline: "Your business. Your records. All in one place.",
  defaultCurrency: "NGN",
  defaultTimezone: "Africa/Lagos",
  supportEmail: "support@ledgerly.app",
  helpRoute: "/help",
  privacyRoute: "/legal/privacy",
  termsRoute: "/legal/terms",
  supportWhatsapp: "",
};

/** App version shown in settings — bumped manually to trigger SW updates. */
export const APP_VERSION = "1.0.0";
