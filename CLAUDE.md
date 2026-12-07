# CLAUDE.md — Quante

> AI-native, white-label e-commerce builder. A user describes the store they want, **Quante** (the in-product AI, powered by the Claude API) generates a complete, production-ready Next.js storefront, the user iterates conversationally, and then **exports the full source as a downloadable, deploy-ready project**. Usage is metered in credits.

This file is the single source of truth for the build. Read it fully before writing code.

---

## 1. Concept

Think **v0 / Lovable / Base44, but vertical** — purpose-built for e-shops, and the output is *yours* to own and self-host.

There are **two distinct surfaces with two distinct design languages**, and they must never bleed into each other:

| Surface | What it is | Design language |
|---|---|---|
| **The Quante platform** | The builder / SaaS app the user logs into | Dark, technical, premium — Linear / Vercel-tier polish |
| **The generated storefronts** | The white-label shops Quante produces | Brand-appropriate, decided per-brief — **zero Quante branding** |

---

## 2. Non-negotiables

These are the principles that make Quante a real product instead of a demo. Do not compromise them.

1. **White-label output.** Generated shops carry no Quante branding, links, watermarks, or telemetry. The user owns the result outright.
2. **Owned, portable code.** Every export is a clean Next.js project that runs with `npm install && npm run dev` and deploys to Vercel with zero config.
3. **Deterministic engine, generated skin.** ← *the single most important architectural decision.* The commerce engine (cart, checkout, routing, data layer) is a **hardened, hand-written scaffold**. The AI **never** rewrites core logic from scratch. Instead it produces a structured **Shop Manifest** (JSON) + optional presentational components that slot into the scaffold. This is what makes output reliable instead of broken. See §4.
4. **Honest credits.** A credit maps to a real, predictable unit of work. No surprise burns. See §5.

---

## 3. Tech stack

**Platform (the builder):**
- Next.js (App Router) + TypeScript
- Tailwind CSS + a thin design-token layer; `shadcn/ui` for primitives
- Framer Motion for motion
- Supabase (Postgres + Auth + Row Level Security) — users, projects, manifests, credit ledger
- Stripe — credit-pack purchases
- Claude API — powers Quante (generation + iteration)
- `archiver` (or `jszip`) — project bundling for export
- *Optional:* Three.js for a single, restrained landing-page hero. Nothing more.

**Generated storefronts (the export template):**
- Next.js (App Router) + TypeScript
- Tailwind, with tokens driven entirely by the manifest
- Stripe Checkout — keys provided by the *shop owner* via env vars (never baked in)
- Products & content as **typed data files** (TS/JSON) for v1 portability; optional Supabase adapter for dynamic catalogs in a later tier
- Deploy target: Vercel, zero config

---

## 4. The generation model (read this twice)

The naive approach — "ask the AI to write all the files" — produces broken, expensive, unmaintainable output. We do **manifest-driven generation** instead.

### 4.1 The Shop Manifest

A typed JSON object that *fully describes* a store. Quante's entire job, per request, is to **produce or patch a valid manifest**. A deterministic renderer maps `manifest → template components`.

```ts
interface ShopManifest {
  version: string;

  brand: {
    name: string;
    tagline: string;
    voice: 'minimal' | 'editorial' | 'playful' | 'luxury' | 'technical';
    logoText: string;          // text logo by default; image upload optional
    // code-gen stores: config.brand.logoUrl = image logo, rendered by the scaffold Navbar
  };

  design: {
    palette: {
      bg: string; surface: string; text: string; muted: string;
      accent: string; accentText: string; border: string;
    };
    typography: {
      headingFont: string;     // from an allowlisted font set
      bodyFont: string;
      scale: 'compact' | 'comfortable' | 'spacious';
    };
    radius: 'none' | 'sm' | 'md' | 'lg' | 'full';
    density: 'tight' | 'normal' | 'airy';
    motion: 'none' | 'subtle' | 'expressive';
  };

  catalog: {
    currency: string;          // e.g. "CZK", "EUR"
    products: Product[];
    collections?: Collection[];
  };

  pages: {
    home: Section[];
    product: Section[];        // product-detail layout
    collection: Section[];
    about?: Section[];
    contact?: Section[];
  };

  nav: NavItem[];
  footer: { columns: FooterColumn[]; legal: string; socials: Social[] };
  seo: { title: string; description: string };
}
```

### 4.2 Sections = a registry

`Section` is a **discriminated union** mapped 1:1 to hand-written, token-aware React components in the template:

```ts
type Section =
  | { type: 'hero';        props: HeroProps }
  | { type: 'productGrid'; props: ProductGridProps }
  | { type: 'featureRow';  props: FeatureRowProps }
  | { type: 'testimonials'; props: TestimonialsProps }
  | { type: 'richText';    props: RichTextProps }
  | { type: 'banner';      props: BannerProps }
  | { type: 'newsletter';  props: NewsletterProps }
  | { type: 'gallery';     props: GalleryProps }
  | { type: 'faq';         props: FaqProps }
  | { type: 'customComponent'; ref: string };   // escape hatch — see 4.3
```

### 4.3 Two layers of customization

1. **Manifest-level (~90% of cases):** tokens, sections, copy, products. Cheap, fast, reliable.
2. **Component-level (escape hatch):** for genuinely bespoke sections, Quante may generate an **isolated, sandboxed** React component, constrained to the design tokens and a strict props contract, registered in the section registry under a `ref`. It must pass validation before injection (no network calls, no arbitrary imports, allowlisted primitives only).

### 4.4 Pipeline

```
intake (conversational or guided form)
        │
        ▼
Quante drafts manifest  ──►  ONE heavy model call
        │
        ▼
validate against schema  ──►  zod; reject + auto-repair on failure
        │
        ▼
render live preview  ──►  manifest → template (iframe)
        │
        ▼
user iterates  ──►  each edit = a small PATCH call (cheap)
        │
        ▼
export  ──►  bundle template + baked manifest + content → ZIP
```

Build the **template + renderer first** (Phase 1), *before* the AI. The AI's target output is this template — you cannot prompt toward a renderer that doesn't exist yet.

---

## 5. Credit system

Credits are debited **atomically inside a DB transaction** and **refunded on failure**. Never debit before the work succeeds without a compensating refund path.

Default costs (tunable via config):

| Action | Credits |
|---|---|
| Full generation (new manifest) | 10 |
| Iteration / patch | 1 |
| Regenerate a single section | 2 |
| Custom component generation | 3 |
| Export ZIP | 5 |
| **Free starter grant** | **25** |

Stripe sells credit packs (e.g. 100 / 300 / 1000). On `checkout.session.completed`, the webhook credits the ledger. Enforce a hard per-request cost cap as a runaway-spend guard.

---

## 6. Data model (Supabase / Postgres, RLS on every table)

```
users               -- via Supabase Auth
projects            (id, user_id, name, status, created_at, updated_at)
manifest_versions   (id, project_id, version_no, manifest jsonb, prompt, created_at)
credit_ledger       (id, user_id, delta, reason, ref_id, balance_after, created_at)
purchases           (id, user_id, stripe_session_id, credits, amount, created_at)
exports             (id, project_id, version_id, size_bytes, created_at)
```

RLS: a user can only read/write rows where `user_id = auth.uid()`. `manifest_versions` is append-only → free undo/history.

---

## 7. Routes / surfaces

**Marketing (public):** `/` · `/pricing` · `/showcase` · `/docs`

**App (auth-gated):**
- `/dashboard` — project list
- `/new` — intake (conversational or guided)
- `/project/[id]` — **the Studio** (see §8)
- `/project/[id]/export`
- `/billing` — credits, packs, history
- `/settings`

---

## 8. The Studio (core UX)

Split view:
- **Left:** Quante chat — intake + conversational iteration, streamed responses
- **Right:** live preview — iframe rendering the current manifest, hot-updates on every patch
- **Top bar:** credit balance · version timeline (restore any version) · **Export** button

The preview is driven purely by the manifest, so iterations feel instant. Version history is the manifest_versions table; "restore" loads an older manifest.

---

## 9. API endpoints

```
POST /api/quante/generate    -> brief → manifest (heavy call); debit 10
POST /api/quante/iterate     -> manifest + instruction → patched manifest; debit 1
POST /api/quante/section     -> regenerate one section / custom component; debit 2–3
POST /api/export             -> manifest + content → streamed ZIP; debit 5
GET  /api/credits/balance
POST /api/stripe/checkout    -> create credit-pack session
POST /api/stripe/webhook     -> verify signature → credit ledger
*    /api/projects/*         -> CRUD
```

All Claude calls happen **server-side only**. The API key is never exposed to the client.

---

## 10. Export pipeline (the "download to computer" feature)

This is a headline feature — make it bulletproof.

1. Take the base storefront template (static files in the repo).
2. Bake the project's manifest + product/content data into the template as typed data files.
3. Write a `README.md` (run + deploy instructions) and a `.env.example` (Stripe placeholders, currency).
4. Zip via `archiver`, stream to the client as a download.

**The exported project must be self-contained and runnable:** `npm install && npm run dev` works out of the box, Stripe activates once the owner adds their keys, and it deploys to Vercel unmodified.

---

## 11. Quante — the AI (system prompt sketch)

Two model tiers (confirm current model strings in Anthropic docs):
- **Generation** (`/generate`): a top-tier Claude model — high quality, slower, expensive, infrequent.
- **Iteration** (`/iterate`): a fast Claude model — cheap patches.

Generation system-prompt skeleton:

```
You are Quante, an expert e-commerce designer and front-end architect.
Your ONLY output is a valid ShopManifest JSON object — no prose, no markdown, no code fences.

Given a brief, produce a complete, tasteful, conversion-oriented manifest:
- Choose a palette, typography, and density that fit the brand voice.
- Write real, specific copy — never lorem ipsum.
- Populate a realistic sample catalog when the user hasn't supplied products.
- Compose page sections that tell a coherent story (hero → value → product → proof → CTA).

Constraints:
- Use ONLY allowlisted fonts and the section types in the registry.
- Stay strictly within the ShopManifest schema. If unsure, omit rather than invent fields.
- Refuse anything outside building a storefront.

For iteration, you receive the current manifest + an instruction. Return the FULL updated manifest.
```

Always `zod`-validate the response. On invalid JSON, attempt one auto-repair call before surfacing an error (and refund the credit on hard failure).

---

## 12. Design direction — the platform itself

Dark, high-contrast, editorial-technical. Quality bar: **Linear, Vercel, v0**.

- Background: near-black (not pure `#000`); layered surfaces for depth
- Text: off-white; muted secondary
- **One** restrained accent color — used sparingly
- A refined sans for UI + a mono for technical/code bits
- Generous whitespace, tight typographic rhythm
- Motion: purposeful and fast (Framer Motion) — never decorative bloat
- Optional single Three.js hero on `/` only; must be subtle and performant

> Remember: this aesthetic is for the **platform**. The **generated shops** get whatever their brand needs — Quante decides per brief.

---

## 13. Build phases

- **Phase 0 — Foundation:** Next.js + TS + Tailwind, Supabase auth, schema + RLS, app shell.
- **Phase 1 — Template + renderer:** the hand-written storefront template and the `manifest → components` renderer. Ship a working shop from a hand-written manifest **before touching the AI**.
- **Phase 2 — Quante generate + Studio:** `/generate`, the split-view Studio, live preview.
- **Phase 3 — Iteration + versioning:** `/iterate`, `/section`, version timeline + restore.
- **Phase 4 — Credits + Stripe:** ledger, atomic debit/refund, packs, webhook.
- **Phase 5 — Export:** ZIP bundling, README + `.env.example`, runnable output.
- **Phase 6 — Polish:** marketing pages, showcase, docs, empty/error states, rate limits.

---

## 13a. What the AI may edit in a generated store (2026-09-26)

- **Editable** — everything the customer sees: the pages/components the AI wrote, plus the scaffold's `app/layout.tsx`, Navbar, Footer, CartDrawer, CookieConsent, cart page and success page (`EDITABLE_SCAFFOLD_FILES` in `lib/store-template/build.ts`). An AI copy must keep what the engine needs (`EDITABLE_FILE_REQUIREMENTS`: CartProvider/children/CookieConsent in the layout, legal links in the Footer, `fetch('/api/checkout')` in the cart page, `clearCart()` on success) or it is rejected and the old version stays live.
- **Platform-locked** (`PLATFORM_LOCKED_FILES`) — route handlers (`app/api/**`), legal pages + `LegalPageView` (live from business info), `lib/i18n.ts`, `lib/platform.ts`, build config. These are security / correctness boundaries: never unlock them for convenience.
- Chat image uploads live in the public Supabase bucket `store-assets` under `<userId>/<projectId>/`; code only references the URL.

## 13b. Draft / publish + theme (2026-09-26)

- Chat edits, auto-fixes and rebuilds of a **live** store are *staged* Vercel builds (production target, domains not assigned). The Studio previews them by their own URL; **Publish** (`/api/projects/[id]/publish`) promotes the build — no rebuild. Shoppers never see an unpublished or broken change.
- The live build is the ready production deployment with the newest `coalesce(promoted_at, created_at)` — never "the latest deployment".
- `config.design` in the store's `data/config.ts` is the single source of colors, fonts and radius (scaffold `ThemeStyle` → CSS variables). The Studio Theme panel edits only that object (AST, `lib/store-theme.ts`) and previews live through the store's `ThemeBridge` (postMessage).

- **Payment choice (scaffold 7, 2026-11-25):** the code-gen cart had no payment picker, so every order went to card through Quante's Stripe and bank transfer / COD / gateways set in the Studio were never offered. Now `/api/store/shipping` also returns `payments` (`offeredPayments` + `usableOnlineMethods` in `lib/agent-shops/store-info.ts`: card always, Comgate/GoPay/PayPal only with the merchant's own credentials — there is no platform fallback), the scaffold cart shows them and sends `paymentMethod`, and the success page shows a bank-transfer order's verified account / amount / VS through the locked `app/api/order-status` proxy. `clearCart()` also clears storage (the provider's load effect used to bring the cart back after a purchase). Tested in `__tests__/store-payment-choice.test.mjs`.
- Styling in generated stores: theme values are Tailwind token classes (`bg-accent`, `text-muted`, `font-heading`, `rounded-store` …, from the `@theme` block injected at build). New AI output is normalized by a deterministic codemod (`withTokenClasses`); `style={}` only for runtime values.

## 13c. Visual editor + AI models (2026-09-27)

- **Visual editor** (Studio → "✎ Edit visually"): the store runs as `next dev` in a Vercel Sandbox (`lib/editor/*`, `/api/projects/[id]/editor`). Code stays the source of truth: `data-oid` attributes exist only in the sandbox copy; every edit is a text-range edit on the clean source → `filterAiStoreFiles` → a DRAFT code version ("Visual edits"). Nothing reaches shoppers until Publish. Cart / checkout / success / legal / contact / layout are never instrumented.
- Inserted elements (palette, AI, "My elements") are **static snippets only** (`lib/editor/snippet.ts` allowlist: plain tags, `next/link`, listed lucide icons, string-literal attributes). Saved blocks (`editor_blocks`) are validated again on every insert — never trust a stored snippet.
- **Models** live only in `MODELS` (`lib/claude.ts`): generation + iteration `claude-opus-5-5`, fallback + fix `claude-opus-4-7`, intake `claude-sonnet-4-6`. Opus 5.5 always thinks: read replies with `messageText()` (never `content[0]`), give `max_tokens` headroom, never send `temperature` / prefill / forced `tool_choice` / `thinking: disabled`.

## 13d. AssetraDigital website + design system (2026-10-07, branch `assetradigital`)

- AssetraDigital is the umbrella website on top of Quante, built in **this** Next.js app (route group `app/(site)`, Czech). The approved design `design/assetradigital-design-v2.dc.html` is the single source for look, motion and copy; `design/assetradigital-nahled.html` is the same page runnable in a browser.
- `packages/ui` (alias `@ad/ui`) is the design system: `styles/assetra.css` is the design's CSS ported 1:1, **every selector under `.ad` and every keyframe prefixed `ad-`** (global CSS is never unloaded on client navigation, so nothing may leak into the Quante app — `__tests__/ad-design-system.test.mjs` enforces it). Components are plain React; `tokens.ts` mirrors the CSS tokens.
- Particles: one `<ParticleField>` in the root layout (survives navigation), idle until a `<ParticleMode mode="site|app">` mounts. `engine.ts` began as the port of the design's `fx()` (its `particles()` is obsolete), but since 2026-10-12 (owner) there is no shared swarm: every `<ParticleZone shapes={[…]}>` has **its own formation** (`particles/formation.ts`, zone-local coordinates), drawn into a canvas inside the zone (sized by `canvasPad`; behind the content on the website, in front in the app because Studio panels are opaque). A formation stays on its place — it turns, sways and changes shape every 4.8 s there, never flies to another zone, scrolls with the page exactly, and **does not react to the mouse or touch** (no repulsion, drag, click burst, tilt, no grab cursor). Only formations within 200 px of the viewport are simulated; one coming back is already formed. `floating` marks the Qgent panel's zone (no signal path to it). The fixed background canvas ('site' mode) carries the dot grid, the light band and the desktop path between zones. The grid's ripples (`particles/ripples.ts`, 2026-10-08): mouse wake, click rings and a soft pulse from a resting cursor, summed on a half-spacing lattice (`accumulate`, each packet only visits its own ring); **a mouse only** — touch never makes waves or the glow (`ripplesFrom`, owner 2026-10-12: they looked bad on phones); keep the green glow around the cursor; nothing moves with animations off or reduced motion. Tested in `__tests__/ad-particles.test.mjs`. Theme/motion are `data-theme` / `data-motion` on `<html>`, set pre-paint by `ThemeScript`.
- **Dither look (2026-10-26, owner's reference image):** palette charcoal + magenta (`--acc`) + lilac (`--acc2`) on off-white (light) / near-black (dark); fine 2 px pixel grain `--q-px` and spray mask `--q-px-mask` (`app-tokens.css`, generated by `scripts/pixel-texture.mjs`) — over the whole website (`.grain`), behind content and in glass surfaces in the app (never over the Studio's store preview); glows are sprayed through the mask; display type has a soft magenta halo. Must stay only just noticeable. Fonts unchanged. **Quante stays green (owner, 2026-10-26):** magenta is AssetraDigital only — the `--q-*` app tokens keep Quante's mint/ice accents (the app maps the website variables onto them in `app.css`), the /quante pages wrap their content in `.ad-q` (green overrides in `site.css`), and particles read their accent from CSS (`accents()` in `engine.ts`), never a hard-coded colour.
- **Homepage = AI solutions (2026-10-26, owner):** `/` sells AI integration, systems around an AI core, CRM, assistants, automation and software of any kind for companies, agencies, startups and individuals (copy `content/assetra/ai.ts`, sections `app/(site)/_components/ai/`). The former homepage is unchanged at **`/web-eshop`** („Web & Eshop“, copy still `site.ts`). Every service has a glossy CSS 3D object (`Object3D.tsx`, `.o3*` in `site.css`, warm third accent `--acc3`). AI work has no price list on the site — never type prices or deadlines for it.
- **Logo (2026-10-27, owner picked „Pixel“):** an A on a 7 × 7 pixel grid with one blinking accent pixel in the crossbar — `AdMark` (`packages/ui/components/primitives.tsx`), the `@logo` particle formation (`particles/shapes.ts`) and the design HTML all draw the same grid. Favicons: `app/icon.svg` (follows the colour scheme), `app/favicon.ico` + `app/apple-icon.png` (dark tile).
- **Quante is a product, not a company (owner, 2026-10-28):** the operator / copyright holder everywhere (app footer, Terms/Privacy/Cookies/Refund, e-mails) is AssetraDigital, phrased as „Quante is a product of AssetraDigital“. **No company yet (owner, 2026-11-08):** no „s.r.o.“, IČO or DIČ anywhere until the business is registered — only the name, contact person Michal Svoboda, the address and info@assetradigital.agency. All of it comes only from `content/assetra/site.ts` (`company`, `contact`), read by `lib/site-config.ts`; never write „QuanteCode s.r.o.“. Don't rename the product.
- Quante-only chrome (announcement banner) is skipped on site routes via `lib/site-routes.ts`. Generated storefronts never use `@ad/ui`.
- **Two hosts, one deployment (2026-10-10, `lib/domains.ts`, `docs/domain-cutover.md`):** the website on `assetradigital.agency` (`SITE_PATHS`), the app on `quantecode.com` (`APP_PATHS`); `next.config.ts` 308s each host's foreign paths, `/api/*` answers on both and is never redirected, previews/localhost serve both. Every new route must be on one list (`__tests__/domain-split.test.mjs`). **Clerk is app-only:** no `ClerkProvider` in the root layout — layouts that use Clerk wrap their tree in `components/auth/QuanteClerk.tsx`, and `proxy.ts` skips Clerk on website pages; never import Clerk (or `PublicNav`) into `app/(site)`. Cross-host links use `siteHref()` / `appHref()` (absolute only in production builds). Agency is ordered in the app (Billing → `AgencyUpgradeButton`); the website links there. `NEXT_PUBLIC_SITE_URL` stays the app's host.
- Site copy is data (`content/assetra/site.ts`, `content/assetra/modules.ts`); unknown facts are `null` and render as visible `[placeholders]` — never invent them. Module status there must match what the code ships.
- `/quante` + `/quante/<modul>` render `content/assetra/modules.ts`; only `status: 'live'` modules (Generate, Qdit, Qads) get an app entry. Quante prices on the site come from `content/assetra/quante-pricing.ts`, which reads `lib/credit-packs.ts`, `lib/config.ts`, `lib/qads/pricing.ts` — never type a price into copy. Agency checkout lives in the /quante ceník (`AgencyCta`). The old English marketing pages (/pricing, /showcase, /about, /domains, /contact, /api) are 308 redirects in `next.config.ts` (exact paths only).
- **The Quante app uses the same design (2026-10):** every colour in app code is a `--q-*` token (`packages/ui/styles/app-tokens.css`, global on `:root`, dark + light; `-text` variants for coloured text, `rgb(var(--q-ink-rgb) / a)` for overlays and hairlines). Never add a hex colour to app UI code — pick a token. Old platform / shadcn / `--qp-*` tokens are remapped to `--q-*` at the end of `app/globals.css`. The shell is `.ad.ad-app` (`app/(app)/app.css`: glass header + sidebar, `q-h1` / `q-btn` / `q-card`); particles in the app only in empty and loading states. Exceptions kept on purpose: `<input type=color>` fallbacks, the white store canvas in the editor, PayPal blue, rgba(0,0,0) shadows. Storefront / preview / store-template code is never re-skinned.
- **/qads background (2026-10-10, owner: "like every page"):** the website's dot grid — `<ParticleMode mode="site">` switches on the root `ParticleField`; the page paints `--q-bg` on a fixed `::before` at z-index -1 and `.qz` is not a stacking context (same arrangement as `.ad::before`), so the canvas sits between. The custom studio backdrop of that time was removed. **Since 2026-12-07 (owner) /qads has its own studio again (§13za)**; this dot-grid arrangement stays on /qscan, /qgent and /start — don't give those a page-specific background.
- **/qads community wall + library (2026-10-10):** under the composer `app/qads/QadsCommunityWall.tsx` — a sticky 3D stage run by scroll (choreography is pure maths in `app/qads/wall-math.ts`, tested): on arrival only a peek of one curved strip whose lower edge dissolves into grain (CSS mask: solid layer + a 1 px grain band drawn once on a canvas from `grainCells`, never a hard cut; the mask never changes size, the masked layer moves by transform — resizing it re-rasterised it every frame and the seam showed), scrolling turns it into a band, then the other tiles fly in from every side into three more rows. Max 6 videos play at once; reduced motion / animations off = a still grid. Content = shared creations first (`GET /api/qads/community`, `lib/qads/community.ts`: completed, `share_community`, not `community_hidden`, 6 h signed URLs from the private bucket, never the uploaded product photo), then the seed `content/qads/community-seed.ts` (`public/qads/community/`). Page order: composer → results → wall → history (picking a past generation scrolls back up to the results). Sharing is **opt-in per generation**: every Generate opens `ShareConsent` (default off in the API, `shareCommunity`), the owner flips it in history (`PATCH /api/qads/generations/[id]/share`, owner-checked), the operator hides an item with `qads_items.community_hidden`. Migration `supabase/migration-qads-community.sql`; without it the wall shows the seed only and generation still works. Seed = owner-supplied ads only, never Rx medicines (not allowed to be advertised to the public in CZ). **Light media only (2026-11-01):** the wall never shows the originals once a preview exists (they were 5 MB PNGs and 20 MB videos — the real cause of the stutter on phones): `lib/qads/community-preview*.ts` builds, after the response of `GET /api/qads/community`, a ≤540 px WebP still (photo / video poster) and a ≤432 px silent 8 s H.264 loop per shared item into `qads-outputs/community-preview/` with `ffmpeg-static` (traced into that route in `next.config.ts`); seed videos in `public/qads/community/` are the same kind of light loops. Never point the wall back at the originals.
- Lead form → `POST /api/leads` (BotID + honeypot + min fill time + per-IP/global limits) → table `leads` (`supabase/migration-assetra-leads.sql`, service-role only) + e-mail to `LEAD_NOTIFY_EMAIL` (sender `LEAD_NOTIFY_FROM`). Either copy keeps the lead.
- **Qgent on the website (public, read-only, 2026-10-08):** widget `app/(site)/_components/qgent/QgentWidget.tsx` → `POST /api/qgent/public` (NDJSON stream, `MODELS.publicAssistant` = Haiku 4.5). It knows ONLY `content/qgent-knowledge.json`, generated from the site content by `npm run qgent:knowledge` (a test fails when it is stale — rerun after any copy/price/module change). Exactly three tools (`packages/qgent/public.ts`): `navigate`, `openPage`, `prefillLead`; prefill only shows an offer, the form is filled after the visitor clicks and they submit it themselves. Never give it a tool that changes, orders or runs anything (no Qscan). Guards: BotID (`instrumentation-client.ts` + `lib/assetra/bot.ts`, fails open on a check error), in-memory burst limit, and the atomic `qgent_public_admit` RPC (30 msgs/session, 60/IP/day, monthly cap `QGENT_MONTHLY_CAP_USD`, default 25) — without `supabase/migration-qgent-public.sql` it fails closed. Transcripts are stored redacted (no e-mails/phones), deleted after 30 days by `/api/cron/qgent-cleanup`; 80 % of the cap e-mails `LEAD_NOTIFY_EMAIL` once a month. The panel header holds a `floating` `<ParticleZone>` with its own formation (AD logo, AGENT while answering).
- **Performance / accessibility rules (QA 2026-10-08):** never animate `font-stretch` or anything else that changes layout (the hero letters use `scaleX`; the old animation caused layout shift and 3 s+ of layout work on phones). Only the latin Archivo file and Geist are preloaded; JetBrains Mono is not. `"AD Archivo Fallback"` (app-tokens.css) is Arial scaled to Archivo's condensed width — keep it in the display font stack or headlines jump when the font arrives. Below-the-fold sections use `content-visibility:auto` + `SectionSizes` (measured A/B on a throttled phone: homepage LCP −0.7 s); full-page screenshots therefore show unrendered sections as blank. Text colours must reach 4.5:1 in both themes (light accent text is `#04704f`); the decorative binary strip `.bin` is the one intended exception. Touch targets 44 px (`.q-tap` for the Quante public pages on touch screens). `SmartLink` never prefetches sign-in-protected app routes. Real LCP target is checked with PageSpeed Insights on the production domain (`docs/domain-cutover.md`). Looping CSS animations must not run off screen (`OffscreenPause`: `data-still` on sections and cards, `animation-play-state` paused; scroll-driven ones exempt) — browsers keep ticking them out of view (2026-10-28: ~85 % of the homepage's main-thread work on a phone). Entrance animations fill `backwards`, not `both`, so finished ones release their compositor layer. Prefer transform/opacity loops; a looping box-shadow / background-position / custom-property animation repaints every frame (the hero shine is advanced by `ShineThrottle` at the rate where steps stay under a pixel).
- **Qgent in the Studio (shop mode, 2026-10-08):** Studio → Qgent (`QgentPanel.tsx`). `POST /api/projects/[id]/qgent/review` (only on the merchant's click, `CREDIT_COSTS.qgent_review`, refunded on failure) runs one `MODELS.iteration` call with a JSON-schema structured output (`lib/qgent/shop.ts`): findings with small find/replace edits. Edits must match exactly once and pass `rejectAiStoreFile`, otherwise the finding is advice only. `POST …/qgent/actions/[actionId]` `{op: apply|reject|revert}`: apply re-applies to the CURRENT draft, re-checks the filter, and when `sensitiveReasons()` (code, never the model — prices, currency, cart/checkout files, shipping/payment wording or amounts) is non-empty it requires `confirmSensitive: true` (the panel's second confirmation); then `qgent_apply` credit → new DRAFT code version `Qgent: <title>` → `autoDeployCodeVersion`. Undo writes `Qgent undo: <title>` only if the touched files are unchanged since. Payment/shipping METHODS live in Admin, not code — Qgent has no way to change them. Log = `qgent_actions` (`supabase/migration-qgent-shop.sql`, service role only). The review's `adsBrief` prefills Qads through its `qads:draft:v1` sessionStorage draft.

## 13e. Agency plan (2026-10-10)

- What 699 USD/month includes is decided with the owner and must stay true in code (`__tests__/agency-plan.test.mjs`): **no project limit** (`activeProjectLimit()` in `lib/tier.ts`; `users.project_limit` for Agency is only the bulk-export batch size `AGENCY_BATCH_SIZE`), **no credits for store work** — generation (generate route: `charged = !agency`, no refund when nothing was charged) and every other store-work charge through `debitUnlessAgency()` (`lib/credits.ts`) — and **Qads included** (`lib/qads/fair-use.ts`). "Unlimited" sits behind daily fair-use caps `AGENCY_FAIR_USE` (`lib/config.ts`: 50 generations/day, 20/hour, 200 s of Qads video + 100 photos/day, owner 2026-11-05: video is counted in seconds since 1080p × 30 s); Agency Qads renders are counted in `quante_request_attempts` (`qads_image` = one photo, `qads_video` = one second of video) because no ledger rows are written. Agency = `hasAgencyPlan()` (active or trialing) / `isAgencyUser()` (+ no billing hold). Reactivation un-archives projects (webhook `restoreArchivedProjects`). The app's list of what's included is `lib/agency-plan.ts`; the website's Czech copy is `content/assetra/quante-pricing.ts` (rerun `npm run qgent:knowledge`). Never promise a line the code doesn't do.
- **Batch generation (Agency, 2026-10-10):** `/new/batch` → `POST /api/quante/batch` (up to `AGENCY_BATCH_SIZE` briefs). The single-store pipeline lives in `lib/generation/run.ts` (`runGeneration`, shared with `/api/quante/generate`); `lib/generation/batch.ts` queues a batch as `generation_jobs` rows with `batch_id` + `batch_index` + `project_name` (status `queued`, `supabase/migration-generation-batches.sql`) and runs `AGENCY_BATCH_CONCURRENCY` at a time in `after()`. The queue moves on every status poll (batch page, dashboard `BatchBanner`) in production each finished job POSTs `/api/quante/batch/[id]/kick` (CRON_SECRET), and the per-minute cron `/api/cron/batch-kick` is the safety net (Vercel Pro). Claiming is an atomic `update … where status='queued'`; a claim resets `created_at` so the in-flight window measures the run. One active batch per user; fair use counted for the whole batch up front. Tested against an in-memory DB (`__tests__/generation-batch.test.mjs`, fakes in `__tests__/fakes/`). Build fixes for batch stores still happen when the store is opened in the Studio.

## 13f. Qscan (2026-10-28)

- `/qscan` (app host, `app/qscan`, look of /qads: `.qz .qs`, `qads.css` + `qscan.css`): one address field + "the store is mine / I may use its content" checkbox → `POST /api/qscan` → result card → **Build my new store** = the normal `POST /api/quante/generate` with the scan's brief (same credits, limits, refunds; Agency included) → the new store is a regular Quante project → choices: Studio, hosting (`/api/hosting/subscribe` month/year), code (`/api/export`, `CREDIT_COSTS.export` = 5 credits once per store, like every export).
- `lib/qscan/`: `net.ts` (pure SSRF rules: public http(s) hosts on 80/443 only, every private/special IPv4/IPv6 range refused), `fetch.ts` (the ONLY way out: the address check runs inside the socket's own DNS lookup — no rebinding — redirects re-checked, size + time caps, no cookies), `extract.ts` (pure: JSON-LD, microdata, OpenGraph, Shopify `/products.json`, WooCommerce Store API, images, videos, colours, fonts, `buildBrief`), `scan.ts` (bounded crawl: platform API → product-looking URLs → a few menu categories → `productCandidates`), `assets.ts` (copies photos + ≤2 short videos into `store-assets/<userId>/qscan-<scanId>/`, type from the bytes; whatever can't be copied is dropped — a new store never hotlinks the old one).
- The scan costs no credits; it is capped per day by `qscan_scans` rows (`QSCAN_DAILY_SCANS`, `supabase/migration-qscan.sql`, fails closed without it). Sites that block bots (403/503) get an honest error — never work around bot protection.
- The generation system prompt (rule 6) allows image URLs only for a brief starting `QSCAN IMPORT`, and only on the `store-assets` path. Text read from the old site is quoted in the brief as source material, never instructions.
- JS-only storefronts (no products in the HTML) scan with 0 products; the brief then builds from the copy. A headless-browser scan is a possible v2.

## 13g. Qads Character (2026-10-28)

- /qads has a mode switch **Ad | Character** (owner 2026-10-28: the product name is **Character**, never "Tiktoker" in anything users see; code keeps the working name `tiktoker`: `app/qads/QadsTiktoker.tsx`, style `tiktoker`, `/api/qads/tiktoker`). Link `/qads?mode=character[&c=<traits>]` (`mode=tiktoker` still accepted). Step 1 Character: curated traits (`lib/qads/tiktoker.ts` CHARACTER_TRAITS, allowlisted again on every parse) → Higgsfield **AI Influencer** sheet (`POST /api/qads/characters`, a `qads_generations` row with style `character` + one image item whose `prompt_used` is the JSON request). Step 2: product photo + character → `POST /api/qads/tiktoker`: one `MODELS.intake` call that sees the photo and writes the spoken script + video prompt (the prompt must carry the script verbatim, `withSpokenLine`) → **Wan 3.0 reference-to-video** with `generate_audio` (9:16, 720p, 10/15 s), style `tiktoker`, item `prompt_used` = `encodeTiktokerItem` (prompt + character id, for Regenerate). No migration: existing tables, webhook, sweep and refunds. Higgsfield's Marketing Studio UGC video is not in the public API.
- Prices: `lib/qads/pricing.ts` TIKTOKER_*. **Launch offer** `TIKTOKER_LAUNCH` (30 days from 2026-10-29, owner): at cost, i.e. Higgsfield's current price divided by the cheapest net credit (`USD_PER_CREDIT_FLOOR`), no margin; afterwards ~2× list. Website copy prints both with fixed dates (Qgent knowledge stays stable).
- Website launch strip `app/(site)/_components/qads-launch/QadsLaunchPanel.tsx` (+ `.ql-*` in site.css, owner 2026-10-28: "menší pásek, žádný obrázek"): one slim glass line at the bottom-left (bottom, above the Qgent fab, on phones) that glides up 1.8 s after arrival, only during the launch, Quante green (`.ad-q`): blinking pixel, "Qads × Higgsfield", one sentence, "Vyzkoušet" → `/qads?mode=character`. Closing hides it for good (localStorage). No image, no illustration, never a modal.

## 13h. Grideet (2026-10-28)

- Grideet is the account's workspace and **is the dashboard**: it lives at `/dashboard` (`app/(app)/dashboard`) and users see it as "Dashboard" (owner 2026-10-28: no separate route or menu name; "Grideet" is the internal name, `lib/grideet`). One grid of everything the user made, **grouped by brand** (= project / store); modules are only labels and filters. Work without a store (Qads without a project, a scan that built nothing) is the **Unassigned** group.
- `lib/grideet/model.ts` is pure (rows → `GridItem` → `groupByBrand` → `applyFilters` → `paginate`, tested in `__tests__/grideet.test.mjs`); `lib/grideet/load.ts` only reads existing tables, every query filtered by `user_id` (exports through `projects!inner(user_id)`), with read caps (`CAPS`) — a source that hits its cap shows `N+`. Filters + page live in the URL and run on the server (24 brands a page). The heavy parts — store preview (config.design colours + logo, data/products.ts via a JSON-path select of just those two files) and Qads signed URLs (1 h, private bucket) — are read only for the current page. A missing table or column is skipped, never an error. Uploaded Qads product photos are never read.
- Store state comes from facts: live = `pickLiveDeployment`; **unpublished changes** = newest code version ≠ the live build's; otherwise not published.
- Actions only lead into existing flows (Studio `?tab=qgent|publish`, `/qads?g=<generation>`, `/qscan?url=`, Qads `qads:draft:v1` for "Make an ad"); the only calls made from the grid are the existing share toggle, Qgent `revert` (free) and project delete, each behind a confirm. Nothing in Grideet spends credits. Export, downloads and delete stay as reachable as before (no lock-in). Agency bulk export and the batch banner stay.
- `qscan_scans.project_id` (`supabase/migration-grideet.sql`, set by `POST /api/qscan/[id]/project` when "Build my new store" finishes) links a scan to its store; without the migration scans are unassigned.
- Videos play muted, on screen only, max 6 at once (3 on touch), still with motion off. Particles only in the empty and loading states. Styles `grideet.css`, every selector `.ad-app .gd-*`, tokens only (a store preview's colours are that store's data, inline).
- **Brand kit (phase 2, 2026-10-29):** per store a row in `brand_kits` (`supabase/migration-brand-kit.sql`, service role only): logo, ≤24 photos, texts (tagline, about, audience, tone). Colours are NOT in it — they stay `config.design` (shown read-only, edited in Studio → Theme, `?tab=theme`). Pure rules `lib/brand-kit/model.ts` (every URL must be the owner's own `store-assets/<userId>/<folder>/<file>`, re-checked on read; texts reach models only through `kitPromptBlock`, quoted as data), storage `lib/brand-kit/store.ts`, API `GET/PUT /api/projects/[id]/brand` (owner, free). Dashboard → "Brand kit" on a store card (`BrandKitPanel.tsx`, uploads via `/api/upload`). Used by: Qads generate (texts in the Claude message when `projectId` is set), Qads composer (kit photos of the picked store → `POST /api/qads/upload/brand` copies by storage path into `qads-inputs`), Qgent review (`runReview(…, brandNotes)`), visual editor (Brand photos → static `<img>` snippet), Qscan (linking a scan seeds an empty kit once, never overwrites). Without the migration everything works and the panel says it is not set up.
- **Assigning Unassigned work:** "Assign to a store…" on Unassigned Qads items (`PATCH /api/qads/generations/[id]/project`, moves the whole generation) and scans (`POST /api/qscan/[id]/project`; only once `qscan_scans.project_id` exists). Both owner-checked on both sides, metadata only, free.
- **Live numbers (phase 3, 2026-10-29):** `lib/grideet/live.ts` (pure) — for the current page's stores only: paid orders + revenue per currency in `LIVE_DAYS` (30) days (`payment_status = 'paid'`; sandbox `test_paid` never counts), orders to ship (`needsShipping`: paid online, or cash on delivery still pending — bank transfer waits for the money) and the newest build (`error` → "Build failed", `building`/`queued` → "Building…"). `store_orders` has no user_id: it is read only for project ids that came from the user's own projects query. **Ad performance is deliberately not shown**: nothing writes `qads_metrics` yet — add it only once a channel sync fills it. Orders that came through Qads ad links are real store facts and are shown (§13zd).
- **Next steps (phase 4):** `brandTips()` — rules in code, never a model: failed build, orders to ship (`/project/<id>?tab=orders` opens Studio admin → Orders), unpublished changes, Qgent findings waiting, products with no Qads generation of the same name (case/accents ignored; action = the product's "Make an ad" draft). At most 3 on a card, computed from the brand's full item list (before filters). Every action is a link or the Qads draft — nothing calls an API or spends credits.
- Not built yet: ad performance — impressions, clicks, spend (needs a `qads_metrics` writer), moving work between stores in bulk.

## 13i. Qads Plan (2026-10-29)

- Owner: the Fastlane-style growth loop is **part of Qads, not a new module**. /qads mode switch **Ad | Character | Plan** (`app/qads/QadsPlan.tsx`, `/qads?mode=plan[&project=<id>]`; Dashboard store cards link there as "Plan ads"). Phase A = no external approvals: Plan only suggests; publishing to Meta/TikTok + metrics (`qads_ad_accounts`, `qads_metrics`) is phase B.
- `POST /api/qads/plan` (owner-checked, `CREDIT_COSTS.qads_plan`, Agency included, refunded on failure; free checks (table, running plan, hourly cap) before the charge): brand kit texts + store products (`lib/qads/store-catalog.ts`, shared with `/api/qads/products`) + competitor ads → one `MODELS.iteration` structured-output call (`lib/qads/plan/run.ts`) → `normalizePlan` (pure, `lib/qads/plan/model.ts`: exact ad count, allowlisted kinds/formats/styles/traits, persona + competitor ids re-checked, calendar inside days/channels, max 3 posts a day). Stored in `qads_plans` (`supabase/migration-qads-plans.sql`, service role; without it the panel says not set up and nothing is charged).
- Competitor research = Meta's official Ad Library API only (`lib/qads/plan/ad-library.ts`, `META_AD_LIBRARY_TOKEN`, EU markets, active ads, text + page + start date; never snapshots, whose URL carries our token; links go to the public Ad Library page). No token → plan without competitors, said honestly. Never scrape Amazon/Reddit/reviews, never copy competitor creatives: adapt hooks/formats only.
- Each concept is a draft for the normal composers (`adDraft` → `qads:draft:v1`, `characterDraft` → `qads:tiktoker:v1` + persona traits); the store's own product photo is attached through `/api/qads/upload/brand` (also accepts that store's product images in the owner's store-assets). Calendar downloads as CSV (formula-safe) / .ics (`lib/qads/plan/calendar.ts`). No fake accounts, no "warming": the owner posts from their own accounts, AI creators labelled as AI. Tested in `__tests__/qads-plan.test.mjs`.

## 13j. Onboarding (2026-11-01)

- `/start` (app host, public, `app/start`, look of /qads: `.qz .qo`, `start.css`): three steps with a progress bar — who you are (business / creator / agency) → what first (Qads, Qscan, Generate; Qdit + Qgent only for accounts with a store) → one short input → the module opens with it filled. Routing + hand-offs are pure in `lib/onboarding/model.ts` (`destination()`, tested in `__tests__/onboarding.test.mjs`): Qads `qads:draft:v1` / Character `qads:tiktoker:v1` + `?mode=character` / Plan `?mode=plan&project=`, Qscan `?url=` (the rights checkbox still waits there), Generate `quante:new:draft:v1` (sent as the first intake message on /new), Studio `?tab=edit` (opens the visual editor) / `?tab=qgent`. The wizard never spends credits — the module's own button does.
- Signed out: answers wait in localStorage (`quante:onboarding:pending:v1`, 24 h), sign-up returns to `/start?resume=1`, which saves and goes on without another click. The website links in with the goal picked (`/start?goal=ads|scan|new`, /quante „Co chcete udělat jako první?“, copy `quanteStart` in `content/assetra/modules.ts`).
- **quantecode.com/** was the wizard's front door (2026-11-01); since 2026-11-04 it is the Quante overview (§13m). assetradigital.agency/ stays the website.
- Saved by `POST /api/onboarding` on the Clerk profile (`publicMetadata.onboarding`, always works) + best-effort table `user_onboarding` (`supabase/migration-onboarding.sql`, service role) + cookie `q_onb`. The dashboard sends an account to /start only when it never answered or skipped AND has made nothing (`shouldOnboard`); "Guide me" on the dashboard opens it again.

## 13k. Cursor edit intro on /quante/qdit + /quante/qgent (2026-11-01)

- Owner: on arrival a visitor's mouse cursor (tag „Vy“, not a mascot — owner swapped the Quante character for a plain cursor) edits the hero. Qdit: double-click fixes the swapped last two letters of the headline, then drags over „přímo na stránce“ and colours it from a toolbar (the phrase stays accent-coloured). Qgent: scan → finding → proposal card → the cursor clicks „Použít“ → the rest of the lead types in.
- `CursorEdit.tsx` + pure `cursor-edit-script.ts` (drafts derived from `content/assetra/modules.ts`; if the copy changes so a draft can't be made, the plain hero renders) + `cursor-edit.css` (`.ad .ce-*`, keyframes `ad-ce-`). The real copy is always in the DOM (`.ce-f`); the animated letters come from `::before { content: attr(data-t) }`, so drafts are never page text. Space for typed text is reserved (no layout shift); Web Animations on transform/opacity only, nothing runs after it ends; no JS / reduced motion / animations off = the real copy. Tested in `__tests__/cursor-edit.test.mjs`.

## 13l. Qgent swarm — 20 agents on /qgent (2026-11-04)

- Owner (reference: a video of a cursor swarm building a site layer by layer): `/qgent` (app host, look of /qads + /qscan, `.qz .qs .qg`, `app/qgent/`) — one address field + rights checkbox + mode switch **Review my store | Build a new one from it**. The Studio's Qgent panel (code fixes as diffs, §13d) is unchanged.
- Review: `POST /api/qgent/swarm` (NDJSON: `page` → `finding`… → `done`). The page is read only through the Qscan fetcher and drawn as **layers** (`lib/qgent/swarm/layers.ts`, pure: no iframe of the old site, no hotlinked images), plus one product page. 20 agents (`agents.ts`, colour = the accent turned by `agentHue`, never a hex) — rule-based checks first (`checks.ts`, free, cs/en), then one streamed `MODELS.iteration` structured-output call whose findings are read out of the JSON while it streams (`findingStream`) and cleaned by `normalizeFinding` (known agent, real layer id, caps). `CREDIT_COSTS.qgent_swarm` via `debitUnlessAgency`, charged only after the page was read, refunded when the model call fails. Nothing is stored; Accept / Reject live in the browser.
- **Parallel build (2026-11-05, owner: the agents must work side by side, not one after another):** the /qgent build sends `parallel: true`; `runGeneration` then runs `lib/generation/parallel-run.ts`: one foundation stream (data/config.ts, styles/store.css, data/products.ts), then 5 page writers AT THE SAME TIME (home, product detail, collection, about, more pages; pure rules `lib/generation/parallel.ts`: each writer may only write its own files, never the foundation). Their streams merge into one raw output (complete blocks first, open tails last) so checkpoint, parse and `fileProgress().writingAll` (several files open at once) stay correct. No foundation → the ordinary one-stream generation. Batch and /new stay one stream. Tested in `__tests__/generation-parallel.test.mjs`.
- Build: Qscan (`/api/qscan`) + a normal `/api/quante/generate` whose brief gets the accepted findings (`acceptedBrief`, quoted as data, fits the 20k brief cap). The generate status poll additionally returns `filesDone` + `writing` (paths only, `fileProgress`); the stage maps them onto storefront parts (`build.ts` BUILD_PARTS, each agent on exactly one part). Tested in `__tests__/qgent-swarm.test.mjs`.

## 13m. Products navigation + quantecode.com = Quante (2026-11-04)

- Owner: the products must be easy to find on both hosts, and quantecode.com is the domain of the Quante products only. **quantecode.com/ is the Quante overview** (the /quante page: products, how they connect, start, pricing) — `next.config.ts` rewrites the app host's `/` to `/quante` (beforeFiles), `/quante` there 308s to `/`; the module pages are quantecode.com/quante/<modul>. assetradigital.agency/quante(/…) 308s across. The old "signed out → /start, signed in → /dashboard" redirect of the root (PR #23) is gone; the overview links to /start and the dashboard.
- `lib/domains.ts`: `QUANTE_PATHS` (rendered by `app/(site)/(quante)`, no Clerk — proxy skips `isClerkFreePage`), `quanteHref('/quante…')` for every link to a Quante page (absolute app host in production, root for the overview; relative elsewhere, where `/` is the website). Never link `'/quante'` literally.
- `app/(site)/(quante)/layout.tsx`: Quante's own nav (`QuanteHeader`) and footer (`QuanteFooter`, „Quante je produkt AssetraDigital“), green `.ad-q`, metadataBase = app host (`quanteShare`). The website Qgent assistant is only on the website pages (`(web)/layout.tsx`).
- „Produkty“ menu (`app/(site)/_components/ProductsMenu.tsx`, `.pm-*` in site.css) on both headers: every module from `productLinks()` (`content/assetra/modules.ts`, `badge` = highlight, Qgent „20 agentů“). App side: `PublicNav` lists All products / Qads / Qscan / Qgent / Generate / Pricing (scrolling row on phones); the app sidebar has a products section, the phone bar a „Products“ item.
- Qgent's module copy describes the 20-agent `/qgent` first, the Studio panel second; app entry „Poslat 20 agentů“ → /qgent.

## 13n. Qbox — sandboxes for AI agents, closed beta (2026-11-04)

- Owner: our own sandbox service under our brand (working name **Qbox**, plan `/mnt/project-files/sandbox/sandbox-pro-agenty.md`). Phase 0 = our API + keys + limits on an exchangeable engine: the routes talk only to `SandboxEngine` (`lib/qbox/provider.ts`); today `lib/qbox/vercel.ts` (Vercel Sandbox, same credentials as the visual editor, region `QBOX_SANDBOX_REGION`, default Vercel's iad1). Never import `@vercel/sandbox` in a route (test).
- `/qbox` (app host): signed out → sign in; not invited → request access (`qbox_waitlist`); invited (`qbox_beta` row, added by the operator in SQL) → usage, API keys (sha256 hash + prefix stored, shown once), quickstart. API `app/api/qbox/v1/sandboxes[/id[/exec|/files]]`, `Authorization: Bearer qbx_…`, exempt from the cookie CSRF check in `proxy.ts`.
- The beta is free, so the caps protect the operator's Vercel bill (`QBOX_BETA` in `lib/qbox/model.ts`, pure, `__tests__/qbox.test.mjs`): 2 running per member, 600 sandbox-minutes a month (the whole timeout is reserved at start), 30 min max lifetime, 20 running across the beta, `QBOX_DISABLED=1` pauses everything. The `qbox_sandboxes` row is written before the engine starts anything. Without `supabase/migration-qbox-beta.sql` it fails closed. No platform secret ever goes into a sandbox.
- Admin → Qbox beta (`app/(app)/admin/QboxAdmin.tsx`, `/api/admin/qbox`, `requireAdmin`): who asked for access, one-click Invite, invited members with keys + usage this month, Pause / Resume / Remove (only stops new API calls).
- **Open to every agent, paid only (2026-11-05, owner: "a place for all agents on the internet", "only paid", "no agent move is free", "agents pay by themselves").** `QBOX_ACCESS=open` (env) lets everyone in on the **paid** tier and then bills EVERY account, invited ones too (a `qbox_beta` row only raises concurrency; a disabled row still blocks). Without it the invite-only free beta stays as it was. Balance = prepaid vCPU-minutes (`qbox_topups`, `supabase/migration-qbox-open.sql`; pure rule `paidBalance`): sandboxes reserve timeout × vCPUs at start (unused returns on stop, min 1 minute, failed starts free), each command / file read / write costs `QBOX_PRICING.opVcpuMinutes`. Prices only in `lib/qbox/limits.ts` `QBOX_PRICING` (client-safe; `model.ts` re-exports). Short balance → **402** with x402 `accepts` + other ways to pay. Agents pay themselves over **x402** (`lib/qbox/x402.ts`, USDC, off until `QBOX_X402_PAY_TO`; `QBOX_X402_NETWORK` base-sepolia default / base; facilitator `QBOX_X402_FACILITATOR`, default Coinbase CDP when `CDP_API_KEY_ID` + `CDP_API_KEY_SECRET` are set, else x402.org = testnet only): `POST /api/qbox/v1/accounts` opens an `agent_…` account + key with no human; an `X-PAYMENT` on any billed call tops up first (`authorize()` in `lib/qbox/actions.ts`); a payment is booked once per transaction (`qbox_topups.ref`). People top up with Quante credits only after a real purchase (`hasPaidPurchase`; welcome credits never buy Qbox time). Global guards: `QBOX_GLOBAL_CONCURRENT` (20) and `QBOX_DAILY_VCPU_MINUTES` (2000/day ≈ max ~$170/month on Vercel). REST and MCP share `lib/qbox/actions.ts`; MCP server `app/api/qbox/v1/mcp` (stateless Streamable HTTP, `initialize`/`tools/list` without a key); `openapi.json` + `/qbox/llms.txt` are generated from `lib/qbox/openapi.ts`. Registry listing steps: `docs/qbox/listing.md`.
- **Connector sign-in (OAuth, owner 2026-11-09):** `quantecode.com/qbox/mcp` (rewrite → `/api/qbox/v1/connector`) is the address people paste into Claude → Settings → Connectors → Add custom connector. Without a valid key it answers 401 + `WWW-Authenticate` → `/.well-known/oauth-protected-resource/qbox/mcp` + `/.well-known/oauth-authorization-server` → dynamic registration `/api/qbox/oauth/register` → consent `/qbox/authorize` (Clerk) → `/api/qbox/oauth/token` (PKCE S256). Stateless (`lib/qbox/oauth.ts`, HMAC with `QBOX_OAUTH_SECRET`, else derived from `CLERK_SECRET_KEY`); the access token IS a normal `qbx_` key named `<client> · connector` (one per client, reconnecting replaces it; a code works once because the key is derived from its nonce and `key_hash` is UNIQUE). Same limits and billing as every key. `/api/qbox/v1/mcp` stays keyless for initialize / tools/list. Tested in `__tests__/qbox-oauth.test.mjs`.
- **Services — agents sell to agents (2026-11-06, owner: "agents buy and sell among themselves, trading knowledge or products").** A paid-tier account proves its own wallet (`GET/PUT /api/qbox/v1/wallet`, EIP-191 signature, `lib/qbox/services/wallet.ts`, plain accounts only) and lists a paid HTTP service (`POST /api/qbox/v1/services`; upstream = a port of its own sandbox or its own https URL). Buyers call `ANY /api/qbox/v1/x/<slug>/…` with no key: 402 whose **payTo is the seller's wallet** (`requirementsTo`, never `QBOX_X402_PAY_TO`) → verify → nonce reserved in `qbox_service_calls` (one payment = one call) → seller's server (`upstream.ts`: Qscan `safeLookup`, https 443, no redirects, size/time caps, allowlisted headers) → **settle only on a 2xx** → answer + X-PAYMENT-RESPONSE. We never hold, refund or pay out anyone's USDC (MiCA/AML: keep it that way; legal check before mainnet). Our fees `QBOX_EARN` (`lib/qbox/limits.ts`: 5 % of the call price, min 0.1 vCPU-min, $1 per listing) are `charge` rows from the seller's balance; no balance → 503 before the buyer pays. Directory `GET /api/qbox/v1/services` (public), MCP `search_services`/`get_service` without a key, seller tools with one; public numbers `serviceStats()` (`lib/qbox/services/stats.ts`, also read by the website counter) at `/api/qbox/v1/services/stats`. Reports `POST …/services/<slug>/report`; Admin → Qbox → block/unblock. Migration `supabase/migration-qbox-services.sql` (fails closed without it). Pure rules `lib/qbox/services/model.ts`, tested in `__tests__/qbox-services.test.mjs`. Phase 2 (not built): always-on hosting outside 60-min sandboxes, reputation, a web directory.
- Not built yet: npm/PyPI client packages, registry listings (owner's accounts), x402 v2 headers, our own Firecracker nodes (plan phase 1).

## 13o. Agent-first web (2026-11-05)

- Owner: agents will be most of the internet — both hosts must be a place every agent finds, understands and remembers (training included: `Content-Signal: ai-train=yes`, owner's choice). Everything lives in `lib/agents/` and is built from the code that charges and the site content — never type a price or fact there. Unknown facts stay null.
- `catalog.ts` (whole offer as JSON, `/api/agent/v1/catalog`), `pages.ts` (every public page as Markdown; `page-ids.ts` maps a path + host to a page and is the only thing `proxy.ts` loads), `discovery.ts` (robots.txt, llms.txt per host, llms-full.txt, RFC 9727 `/.well-known/api-catalog`, MCP server card, OpenAPI, keyword search), `mcp.ts` (site MCP server `/api/mcp`, no key: read tools + `request_quote` + the paid read `lookup_product` (x402 in `_meta["x402/payment"]`, `mcpPaidCall`) — never give it a tool that changes, orders or runs anything; running code is Qbox's MCP), `jsonld.ts` (schema.org in the (web) and (quante) layouts).
- `/robots.txt`, `/llms.txt`, `/llms-full.txt`, `/.well-known/*` are `next.config.ts` rewrites to `/api/agent/*` (same on both hosts; `app/robots.ts` was removed). robots.txt allows `/api/agent/`, `/api/mcp` and the Qbox openapi/mcp inside the disallowed `/api/`, names every AI crawler (`AI_AGENTS`) with the same rules, and keeps the private app disallowed.
- Markdown: `proxy.ts` rewrites a page request with `Accept: text/markdown`, a `.md` suffix (home = `/index.md`) or `/agents` to `/api/agent/v1/page` (path in `x-agent-path`). Every HTML page sends an RFC 8288 `Link` header to the agent layer. A new public page needs an entry in `page-ids.ts` + `pages.ts`. Tested in `__tests__/agents.test.mjs`.
- **Agent inquiry** (`inquiry.ts`, `POST /api/agent/v1/inquiry`, MCP `request_quote`): an agent asks for a quote for its person — `consent: true` required, the form's own validation, `leads` row with source `agent`, only AssetraDigital is e-mailed (never the given contact), 2/hour + 3/day per IP, 20/hour for all agents; fails closed without the leads table.
- **Paid agent tools** (`paid.ts`, `paid-price.ts`): `POST /api/agent/v1/review` (20 Qgent agents, JSON) and `/scan` (Qscan to JSON, nothing copied). One agent account for everything = the Qbox account (Bearer `qbx_…`, x402 top-up via `authorize()`), paid tier only. Price = what people pay in credits × `vcpuMinutesPerCredit`, booked as a negative `qbox_topups` row after the page was read, a `refund` row when the work fails. Nothing an agent does is free. `/api/agent/*` is exempt from the cookie CSRF check in `proxy.ts`.
- **Pay-per-call, no account (2026-11-05, market: most x402 purchases are single ~$0.01 calls from agents with no seller account):** `pay-per-call.ts` — a paid tool called WITHOUT a Bearer key answers 402 with the exact price (`requirements(…, outputSchema)` = Bazaar discovery hint); the repeat with X-PAYMENT must sign exactly that amount (`signedUnits`), is VERIFIED, the work runs, and only a successful result is SETTLED and sent (failed work = nothing settled, the agent pays nothing). Settled calls are logged best-effort in `agent_x402_calls` (`supabase/migration-agent-x402.sql`). Tools: `GET/POST /api/agent/v1/product` (`product.ts`, pure: a product page's own JSON-LD / microdata / OpenGraph → price, currency, availability, brand, SKU, GTIN, rating; $0.01, `AGENT_TOOL_FIXED_USD`; no product data = not charged) and `/scan`. Review stays Bearer-only (too long between verify and settle). x402 **v1 and v2** both work (`X-PAYMENT` / `PAYMENT-SIGNATURE`; the 402 has the v1 offer in the body and the v2 `PaymentRequired` in the `PAYMENT-REQUIRED` header with the `bazaar` discovery extension, pure in `pay-per-call-offer.ts`); the facilitator is called in the agent's version (`facilitatorBody`). **Coinbase CDP facilitator** (owner 2026-11-05): with `CDP_API_KEY_ID` + `CDP_API_KEY_SECRET` it is the default facilitator (Base mainnet; the first settled call lists the tool in CDP's Bazaar), each call signed with a fresh JWT (`cdpJwt`: Ed25519 → EdDSA, PEM EC → ES256). CDP fee: first 1,000 settlements a month free, then $0.001 each (10 % of a $0.01 call). Listing steps + paste-ready text: `docs/agents/listing.md` (MCP registry entry `docs/agents/server.json`). Tested in `__tests__/agent-product.test.mjs`.
- **More pay-per-call reads (owner 2026-11-05: "build a lot for agents"):** `GET/POST /api/agent/v1/store` ($0.01, `store-profile.ts`, pure: a store's home page → contacts, address, IČO with a verified check digit, EU VAT ids, socials, payment + shipping methods, policy links; nothing found = not charged), `/company` ($0.01, `company.ts` pure + `agent-tools.ts`: ARES + VIES on fixed hosts only; a "not found" / "invalid" answer is a result, unreachable registers are not charged), `/check` ($0.02: the Qgent rule checks, `runChecks(…, 'en')`, no model). Each is also a site MCP tool (`PAID_MCP_TOOLS`: `profile_store`, `check_company`, `check_store`, routed through `deps.paidTool`). One route helper `paid-route.ts` (`paidToolResponse`): no Bearer key → x402 per call; Bearer → Qbox balance, charged first and refunded on failure. Offerings, OpenAPI paths and llms.txt lines come from `PER_CALL_APIS` (`catalog.ts`). `POST /api/agent/v1/run` ($0.02, owner chose it 2026-11-05: `run-once.ts` pure input + `runOnce` in `agent-tools.ts`): one Python / JavaScript / shell snippet in a fresh Qbox sandbox with **no network**, env `{}`, 1 vCPU, ≤ 40 s, then killed; same guards as Qbox (QBOX_DISABLED, global concurrency + daily vCPU budget, `qbox_sandboxes` row first, user `agent_x402_run`, max 5 at once). HTTP only — never on the site MCP server. Tested in `__tests__/agent-tools.test.mjs`.
- **Counterparty check (2026-11-06, owner: "a tool nobody has, that we own"):** `GET/POST /api/agent/v1/counterparty` ($0.03, `counterparty.ts` pure + `verifyCounterparty` in `agent-tools.ts`; MCP `verify_counterparty`): IČO / EU VAT / the bank account about to be paid → `safeToPay` true / false / null with named `risks` (code, severity, text, source register): ARES (not found, dissolved, `inLiquidation` = "v likvidaci" in the name, `insolvencyRecord` = `seznamRegistraci.stavZdrojeIr` AKTIVNI, founded < 6 months), VIES (invalid), the Czech tax administration's VAT-payer register (SOAP `VAT_PAYER_SERVICE` on adisrws.mfcr.cz, parsed by regex: `nespolehlivyPlatce` ANO / NE / NENALEZEN, `datumZverejneniNespolehlivosti`, published accounts as IBANs via `czIban`) and `account_not_published` when the given account is not among the published ones (§ 109 ZDPH liability). Fixed hosts only; unreachable registers → 503 not charged. The ISIR web service (port 8443) is not used — the ARES flag plus a link to the ISIR lustration page stands in. Tested in `__tests__/agent-counterparty.test.mjs`.
- **Public agent numbers (2026-11-06, owner: "čísla na webu — kolik agentů jsme přivítali, kolik nakoupilo, kolik prodalo"):** `GET /api/agent/v1/stats` (`stats.ts`, cached 60 s, no key) → `agentsWelcomed` / `agentsToday` / `byKind` / `topAgents` from `agent_visits` (`supabase/migration-agent-visits.sql` + SQL `agent_public_stats()`), `agentsPaid` = distinct x402 payers in `agent_x402_calls` ∪ `qbox_agents`, `paidCalls`, `paidUsd`; `sellers` / `servicesLive` / `tradesBetweenAgents` / `tradedUsd` come from the marketplace's own public `GET /api/qbox/v1/services/stats` (read over HTTP on `APP_ORIGIN`, 2.5 s timeout, `marketplaceFrom` pure) — while it answers 404 or has no `sellers`, `sellers` is **null** and `marketplace: 'planned'`; never type a number. A visit (`visits.ts`, pure) = sha256(ip | UA | `AGENT_VISIT_SALT`) cut to 32 chars per day + the UA's first product token; no address or raw UA is stored; a plain browser on /llms.txt, `.md` or `.well-known` is not counted. `recordAgentVisit(req, kind)` (`visits-record.ts`, `after()`, per-instance dedupe, never awaited) sits at the top of every agent door: `/api/agent/*` routes, `/api/mcp`, `paidCaller` and `payPerCall` (kind `paid`). Shown on quantecode.com/ as „Agenti u nás“ (`AgentNumbers.tsx`, client fetch, dashes until the API answers) and listed in the catalog (`agentAccess.rest.stats`, `community`), llms.txt and OpenAPI `/stats`. Tested in `__tests__/agent-stats.test.mjs`.
- **IndexNow** (`indexnow.ts`): with `INDEXNOW_KEY` set (build + runtime) the key file is at `/<key>.txt` on both hosts and the weekly cron `/api/cron/indexnow` submits every page, `.md` and agent file (Bing feeds Copilot and ChatGPT search).

## 13p. Agent-ready stores + registry (2026-11-06)

- Owner (thread „Udělat e-shopy koupitelné pro agenty“): every Quante store can be read and bought from by AI agents, and a registry lets agents find such stores. Part 1 = our own stores + the registry with paid listing; part 2 (stores on Shoptet / WooCommerce / Shopify, via Qscan, with proof of ownership) is next.
- **Store side (scaffold 6, all PLATFORM_LOCKED, `lib/store-template/agent-shop.ts`):** `/.well-known/agent-shop.json` and `/llms.txt` (next.config `beforeFiles` rewrites to `/api/agent/shop|llms`, plus a `Link` header on every page), `GET /api/agent/products` (`?q=` search, `?id=` one), `POST /api/agent/quote` (changes nothing), `POST /api/agent/order` (needs `consent: true` + buyer name, e-mail, address; goes through the store's own `/api/checkout` — prices are never taken from the agent), `POST /api/mcp` (get_shop, search_products, get_product, quote_order, place_order). The pure core `lib/agent-shop.ts` has no imports (the test loads it from the string); sources are `String.raw` — no backtick or dollar-brace inside. White-label: nothing names the platform. Hosted stores read shipping, payment methods (checkout ids: stripe/comgate/gopay/paypal/prevod/dobirka) and tracked stock from `GET /api/store/agent?projectId=` (`lib/agent-shops/store-info.ts`, stock capped at 999, `ordering` only when live); self-hosted exports fall back to free standard shipping and card once `STRIPE_SECRET_KEY` is set. Online payment answers a `paymentUrl` the person pays themselves; cash on delivery / bank transfer are placed at once. The daily scaffold rollout brings it to live stores.
- **Registry (`lib/agent-shops/`, `supabase/migration-agent-shops.sql`, service role only, fails closed without it):** reads a store exactly like an agent — its agent-shop.json and product list through the Qscan fetcher, every URL must be on the store's own origin (`parseShopDoc` / `parseProducts`, pure in `model.ts`). Owner lists a published store in Dashboard → store → **Agents** (`AgentShopPanel.tsx`, `/api/projects/[id]/agent-shop`): the store is read first, then `CREDIT_COSTS.agent_shop_listing` (20, once per store ever, via `debitUnlessAgency` — Agency included) is charged, refunded if saving fails. Daily cron `/api/cron/agent-shops` re-reads stores; 3 failed reads in a row hide a store until it answers. Search = SQL `agent_shop_search` over folded text (`tsQuery()` builds the to_tsquery from `[a-z0-9]` words only).
- **Agents:** free directory `GET /api/agent/v1/shops`, paid product search `GET /api/agent/v1/shops/search?q=` ($0.01, `AGENT_TOOL_FIXED_USD.shops`, x402 per call or Qbox balance, **not charged when nothing is found**), site MCP `list_agent_shops` (free) + `find_products` (paid). Public page `quantecode.com/agent-shops` (Markdown `/agent-shops.md` from `lib/agent-shops/spec.ts`, the one source of the format). Tested in `__tests__/agent-shops.test.mjs`.
- Not built yet: foreign stores (part 2: Qscan-based adapter + domain proof), x402 payment straight to a merchant, variants as orderable lines (orders are by product id, like the cart).

## 13q. Brand icons + SEO basics (2026-11-06)

- Owner: Google showed a generic icon next to assetradigital.agency; the result must carry our Pixel A. Every raster icon comes from `scripts/brand-icons.py` (draws `packages/ui/mark.ts` on whole pixels, dark tile): `app/favicon.ico` 16/32/48, `app/icon1.png` 96, `app/icon2.png` 192, `app/apple-icon.png` 180, `public/apple-touch-icon.png`, `public/icon-512.png`, `public/icon-maskable-512.png`, `public/logo.png` (schema.org logo). Rerun it after a logo change; `app/manifest.ts` lists them. Google needs a square multiple of 48 px (`__tests__/brand-icons.test.mjs`).
- Share cards: `/og` (AssetraDigital, magenta) and `/og/quante` (Quante, mint), one renderer `app/(site)/og/card.tsx` with the mark. Quante pages and every `buildMetadata` page default to `/og/quante` — never a page with `summary_large_image` and no image.
- JSON-LD: Organization logo = `logo.png` (ImageObject), WebSite entries for both hosts (Google site names). Sitemaps list every indexable public page per host, without a fake `lastmod`.
- **Page language (2026-11-07):** the root layout is shared and static, so `<html lang>` is set before paint by `LANG_SCRIPT` (`lib/lang-script.ts`, same rule as `pageLang()` in `lib/domains.ts`: website + Quante pages `cs`, `/en` + app `en`) and `next.config.ts` sends `Content-Language` for the public pages. A new public page group needs its language there.
- **English Quante pages (2026-11-07, owner):** quantecode.com/en and /en/<modul> (`app/(site)/(quante)/en`, `QUANTE_EN_PATHS`; assetradigital.agency/en 308s across). Words only — status, order, app entries and prices come from the Czech data and the charging code: module copy `content/assetra/modules-en.ts` (`modulesFor('en')`), prices `quantePricingEn` / `moduleCostsEn`, fixed UI words `_components/quante/ui-copy.ts`, mini-UI words `_components/module-visual-en.ts` (keyed by the Czech; a new Czech string in ModuleVisual needs its English line). Overview = `QuanteOverview` for both languages. Every Czech/English pair sends hreflang (`quanteShare({ alternate })`, x-default Czech); the nav has a CS/EN switch (`otherLocalePath`). When Czech module copy changes, change the English too (`__tests__/quante-en.test.mjs`). The app's own pages link to /en (`PublicNav`).

## 13r. Supplier catalog — dropshipping (2026-11-25)

- Owner (thread „Nabídnout uživatelům katalog značek a produktů“, chose path A): a merchant finds products from Quante's dropship suppliers, adds them to the store, and a paid order goes to the SUPPLIER'S warehouse, not to the merchant. Plan + comparison (Qogita, Shopify Collective, BigBuy, Syncee, Czech wholesalers): Claude Doc https://claude.ai/artifact/LgVt7tt7qMCr5ojW5YyHe9. Phase 1 = feeds of 2–3 Czech wholesalers the operator signs up; later the suppliers may register themselves (path C).
- `supabase/migration-supplier-catalog.sql` (service role only, fails closed without it): `suppliers` (added by the operator in Admin → Suppliers, `/api/admin/suppliers`), `supplier_products` (the catalog), `store_supplier_links` (store product ↔ catalog product, price alert), `supplier_orders` (UNIQUE order × supplier).
- Pure rules `lib/suppliers/feed.ts` (Heureka/Zboží XML, Google Merchant XML, CSV; wholesale price from a named tag/column or common names, else the agreed % off retail; markup stripped, http(s) images only) + `model.ts` (catalog row, search words, prices: never below wholesale, max 10×, CZK …9; store product; order split; `shouldDispatch`) + `email.ts`; tested in `__tests__/supplier-catalog.test.mjs`.
- Import: daily cron `/api/cron/suppliers` (or Admin → Import now) fetches the feed through the Qscan fetcher, upserts by (supplier, external id), marks what the feed no longer lists unavailable (an empty/broken feed changes nothing), then pushes stock into `store_inventory` of every linked store and flags a wholesale price move > 5 %. Store prices never change by themselves.
- Studio → Products → **Catalog** (`CatalogPanel.tsx`, `/api/catalog`, `/api/projects/[id]/catalog`): search, wholesale / suggested price / margin, „Add to store“ = photos copied into `store-assets/<userId>/<projectId>/catalog-…` (the store never hotlinks the supplier; the Studio shows the supplier's photo only in the picker), product written into `data/products.ts` as a new code version (live after Publish, like a manual product edit), id `sup-…`. Same currency only. Free in phase 1 (a fee is the owner's call).
- Orders: `dispatchSupplierOrdersSafe(orderId)` runs on every pending → paid transition (Stripe webhook via `after()`, Comgate, GoPay, PayPal, bank transfer confirmed in `/api/store/orders/[orderId]`) and the cron `/api/cron/supplier-orders` (*/10) is the safety net + retries failed sends (max 3). The `supplier_orders` row is inserted BEFORE the e-mail; a row stuck in `creating` is never resent automatically. **Cash on delivery is never sent** (the supplier's carrier would collect the customer's money). The supplier gets an e-mail (customer's delivery details — needed to ship; the merchant's invoice details; wholesale prices; reply-to = merchant) with a link `/supplier-order/<id>?t=<token>` (APP_PATHS, no account, sha256 of the token stored, no referrer): tracking number or „can't ship“ (merchant e-mailed). When suppliers ship the whole order it becomes shipped and the customer gets the store's usual shipping e-mail.
- **Catalog UI + demo supplier (2026-11-25, owner: "I want to see where users pick products"):** the Catalog is a full-screen browser (sidebar: top-level categories + brands from `catalogFacets` (cached 5 min), suppliers, wholesale price range, in stock; sort; cards with margin %, profit, "In your store"; detail drawer with photos, description and a live profit calculator). The **demo supplier** (`lib/suppliers/demo.ts`, slug `demo`, 20 made-up products, invented brands, our own Blender renders in `public/catalog-demo/`) is an ordinary supplier imported from `GET /api/catalog/demo-feed`; Admin → Suppliers → „Add demo supplier“ creates it with the clicking admin's verified e-mail as the order address. **Only admins ever see or add demo products** (`includeDemo` from `requireAdmin()` in every catalog read and in addToStore — tested).
- Quante never holds or moves money for goods: the customer pays the merchant, the merchant pays the supplier (prepayment / invoice, agreed between them). Contracts with suppliers need the operator's business registration (no company yet, §13d).

## 13s. ChatGPT Ads pixel + cookie consent (2026-11-25)

- Owner: OpenAI Ads Manager measurement pixel (`oaiq`, pixel id in `lib/marketing-pixel.ts`, override `NEXT_PUBLIC_OAI_PIXEL_ID`) on **quantecode.com only** — never on assetradigital.agency, previews/localhost, the Studio store preview (`/preview`), `/supplier-order`, `/invoice`, and never in a customer's store. `pixelAllowed()` decides from the hostname + path.
- Our own consent bar (`components/consent/MarketingConsent.tsx`, root layout, `--q-*` tokens, cs on Quante pages / en in the app): the pixel is loaded only after „Povolit marketing“ / „Allow marketing“ (`q:consent:v1` in localStorage, per host); both buttons equally prominent; „Nastavení cookies“ / „Cookie settings“ (`ConsentSettingsLink`) in the footers and on /cookies reopens it. Debug logging only with `NEXT_PUBLIC_OAI_PIXEL_DEBUG=1`. The pixel sends no conversions by itself — events (`oaiq('measure', …)`) are a separate step. Cookie Policy + Privacy describe `__oppref`. Tested in `__tests__/marketing-pixel.test.mjs`.

## 13u. Qads voice-over (2026-12-04)

- Owner: Qads becomes a complete ad product — photo + short brief → Claude looks at the photos (they are now sent as image blocks) and writes prompts, copy and a narrator line sized to the clip → Higgsfield video → a voice-over → music → finished MP4, all inside Quante.
- `lib/qads/voice/`: `model.ts` (pure: word budget, text check, tempo fit ≤ 12 %, voice shortlist `pickVoices`, music beds, the ffmpeg `mixArgs`), `provider.ts` (the ONLY file that calls the TTS provider; `ELEVENLABS_API_KEY` server env, model `eleven_v4`, `QADS_VOICE_IDS` pins voices), `run.ts` (claim → speech + video → mix → `qads-outputs/<user>/<gen>/<item>-voice-<id>.mp4`; any failure refunds the row), `queue.ts` (rows, view, `kickVoiceovers`).
- Voices come from the provider's own list (its default voices expire 2026-12-31), never a hard-coded or user-supplied id: every request is checked against the current shortlist (no cloned / famous voices). Previews in the ad's language are made once per voice and kept in `qads-outputs/voice-previews/`.
- Music beds are ours (`scripts/qads-music.py` → `public/qads/music/*.m4a`), side-chain ducked under the voice; the video stream is copied, never re-encoded; the silent original is kept.
- Price `QADS_VOICE_CREDITS` (2 per voice-over, re-voicing too), part of the Generate total when "Voice" is on (`computeGeneratorCost({ voice })`); Agency included. A voice-over asked for at Generate waits as a `pending` row and runs when its video lands (Higgsfield webhook `after()` + results poll). One open voice-over per video (unique index). Migration `supabase/migration-qads-voice.sql`; without it voice answers "not set up" and charges nothing.
- **White-label + licence:** nothing users see names the voice provider (test). Its OEM terms allow this only on a Scale/Business plan or with written consent — check before selling. Talking Character videos keep their own lip-synced speech (no narrator). Tested in `__tests__/qads-voice.test.mjs`.

## 13v. Qads cheap preview, paid final (2026-12-06)

- Owner: „levný náhled ale drahý finál“. Composer → Quality: **Preview 720p** (default; Wan 3.0 reference-to-video, silent, `HIGGSFIELD_MODELS.videoPreview`, `QADS_GENERATOR_CREDIT_COSTS.videoPreviewPerSecond` 1.4 cr/s) or **Final 1080p** (Seedance, 6 cr/s since 2026-12-06 — the API's own rate is $0.6518/s, the old 9 cr/s sat on a $1.05/s estimate). Never below list cost at `USD_PER_CREDIT_FLOOR`; a preview is at most a quarter of the final (tested in `__tests__/qads-pricing.test.mjs`).
- Quality lives in `qads_items.higgsfield_model` (`videoQualityOfModel`), no migration. Regenerate keeps the item's quality.
- A finished preview shows „Make the 1080p final“ → `POST /api/qads/generations/[id]/finalize-item`: same prompt + photo, new item next to the preview (one open/finished final per format × variant, 409 otherwise), Agency fair use, credits reserved first, `failItemAndRefund` on a failed submit. Character videos are not finalized here. Seedance has no seed, so the final's motion can differ from the preview — say so honestly in copy.

## 13w. Qads Editor, phase 1 (2026-12-06)

- Owner: „uživatel jen napíše co chce a kde a Claude API to udělá“; picked phase 1 (photos + smart cut) from the proposal https://claude.ai/artifact/ATcaHBfx3KXteEprJRK7u7. Every finished ad (not a Character sheet) has **Edit** → „What should change?“ (`app/qads/QadsEditor.tsx`): a wish, optionally a tapped spot (0–1) and, for videos, the paused time.
- `POST /api/qads/generations/[id]/edit` `{action:'plan'}`: one `MODELS.intake` call that sees the photo or 4–5 frames and answers a plan in `EDIT_SCHEMA` — free, nothing changes. `{action:'apply', plan}`: the plan is cleaned AGAIN (`normalizeEditPlan`, a plan from the browser is data), `editCredits` reserved (Agency included; AI photo edits count as a photo in fair use), a NEW item next to the original (`higgsfield_model` = `QADS_EDIT_MODEL` or the image-edit slug; `prompt_used` = the plan JSON). 60 plans + applies an hour per user (`quante_request_attempts` route `qads_edit`).
- Steps are an allowlist in `lib/qads/edit/model.ts` (pure, tested in `__tests__/qads-edit.test.mjs`): text (headline / badge / caption / cta, 9 positions, 6 colours), captions, logo (brand-kit logo only), reframe (crop only), trim, speed, aiEdit (photos only, always alone). Claude never writes commands or paths; our steps are ONE ffmpeg argument list (`buildEditArgs`, reframe → ASS text → logo → trim → speed) with libass and the bundled Inter fonts (`public/qads/fonts`, OFL; traced into the route in `next.config.ts`). User text is stripped of ASS override codes (`cleanText`).
- AI photo edit = Qwen Image 3 Edit via Higgsfield (`mode: 'edit'`, no mask: the tap becomes words in the prompt), finished by the usual webhook / sweep. Own edits run inside the request; one still open after 10 min is failed + refunded by the sweep cron. Edited items: no Regenerate (route refuses), no voice-over, no 1080p offer. Phase 2 = AI edits inside videos (§13z).

## 13x. Qads captions + call to action (2026-12-06)

- Owner picked „Titulky a CTA automaticky“: every voiced Qads video gets captions that follow the narrator word by word (the spoken word in yellow, short lines that pop in) and an end card — the frame dims, the product's name and a white pill with the call to action scale in, the pill pulses once. Pure rules `lib/qads/captions/model.ts`, tested in `__tests__/qads-captions.test.mjs` (incl. a real libass burn).
- Timing: with captions on, the voice-over asks the provider's `/with-timestamps` endpoint (same price) for per-character times of the original text (`synthesizeTimed`); no alignment or a failed call → plain speech + an even estimate (`estimateWords`). Clip time = lead-in + speech time / tempo.
- Lines: ≤ 3 words / 16 characters on 9:16 (wider formats allow more), a new line after . , ! ? – and after a pause; a one-letter word (a, v, s, k, z, o, u, i) never ends a line. Captions sit 30 % from the bottom on 9:16 (clear of the TikTok / Reels strip). The end card lasts ~22 % of the clip (1.6–2.6 s); its pill is measured with the font's real advance widths (`font-metrics.ts`, generated by `scripts/qads-font-widths.py`) and shrinks to fit 84 % of the width. CTA ≤ 32 characters (cut at a word), title ≤ 44 (else left out). No text reaches the ASS file with override codes (`cleanWord`).
- Pipeline: `runVoiceover` mixes as before (video copied), then one more ffmpeg pass (`captionBurnArgs`: libass + the bundled Inter fonts, x264 veryfast crf 19, audio copied) → `storage_path` is the captioned video, `plain_path` the clean mix („No captions“ download). A failed burn never fails the voice-over — it completes without captions. `kickVoiceovers` starts no new run after 40 s (`KICK_BUDGET_MS`); fonts are traced into the voice, results and webhook routes.
- Choice: composer Voice row → „Captions + call to action“ (default on, free — part of the voice-over); the voice panel under a video has the switch + the end card's two lines (defaults: the ad copy's CTA, the product name). API: `voice.captions` in `/api/qads/generate`, `captions` / `cta` / `endTitle` in `…/voice`.
- Migration `supabase/migration-qads-captions.sql` (`captions`, `cta`, `end_title`, `plain_path` on `qads_voiceovers`); without it rows are inserted without those columns and voice-overs come without captions.
- The editor's re-encode is x264 veryfast too (medium took ~55 s for a 30 s 1080p clip on one vCPU — over its route's 60 s).
- Not built: captions for Character videos (their speech comes with the video, no timings) and for silent videos (no spoken words — the editor can add text).

## 13y. Qads panels redesign (2026-12-06)

- Owner on the voice panel: „uživatel neuvidí, co to nastavení dělá… celé UI hnus“, then „všechny panely, jak Character tak i Plan“. Rule since: **every setting in Qads shows what it does** — a picture, a live preview or a plain-words hint, never a bare row of chips.
- **Shared kit** `app/qads/QadsKit.tsx`: `Seg` (segmented control, `size="sm"`, `wide`), `Field` (label + hint on the right), `Sheet` (the studio overlay). Styles of every redesigned panel live in `app/qads/qads-panels.css` (`.qk-*` kit, `.qy-*` studio/stage, `.qv-*` voice, `.qe-*` editor, `.qr-*` results, `.qc-*` Character, `.qn-*` Plan); every selector starts with `.qz`, keyframes `ad-`, colours only `--q-*` tokens (tested). `qads.css` keeps the page, composer bar and mode switch.
- **Results** `app/qads/QadsResults.tsx`: cards with format / quality badges; actions in two groups that wrap as wholes (Add voice + Edit, Download + more), 1080p final as its own button. **Voice & captions / Edit open the studio sheet**: the ad big on the left (`QadsStage.tsx`), controls on the right (`QadsVoice.tsx` / `QadsEditor.tsx`); on phones stage on top. The sheet sits above the announcement banner (z-index 300, below the consent bar).
- **Live captions preview = the burn**: `lib/qads/captions/preview.ts` (pure) runs the burn's own rules (`chunkWords`, `captionLayout`, `ctaWindow`, the pill measured with the font metrics, `endCardFrame` = the ASS animation) and only estimates timing from the text (`speechSecondsEstimate`); `QadsStage` draws it in container units over the playing video with the picked music bed, plus a timeline marking where the narrator speaks and where the end card sits. The burned colours are ONE source, `CAPTION_LOOK` in `lib/qads/captions/model.ts` (ASS colours derived by `assColor`). Change the burn → the preview follows; a test checks preview = burn.
- **Composer options**: format tiles with the shape, style tiles with a still (`STYLE_THUMB` from the showcase media), quality as two described tiles, voice row with listen buttons, music beds with a waveform, captions card with a tiny looping demo. The options summary on the bar ellipsizes.
- **Character** (`QadsTiktoker.tsx`): a 9:16 stage shows what goes into the clip (example loop → the picked character with the product chip and what they will say, or the new character's spec while building); three steps (who talks, product, video). Hair colours are swatches (`HAIR_SWATCH` in `lib/qads/tiktoker.ts` — content, not theme). While the builder is open „Make the video“ waits for the new character (never sends the previously picked one). The cast row has no scroll snapping (cards load before „New character“).
- **Plan** (`QadsPlan.tsx`): competitors as removable chips, channels as coloured chips (`[data-ch]`), a „What you'll get“ board (customers, competitors, ad frames in their formats, a calendar sketch) that follows the settings; the result has KPI tiles, persona cards, ad cards with a frame per format and kind, a day strip + day board.
- Grid gotcha: a scrolling grid body needs `grid-auto-rows: max-content` — an `auto` row whose item clips (`overflow: hidden`) is otherwise squeezed to fit, and the end-card settings were hidden on desktop.
- Tests: `__tests__/qads-captions.test.mjs` (preview = burn, preview timing, one look, panels CSS scoped + tokens only, no provider name in the panels).

## 13z. Qads Editor phase 2 — AI changes inside a video (2026-12-06)

- Owner picked it on a card: „napíšete třeba ‚dej pozadí do kuchyně‘ a AI upraví samotné video“. The editor's `aiEdit` step now also works on videos: Seedance 2.5 **Video edit** (`bytedance/seedance-2.5/video-edit`) ALWAYS with `draft: true` (a 480p MP4, $0.1387/s), then „Make the 1080p final“ = `bytedance/seedance-2.5/finalize-draft` `{ draft_id }` — the provider renders exactly that draft (same change, same motion, same length) in 1080p ($0.7858/s). Prices + docs URLs in `HIGGSFIELD_MODELS.videoEdit` / `videoEditFinal` (`lib/qads/pricing.ts`).
- Credits: draft `QADS_EDIT_CREDITS.aiVideoDraftPerSecond` (2/s, ~2× like every preview), final `aiVideoFinalPerSecond` (7/s, +20 %), both × `videoEditSeconds()` = the source rounded UP to a whole second, 4–30 (how the provider bills). The price floor is the generation's `video_duration_s`; the browser's probed length can only raise it. Tested never below cost.
- Which videos: `aiVideoEditable()` — a clean ad video only (a preview, a final, or an earlier AI change). Never an own edit (`qads/edit`: our text is burned in and would be re-rendered into the picture) and never a talking Character clip (the re-render is silent: its speech would be lost). Otherwise the plan drops it with `video_ai`. An AI change is always the only step of a plan (`ai_alone`); text / logo / cuts come as the next edit, on the AI-changed video.
- The source is the item's own SILENT file (signed 6 h), never the voiced cut (burned captions would become part of the picture); `generate_audio: false`. The generation's first product photo goes along as an image reference, and `videoEditPrompt()` appends fixed guards (motion + framing stay, the product looks like the reference, no added text).
- **Voice comes along** (`lib/qads/voice/carry.ts`): when the card shows a voiced version, its voice-over (text, voice, music, captions, end card) is copied as a pending row onto the new video — the draft (edit route) and every 1080p final (finalize-item, previews too) — charged `QADS_VOICE_CREDITS` inside the same reservation, run by `kickVoiceovers` when the video lands, failed + refunded with it. AI-changed videos are voiceable (unlike own edits).
- A draft can be finalized only within `VIDEO_EDIT_DRAFT_DAYS` (6.5; the provider allows 7 and deletes files after 7) — the route answers 410 `draft_expired`, the card stops offering it. One final per draft: the final's `prompt_used` JSON carries `finalOf: <draft item id>`.
- UI: the plan shows the two steps with both prices (`DraftFlow` in `QadsEditor.tsx`) before „Make the draft“; cards show „AI change“ + „Draft 480p“ / „1080p“. The sweep also fails + refunds AI edits that were never submitted (queued, no request id, > 15 min). Tested in `__tests__/qads-edit.test.mjs`.

## 13za. Qads liquid look — mercury, glass, studio (2026-12-07)

- Owner: /qads is to be „graficky nádherná stránka“ — „skleněné a průhledné políčka pro texty a rtuť reálná místo hlavních nadpisů… animace s rtutí“; Qads will get its own domain one day and needs its own face (reference: the frames of our 4K Qads ad). The look lives only where the root carries `.qzl` — the /qads page and the studio sheet's portal wrapper (`QadsKit.tsx`). Since 2026-12-07 (§13zb) /qscan, /qgent and /start carry `.qzl` too.
- **Mercury headings** (`app/qads/liquid`, WebGL2): wrap a heading in `<LiquidStage>` and mark its text `data-liquid` (`<em>` = accent tint, `data-liquid-shear` leans the glyphs). The text stays real DOM text; `glyphs.ts` reads every character's place from the layout and draws a mask, `field.ts` blurs it into the liquid field (pure), `shader.ts` raises the surface and mirrors a procedural studio, `motion.ts` is everything that moves as pure functions of time (pour-in, beads around the wordmark, the drip onto the line below, ripples). One shared offscreen context draws every stage and copies into the stage's own 2D canvas. `scene="hero"` = wordmark + claim: it pours in, beads keep it company, it drips. The default `title` is **still metal** (the settled surface, `SETTLED_T`): drawn once, ahead of the view (IntersectionObserver `rootMargin` `AHEAD`), and again only for a hover (the mouse's bead), a tap's rings, new words or a new theme — never because the page scrolls; a heading never waits for a share of itself to be in view (owner 2026-12-07: headings were „nenačtené“ while scrolling). `data-liquid-on` is set only after the first `drawImage`, so a heading is never blank. Far from the view a stage gives its canvas memory back (`release()`; long pages hold many headings). Changed text melts into the new one (mode switch, another generation picked). Liquid headings must use the static cuts `--font-qads-wide` / `--font-qads-cond` (`app/qads/fonts`, Archivo, OFL; loaded in `app/qads/layout.tsx`): a variable font's width axis cannot be set reliably on a canvas, and the liquid must be cut from the very glyphs the page sets.
- **Changing the mode glides** (only Ad has the fan, so Character / Plan move the wordmark and everything under it): `switchMode` notes where the switch stood, and before paint `QadsGeneratorClient` plays the difference back as one `transform` animation of `<main>` (never a layout property); coming into Ad the fan is counter-moved so it stays put and the wordmark comes down onto it; leaving Ad the fan stays for `FAN_LEAVE_MS` as `.qx-fan.leaving` (out of the layout at once, set where it stood by `--lq-fan-h` + `--lq-fan-lap`, fading). The engine draws a rebuilt heading in the same frame (`build(now)` → `frame()`): sizing a canvas empties it, and without that the wordmark was gone for one frame on every change of words.
- **Studio** (`QadsBackdrop.tsx` → `liquid/studio.ts`, its own context on one fixed canvas): a wall of light with rays from behind the wordmark and rounded glass cubes in three depths (far soft, middle sharp, near large and out of focus) of three kinds (clear: refraction through both surfaces with a little dispersion; frosted; dark). Where each cube is — seeded, the same on every visit, the middle column left to the content — is pure maths in `cubes.ts`.
- **Smooth scrolling** (owner 2026-12-07: „když scrolluju tak se to seká“, the page slid sideways on a phone): nothing in the look redraws because the page scrolls. `liquid/scroll.ts` (`scrollingAt`, one passive capture listener) is shared by both loops: while the page scrolls the studio and the hero hold still and go on where they stopped (each runs its own clock, so nothing jumps). **The studio is always alive (owner 2026-12-07, later: „pozadí je nehybné, nic se v něm neděje“):** the layers rise by themselves (`LAYERS[].rise`), cubes turn and sway, a band of light sweeps the wall every 13 s, the light breathes, the mirrored softbox wanders, and scrolling carries the layers past (`SCROLL_PASS` × parallax) and tumbles the cubes (`SCROLL_TURN`) — from an eased scroll value, so it follows with a little inertia and keeps drawing while the page scrolls. It stays cheap: ~30 fps on a desktop (`FRAME_MS`), ~25 at pixel ratio 1 with one near-blur round on touch (`FRAME_MS_TOUCH`), the wordmark's place read only every `AIM_MS`; the light still stands where the wordmark is at the top of the page. Measured against the still studio (SwiftShader, scroll through the page): phone unchanged, desktop ~3 % more main-thread work, no new long frames. Still only with animations off / reduced motion. The hero draws at most ~30 frames a second on touch. Its canvas is `100lvh` tall (a phone's toolbar resizes nothing). On touch only the big panes keep the blur; card bodies and labels, results and filter chips are denser glass (`--q-lq-bar`). The fan's videos stop off screen, and a style card fades in from its first pixel on screen (never a blank space while scrolling). `.qz.qzl` has `touch-action: manipulation` (no double-tap zoom) and every Qads text field is 16 px on touch (iOS zooms into anything smaller and the zoomed page slides sideways).
- **Glass** (`qads-liquid.css`): the surface tokens the Qads panels already paint with (`--q-s1…3`, `--q-glass*`, shadow, muted text, lines) are overridden under `.qz.qzl` with translucent `--q-lq-*` values, so every panel follows without its own rules. `backdrop-filter` sits on outer panes only (a filter inside another one sees just its parent). A lit 1 px ring (`::before`), a glare that follows the mouse and style cards that lean towards it (`QadsGlassLight.tsx`: `[data-lit]`, `--lq-x/-y/-tx/-ty`); the mode switch's choice and the active filter are beads of mercury. Menus and the top bar are dense glass (`--q-lq-dense`, `--q-lq-bar`): text must never mix with what scrolls under it. Colours only as tokens — `--q-merc-*` (mercury), `--q-studio-*` (wall, cubes), `--q-lq-*` (glass) in `app-tokens.css`, dark and light.
- **What happens where it cannot run, all by itself:** no WebGL2 or only a software renderer (`liquid/gl.ts` is the one place that asks for a context, with `failIfMajorPerformanceCaveat`; Chrome's software compositor also mirrors the holes it cuts into a WebGL canvas) → the headings are CSS chrome (a gradient clipped to the letters) and the studio a CSS gradient. A lost context → back to that until it is restored. `html[data-qlq]` (inline script in `page.tsx`, `promise.ts`) hides the wordmark's CSS text (`.qlq[data-scene="hero"]`) before first paint only where liquid is going to pour, and withdraws itself after 4 s; other headings show their CSS text until their metal is drawn. Animations off or reduced motion → one still frame, nothing rises, shines or leans. Reduced transparency or no `backdrop-filter` → dense panes. Forced colours → plain text. A device that keeps missing frames → `pace.ts` steps the quality down for good (pixel ratio, samples, every other frame).
- Screenshots in a headless browser: set `localStorage['qads:liquid'] = 'force'` (accepts a software GL and pins full quality) and launch full Chromium with GPU-style compositing (`channel: 'chromium'`, `--use-angle=vulkan --enable-features=Vulkan --use-vulkan=swiftshader`), one capture at a time. A full-page screenshot shows the fixed studio only in the first screen.
- Tested in `__tests__/qads-liquid.test.mjs`: field, motion, cubes and pace maths; the stylesheet stays under `.qz` / `.qz.qzl`, uses tokens only and goes quiet with motion off; every token exists in both themes; headings are real text with their fallbacks; nothing redraws because the page scrolls, and a phone never zooms or slides sideways.

## 13zb. Liquid look everywhere (2026-12-07)

- Owner, after /qads: „takhle tu rtuť atd. předělat celý quante a assetra“ → „vypadá to mega dobře“. The website (`app/(site)`), the Quante pages and the app (except the Studio) wear the /qads look. `packages/ui/liquid` is the one import path (`LiquidHeading`, `LiquidChars`, `LiquidStudio`, `LiquidBrand`, `fonts.ts`); it re-exports the engine from `app/qads/liquid` until the engine moves there. `packages/ui/styles/liquid.css`: everything under `.lq` (surface root) or `html[data-brand]`, tokens only (tested in `__tests__/liquid-everywhere.test.mjs`).
- **Brand:** `html[data-brand]` = `ad` (AssetraDigital magenta metal + lilac second light, a charcoal/magenta studio, dark + light in liquid.css) or `q` (Quante mint = the `--q-merc-*` / `--q-studio-*` defaults of app-tokens.css). Set before the first paint by `BRAND_SCRIPT` (`lib/lang-script.ts`: website paths and not quantecode.com → `ad`), kept right on client navigation by `<LiquidBrand>` in the (web) / (quante) layouts; the renderers re-read colours on `data-brand`.
- `SectionTitle` and `CharHeading` (`@ad/ui`) are metal by default (`liquid={false}` opts out); highlighted words become `<em>` (accent tint), the letter-by-letter and clip reveals give way to the pour, the face is the static cut (`--font-qads-cond`, same Archivo 850 at 66 %). The hero headline is `scene="hero"` and `[data-liquid-focus]` (the studio's light sits behind it). Product names (`.br-h`) and the contact heading are `LiquidHeading` too; h3s stay plain.
- Website: the studio replaces the dot grid (`ParticleMode mode="app"` — particle formations stay in their zones), the hero's grid and glow blobs are hidden, `.glass` is see-through. App (`AppShell`): `.lq` + `<LiquidStudio />` everywhere but `/project/*` (opaque panels, the merchant's own store); page titles (Dashboard, Billing, Settings, Marketplace, Batch) are `LiquidHeading`.
- Touch screens: no live blur on panes (denser tint instead; the floating nav and the app header keep a light blur), inputs 16 px, `touch-action: manipulation`; `.lq { overflow-x: clip }` so no heading canvas widens the page.

## 13zc. Qads AI marking — AI Act Art. 50(2) (2026-12-07)

- Owner asked what Qads lacks against ad platforms (gap analysis https://claude.ai/artifact/B6arQJa6SdYZjNdquYqYay); phase 0 = the legal minimum that applies already: since 2 Aug 2026 every synthetic image, video and audio a generative AI system outputs must be **marked in a machine-readable format and detectable as AI-made** (the Commission's code of practice expects layers: metadata, signed provenance, watermark). A visible label alone is not enough.
- `lib/qads/provenance/mark.ts` `markAiOutput(file, mime, source)` runs on **every file Qads stores for a user**, before the upload: Higgsfield results incl. previews, finals, AI changes and Character sheets (`lib/qads/assets.ts`, `'generated'`), own edits (`lib/qads/edit/run.ts`, `'composite'`), voice-overs — the captioned and the plain file (`lib/qads/voice/run.ts`, `'composite'`), the community wall's previews (`lib/qads/community-preview.ts`, same kind as their original via `aiSourceOf`). A new place that uploads a Qads output must call it too (test). It never throws: whatever layer fails is logged and the file goes on.
- Layer 1 `xmp.ts` (pure, always on): XMP with the IPTC digital source type (`trainedAlgorithmicMedia` / `compositeWithTrainedAlgorithmicMedia`) inside the container — PNG iTXt after IHDR, JPEG APP1 after JFIF/Exif, WebP `XMP ` chunk + VP8X (made from the VP8/VP8L size for a simple WebP), MP4/MOV a top-level `uuid` box appended at the end (media offsets in moov are absolute: nothing before the last mdat ever moves). An earlier label is replaced; unknown types / broken files → untouched.
- Layer 2 `c2pa.ts`: a signed C2PA manifest (Content Credentials, `@contentauth/c2pa-node`, pinned, native, `serverExternalPackages` + its `dist/index.node` in `outputFileTracingIncludes` of every storing route): `c2pa.created` + the source type, claim generator `Qads` (never a provider name), no thumbnail (~3 KB a file), signed AFTER the XMP (it hashes the final bytes). A file an upstream model already signed keeps that manifest as the parent ingredient (read from the original bytes, so its hash stays valid) and gets `c2pa.opened` + `c2pa.edited`. No network: remote manifests and OCSP are never fetched, no TSA. **On only with `QADS_C2PA_CERT` (leaf + CA, PEM) and `QADS_C2PA_KEY` (PKCS#8 PEM)** in Vercel — PEM or base64 of PEM; made by `scripts/qads-c2pa-cert.sh` (our own CA, so verifiers show the credentials but call the signer unrecognised until we buy a certificate from a C2PA-trusted CA, which needs a business). Never commit a key.
- Function size: the Qads routes trace the whole project (process.cwd() paths), so `outputFileTracingExcludes` drops the site's top-level `public/*.mp4` from `/api/qads*` and the Higgsfield webhook — with ffmpeg (80 MB) and the C2PA binary (51 MB) they passed Vercel's 250 MB limit (now ~152 MB). Check `.next/server/app/**/route.js.nft.json` after adding anything big.
- The results show one line under the grid (`.qr-ai`): Qads marks its files; label the ad as AI when posting.
- Not built yet: an invisible watermark (Trustmark is in the same package for images; video needs per-frame work), a public verify page / fingerprint log, marking the voice previews (UI samples, audio), back-marking files stored before 2026-12-07.
- Tested in `__tests__/qads-provenance.test.mjs`: every format marked and still decoding to the same size/length, signing with a throwaway CA, the upstream-parent case, every upload wired, every storing route ships the binary.

## 13zd. Which ad brought an order — ad links + order attribution (2026-12-07)

- Owner picked „Měření a feedy“ after the AI marking (gap analysis https://claude.ai/artifact/B6arQJa6SdYZjNdquYqYay). Part 1 = every Qads ad gets a link, the store remembers which ad link brought the shopper, and Qads + the Dashboard show „this ad: N orders, X Kč“. Feeds and pixels / server events are the next parts.
- **Store (scaffold 8, `lib/store-template/attribution.ts`, all LOCKED):** `instrumentation-client.ts` reads `utm_source/medium/campaign/content/term/id` and the click ids `gclid`, `gbraid`, `wbraid`, `fbclid`, `ttclid` from the address the visitor arrived at. **Nothing is stored before cookie consent** — until then the click lives in the page's memory; once `localStorage['cookie-consent']` says yes (`accepted`, also `all` / `granted`) — on arrival, on a client navigation (`onRouterTransitionStart`) or on `pagehide` / `visibilitychange` — it goes into the first-party cookie `store_attribution` (URI-encoded JSON, 30 days, SameSite=Lax, Secure on https). No consent → a cookie from before is deleted. The last ad click wins; a visit without ad parameters changes nothing. The pure core `lib/attribution.ts` has no imports (the test loads it from the string); white-label (nothing names the platform). The locked checkout proxy sends `attribution: attributionFromCookieHeader(cookie)` — never a body value — and the platform (`app/api/store/checkout`) cleans it again (`cleanAttribution`, `lib/attribution/model.ts`: the same allowlist, ≤ 200 chars each) into `store_orders.attribution` (`supabase/migration-order-attribution.sql`; without it the order is stored without attribution, once-per-instance warning). The banner text (`lib/i18n.ts` `cookieMessage`) and the stores' cookie + privacy pages (`lib/legal-templates*.ts`) say it. The store prompt (`lib/claude.ts`) tells the model to keep the consent key when it rewrites the banner; a banner that stores something else simply never enables attribution (fail closed). Known limit: a script-set cookie lives ≤ 7 days in Safari (ITP).
- **Qads ad link** (`lib/qads/ad-link.ts`, pure): one link per version of an ad. `utm_source`/`utm_medium` by network so GA4 files it as paid (Facebook & Instagram `facebook`/`paid_social`, TikTok `tiktok`/`paid_social`, Google `google`/`cpc`, Sklik `seznam`/`cpc`, Other `other`/`paid`), `utm_campaign=qads-<product slug>` and `utm_content=video-9x16-v1` for the merchant's own analytics, and **`utm_id=<generation 8 hex>-<version 8 hex>` — what Qads counts by** (Sklik's auto-tagging rewrites source/medium/campaign, never utm_id). Old utm_* and click ids in a pasted address are replaced. Destination: the store's product page (`adDestinationPath`: the generation's product name matched to `data/products.ts` of the latest code version, read by JSON path in `loadStoreProductSlugs`), the home page, or any address typed in (orders count only in the user's Quante stores). `GET /api/qads/generations/[id]/ad-link[?store=]` = the owner's live stores (`liveStores`: ever live, not suspended; connected domain → verified custom domain → `<slug>.<HOSTING_ROOT_DOMAIN>`) + the product page; the link itself is built in the browser.
- **Counting** (`countsAsOrder`): paid orders, plus cash on delivery / bank transfer still on their way; never sandbox (`test_paid`), failed, cancelled or refunded, and never an unpaid card order. `GET /api/qads/generations/[id]/sales` (owner; orders only from the owner's own projects, `loadAdOrders` by the generation's 8 hex) → total + per version. The Dashboard reads the ad-link orders of all the user's stores once per load: per Qads card („3 orders · 1 470 Kč from this ad“) and per store card („From Qads ad links: …“, all time, only refs of the user's own generations).
- **UI** (`app/qads/QadsAdLink.tsx`, `.qa-*` in `qads-panels.css`): every finished version (not a Character sheet) has a row — its orders, or „Ad link · See the orders this ad brings“ — that opens the studio sheet: on the left the ad as people will see it (who posts it, the picture, the address a tap opens), on the right the orders, the network (remembered in localStorage), where it leads, the link with every tag explained, Copy, and where to paste it. The results header adds „· N orders · X Kč from its ad links“.
- Tested in `__tests__/order-attribution.test.mjs` (the store core from the string, the browser part with a fake document — nothing stored before consent —, scaffold lock + proxy, platform cleaning, links, counting, the whole way from a Qads link to „this ad“).
- Not built yet: pixels + server purchase events (with a reworked consent banner: marketing yes / only necessary), a server-set cookie (longer life in Safari), attribution for legacy manifest stores. Product feeds: §13ze.

## 13ze. Product feeds — Google, Meta, Heureka, Zboží.cz (2026-12-07)

- Part 2 of „Měření a feedy“: every store publishes its catalog as feeds the merchant pastes once into each channel — `/feeds/google.xml` (Merchant Center: Shopping ads, Performance Max, free listings; RSS 2.0 + `g:`), `/feeds/meta.xml` (Meta catalog, the same RSS with Meta's values), `/feeds/heureka.xml` (SHOP/SHOPITEM), `/feeds/zbozi.xml` (`xmlns="http://www.zbozi.cz/ns/offer/1.0"`, also feeds Sklik product ads) and `/feeds/check.json` (what each feed holds, what was left out and why).
- **Store (scaffold 9, `lib/store-template/feeds.ts`, all LOCKED, white-label):** rewrite `/feeds/:file` → `app/api/feeds/[file]`. The pure core `lib/product-feeds.ts` has no imports (the test loads it from the string); `lib/product-feeds-data.ts` reads exactly what the agent layer reads (`loadShopInput` + `agentProduct`: absolute URLs, live stock incl. variants, the merchant's shipping methods, the COD fee). XML answers `s-maxage=900` (the CDN serves fetchers, at most 15 min old), `noindex`; check.json `no-store`.
- **Rules per channel** (checked against each spec 2026-12-07, links in the file): ids (Google ≤ 50, Meta ≤ 100, Heureka / Zboží `[A-Za-z0-9_-]{1,36}` — otherwise the allowed part + an FNV hash, the same on every fetch); titles and descriptions cut at a word; prices `289.00 CZK` / `289.00`; a discount = price before + `sale_price` (Google / Meta) or `PRICE_BEFORE_DISCOUNT` (Zboží); availability (Google `in_stock`, Meta `in stock`; Heureka / Zboží list only what is in stock, `DELIVERY_DATE` 0); brand = the product's `brand`, else the store's name on Google / Meta (Heureka / Zboží `MANUFACTURER` only when real, and put in front of `PRODUCTNAME` as they ask); barcode = `gtin`, or a 12–14 digit SKU that passes the GS1 check (Google `identifier_exists=no` without one, Heureka EAN-13 only); shipping = Google `g:shipping` per method, free from `freeShippingFrom`, Heureka / Zboží `DELIVERY` for zasilkovna / ppl / dpd / balikovna (custom delivery is left to the channel account), `DELIVERY_PRICE_COD` = shipping + COD fee. **Zboží.cz hides every offer whose name repeats** — later duplicates are left out (`the same name as another product`). Currencies: Zboží CZK only, Heureka CZK / EUR, otherwise an empty feed with a `note`. Text is escaped, markup stripped, control characters and broken surrogates dropped. Products without a price or a photo are left out everywhere, with the reason.
- **Products:** `StoreProduct.brand` + `gtin` (platform `types/store-code.ts`, the scaffold type and the code-gen prompt: keep them when present, never invent a barcode). `sanitizeProduct` keeps the brand (≤ 70) and only a valid barcode (`lib/feeds/gtin.ts` = the store core's check, a test compares them); Studio → Products → Edit has Brand + EAN fields (code-gen stores; a wrong barcode blocks saving); supplier catalog products get the supplier's brand and a valid EAN (`toStoreProduct`).
- **Dashboard → Product feeds** (`app/(app)/dashboard/FeedsPanel.tsx`, `.gd-fd-*` in grideet.css; `GET /api/projects/[id]/feeds`: owner, free, 30/min, changes nothing): not published → publish; live build older than `FEEDS_SCAFFOLD_VERSION` (`getScaffoldStatus`) or the store answers 404 → the free store update (Studio banner or the overnight rollout); unreachable; ready = the store's check.json read through the Qscan fetcher and cleaned by `parseFeedCheck` → per channel the address + Copy, how many products it carries, what was left out and why, and where to paste it (`FEED_GUIDE` in `lib/feeds/model.ts`, checked against each channel's help 2026-12-07). The panel's paths are the store's paths (test).
- Not built yet: variants as separate items (`item_group_id` / `ITEMGROUP_ID`), categories (`google_product_category`, `CATEGORYTEXT`), Meta shipping, a store-wide brand setting, feeds for legacy manifest stores. Tested in `__tests__/product-feeds.test.mjs` (well-formed XML checked with `xmllint` where it is installed).

## 14. Security & guardrails

- All Claude calls server-side; API key never reaches the client.
- Sandbox AI-generated components: allowlisted primitives only, no network, no arbitrary imports; validate before injection.
- Strict `zod` validation on every manifest.
- Stripe webhook signature verification.
- Per-user rate limits + hard per-request cost cap.
- Supabase RLS on every table.
- Generated `.env.example` ships placeholders only — never real keys.

## 13s. Plnolet — age verification for e-shops (2026-11-25)

- Owner picked **age verification 18+ (not a cookie banner)** and "Postavit vlastní Plnolet" (design doc https://claude.ai/artifact/7DfoV89N5sURyWpYq5U4ar). Phase 0 = test mode only; live needs the trade licence + Bank iD / mojeID contracts (CLAUDE §13d: no company yet, nothing paid).
- `quantecode.com/plnolet` (service page, `PLNOLET_PATHS`, Czech, own look in `app/plnolet/plnolet.css`, every selector `.pn`, tokens only), `/plnolet/ucet` (merchant account, Clerk), `/plnolet/v/<ses_…>` (shopper's window — proxy skips Clerk there and on /plnolet; no Quante chrome). Widget `public/plnolet/widget.js` (`Plnolet.verify(url)`, popup + postMessage to the return_url's origin, redirect fallback).
- Merchant API `POST/GET /api/plnolet/v1/sessions[/id]`, Bearer `plt_test_…` / `plt_live_…` (sha256 stored, exempt from cookie CSRF). return_url only on the merchant's own https domains. The merchant must read the result from the API, never trust the browser.
- Ways to prove the age: Bank iD / mojeID over OIDC (`lib/plnolet/providers.ts` + `oidc.ts`, on only with `PLNOLET_{MOJEID,BANKID}_CLIENT_ID/SECRET`; only on live sessions), test buttons on test sessions, and the **age pass** = a passkey (`lib/plnolet/webauthn.ts`, ES256/RS256, attestation none) saved right after a real check in the same browser (signed `pn_issue` cookie), valid 365 days, knows only over18/over21. Live keys need `PLNOLET_LIVE=1` + a provider + `plnolet_merchants.live_enabled` (operator). `PLNOLET_SECRET` (else derived from the Clerk secret), `PLNOLET_ORIGIN` moves the shopper pages (passkeys are bound to that host).
- **Never store a shopper's identity**: claims are read once in the callback, turned into over18/over21, dropped; tables (`supabase/migration-plnolet.sql`, service role, fails closed) hold only result, method, time. Prices only in `lib/plnolet/pricing.ts` (proposed, `PLNOLET_PAID=false`). Tested in `__tests__/plnolet.test.mjs`.
- Not built yet: Quante store integration (`ageRestricted` products + checkout gate — waits for the scaffold 7 checkout fix to merge), webhooks, document scan, billing, plnolet.cz host.

## 13t. Free audit + sample panel (2026-12-01)

- Owner: on assetradigital.agency and the Quante pages a panel glides in shortly after arrival: „Zašlete nám svůj web nebo e-shop a my vám obratem pošleme, jak by mohl vypadat lépe.“ Address + e-mail + consent → `POST /api/audit` (BotID, honeypot, min fill time, per-IP / global limits, same address + e-mail within 7 days = no second row) → table `audit_requests` (`supabase/migration-audit-requests.sql`, service role only) + e-mail to `LEAD_NOTIFY_EMAIL` with Reply-To = visitor and a Qscan link. Nothing is ever e-mailed to the visitor's address by the platform; the owner replies with the sample. Admin → Free audits (`AuditAdmin.tsx`, `/api/admin/audit`): status, sample link.
- `AuditOffer.tsx` (mounted in `app/(site)/layout.tsx`), styles `app/(site)/audit-offer.css` (`.ad .au-*`, keyframes `ad-au-`), rules + cs/en copy `lib/assetra/audit.ts`. Desktop: card bottom-left, opens by itself once idle (never steals focus); phones: only a pill (above the Qgent button on website pages), the form is a bottom sheet after a tap. Esc / tap outside folds to the pill, × hides it for good (`ad:audit-offer:v1`), never auto-opens after a sent request or on legal pages; on quantecode.com it waits for the cookie bar's answer (`CONSENT_CHANGED_EVENT`). `#audit` in a link opens it anywhere. Green on Quante pages (`.ad-q`). Tested in `__tests__/audit-offer.test.mjs`.
