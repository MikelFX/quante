// Types that Claude generates when producing store code directly.
// These are used in code_versions.files (the new approach replacing ShopManifest).

export interface StoreProduct {
  id: string
  name: string
  description: string
  price: number
  compareAtPrice?: number
  images: string[]
  slug: string
  available: boolean
  sku?: string
  tags?: string[]
  variants?: Array<{ id: string; name: string; price?: number; stock?: number; sku?: string }>
  lowStockThreshold?: number
  /** The maker's brand (product feeds; own products fall back to the store's name). */
  brand?: string
  /** EAN / GTIN barcode, digits only, check digit verified (lib/feeds/gtin.ts). */
  gtin?: string
}

export interface StoreConfig {
  brand: {
    name: string
    tagline: string
    currency: string  // ISO 4217, e.g. "CZK", "EUR"
    language: string  // ISO 639-1, e.g. "cs", "en" — drives scaffold UI strings (checkout, cart, legal pages, cookie banner) via lib/i18n.ts
    country: string   // ISO 3166-1 alpha-2, e.g. "CZ", "US" — drives address field layout, tax display, locale formatting
    logoText?: string
    logoUrl?: string
  }
  seo: { title: string; description: string }
  design: {
    colors: {
      bg: string
      text: string
      accent: string
      accentText: string
      muted: string
      surface: string
      border: string
    }
    fonts: { heading: string; body: string }
    radius: string  // CSS value e.g. "8px"
  }
  nav: Array<{ label: string; href: string }>
  footer: {
    columns: Array<{ title: string; links: Array<{ label: string; href: string }> }>
    legal: string
    socials?: Array<{ platform: string; url: string }>
  }
}

// The structured output Claude produces during generation
export interface StoreCodeOutput {
  files: Record<string, string>  // { filepath: content }
  summary: string  // 1-2 sentence description of what was generated
}

// Stored in code_versions.files
export type CodeVersionFiles = Record<string, string>
