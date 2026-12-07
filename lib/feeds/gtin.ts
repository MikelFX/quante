// Product barcodes (EAN / GTIN) — pure, no imports. The platform's copy of the check that every
// store's feed generator runs (validGtin in lib/store-template/feeds.ts, store file
// lib/product-feeds.ts); __tests__/product-feeds.test.mjs keeps the two in step.

/** Spaces and dashes people type inside a barcode. */
export function gtinDigits(v: unknown): string {
  return String(v ?? '').replace(/[\s-]/g, '')
}

/** A valid GS1 barcode (GTIN-8, -12, -13 or -14, check digit verified), else null. */
export function validGtin(v: unknown): string | null {
  const s = gtinDigits(v)
  if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(s) || /^0+$/.test(s)) return null
  let sum = 0
  for (let i = 0; i < s.length - 1; i++) {
    const digit = s.charCodeAt(s.length - 2 - i) - 48
    sum += digit * (i % 2 === 0 ? 3 : 1)
  }
  return (10 - (sum % 10)) % 10 === s.charCodeAt(s.length - 1) - 48 ? s : null
}
