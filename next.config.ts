import type { NextConfig } from "next";
import { withBotId } from 'botid/next/config';
import { APP_HOST_PATTERN, APP_ORIGIN, APP_PATHS, ENGLISH_SITE_PATHS, OLD_ADDRESSES, PLNOLET_PATHS, SITE_HOST_PATTERN, SITE_ORIGIN, SITE_PATHS } from './lib/domains';

// Baseline security headers for every platform response. Deliberately NO script-src
// CSP yet: Clerk, Stripe and Supabase need an allowlist rolled out in Report-Only
// first. frame-ancestors 'self' (+ X-Frame-Options for old browsers) stops other
// sites from framing the Studio / billing to clickjack paid actions, while the
// same-origin /preview/* iframe inside the Studio keeps working.
// /api/preview/component is excluded: it sets its own sandboxing CSP.
const securityHeaders = [
  { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), usb=()' },
]

// RFC 8288 Link header on every page: where an agent finds the machine-readable versions.
const AGENT_LINK_HEADER = [
  '</llms.txt>; rel="describedby"; type="text/plain"',
  '</.well-known/api-catalog>; rel="api-catalog"',
  '</api/agent/v1/openapi.json>; rel="service-desc"; type="application/openapi+json"',
  '</api/agent/v1/catalog>; rel="service-meta"; type="application/json"',
  '</api/mcp>; rel="mcp"',
].join(', ')

// "/x/:path*" as two rules: compiled into an absolute destination, an empty :path* leaves a
// trailing slash ("https://host/x/"), which then costs a second redirect.
function hostRedirects(paths: readonly string[], host: string, origin: string, statusCode: 301 | 308) {
  const has = [{ type: 'host' as const, value: host }]
  return paths.flatMap((p) => {
    const sources = p.endsWith('/:path*') ? [p.slice(0, -'/:path*'.length), p.slice(0, -1) + '+'] : [p]
    return sources.map((source) => ({ source, has, destination: origin + source, statusCode }))
  })
}

// The public web is one (owner 2026-12-22): the former product pages of quantecode.com and every older
// public address answer 301 with their new page on assetradigital.agency, in one hop. Previews and
// localhost serve the website on the same host, so there the path alone changes.
function movedPages() {
  const onApp = { has: [{ type: 'host' as const, value: APP_HOST_PATTERN }], statusCode: 301 as const }
  return [
    { source: '/', destination: SITE_ORIGIN + '/', ...onApp },
    { source: '/index.md', destination: SITE_ORIGIN + '/index.md', ...onApp },
    ...Object.entries(OLD_ADDRESSES).flatMap(([source, to]) => [
      { source, destination: SITE_ORIGIN + to, ...onApp },
      { source, destination: to, statusCode: 301 as const },
    ]),
  ]
}

// The C2PA library's native binary (lib/qads/provenance/c2pa.ts).
const C2PA_NATIVE = './node_modules/@contentauth/c2pa-node/dist/index.node'

// What a design is drawn from (lib/creator/composite.ts): the library fonts and the built-in stickers.
const CREATOR_FILES = ['./public/creator/fonts/*.ttf', './public/creator/stock/*.webp']

const nextConfig: NextConfig = {
  // The Qads community wall's light previews are made with the static ffmpeg binary
  // (lib/qads/community-preview.ts): loaded from node_modules at runtime and shipped with that route.
  // Qads outputs are signed with Content Credentials (lib/qads/provenance/c2pa.ts) by the native
  // C2PA library, loaded the same way: its binary (dist/index.node, required by a path the tracer
  // can't follow) ships with every route that stores an output.
  serverExternalPackages: ['ffmpeg-static', '@contentauth/c2pa-node'],
  outputFileTracingIncludes: {
    '/api/qads/community': ['./node_modules/ffmpeg-static/ffmpeg', C2PA_NATIVE],
    // Qads voice-overs (lib/qads/voice/run.ts): ffmpeg + our music beds + the Inter fonts the
    // captions are drawn with, in every route that may run one (the voice route, the results poll
    // and the Higgsfield webhook run waiting ones).
    '/api/qads/generations/[id]/voice': ['./node_modules/ffmpeg-static/ffmpeg', './public/qads/music/*.m4a', './public/qads/fonts/*', C2PA_NATIVE],
    '/api/qads/generations/[id]': ['./node_modules/ffmpeg-static/ffmpeg', './public/qads/music/*.m4a', './public/qads/fonts/*', C2PA_NATIVE],
    '/api/webhooks/higgsfield': ['./node_modules/ffmpeg-static/ffmpeg', './public/qads/music/*.m4a', './public/qads/fonts/*', ...CREATOR_FILES, C2PA_NATIVE],
    // Qads Editor (lib/qads/edit): ffmpeg (with libass) + the bundled Inter fonts it draws text with.
    '/api/qads/generations/[id]/edit': ['./node_modules/ffmpeg-static/ffmpeg', './public/qads/fonts/*', C2PA_NATIVE],
    // The sweep stores results the webhook missed (lib/qads/assets.ts → marked + signed).
    '/api/qads/cron/sweep-stuck': ['./node_modules/ffmpeg-static/ffmpeg', C2PA_NATIVE],
    // Content Creator (lib/creator): ffmpeg for frames, covers and the design's layer, the library
    // fonts its words are set in, the built-in stickers, C2PA marking — in every route that may finish a piece. Uploaded and
    // drawn graphics need ffmpeg only.
    '/api/creator/jobs': ['./node_modules/ffmpeg-static/ffmpeg', ...CREATOR_FILES, C2PA_NATIVE],
    '/api/creator/dress': ['./node_modules/ffmpeg-static/ffmpeg', ...CREATOR_FILES, C2PA_NATIVE],
    '/api/cron/creator': ['./node_modules/ffmpeg-static/ffmpeg', ...CREATOR_FILES, C2PA_NATIVE],
    '/api/creator/export': ['./node_modules/ffmpeg-static/ffmpeg', ...CREATOR_FILES, './public/samples/hlina-mlha.webp', C2PA_NATIVE],
    '/api/creator/ask': ['./node_modules/ffmpeg-static/ffmpeg', ...CREATOR_FILES, './public/samples/hlina-mlha.webp', C2PA_NATIVE],
    '/api/creator/brand': ['./node_modules/ffmpeg-static/ffmpeg'],
    '/api/creator/shop': ['./node_modules/ffmpeg-static/ffmpeg', ...CREATOR_FILES, './public/samples/hlina-mlha.webp', C2PA_NATIVE],
    '/api/creator/upload/confirm': ['./node_modules/ffmpeg-static/ffmpeg'],
    '/api/creator/assets': ['./node_modules/ffmpeg-static/ffmpeg'],
  },
  // The Qads routes trace the whole project (process.cwd() paths in the voice / edit code), so the
  // site's big marketing videos (public/*.mp4, served by the CDN, never read by a route) rode along:
  // with ffmpeg + the C2PA library they would pass Vercel's 250 MB function limit. Keys match every
  // route that contains them; the glob is top-level only (public/qads/** stays); the product pages'
  // clips (public/produkty) are left out the same way.
  outputFileTracingExcludes: {
    '/api/qads': ['./public/*.mp4', './public/produkty/*.mp4'],
    '/api/webhooks/higgsfield': ['./public/*.mp4', './public/produkty/*.mp4', './.git/**/*'],
    // Content Creator reads temporary files by name, which the tracer takes for the whole folder with
    // .git in it: 125 MB in Vercel's clone, and the build fails on the 250 MB limit.
    '/api/creator': ['./public/*.mp4', './public/produkty/*.mp4', './.git/**/*'],
    '/api/cron/creator': ['./public/*.mp4', './public/produkty/*.mp4', './.git/**/*'],
  },
  async headers() {
    return [
      { source: '/((?!api/preview/component).*)', headers: securityHeaders },
      // Agents (lib/agents): every page points at the machine-readable layer (RFC 8288 Link).
      { source: '/((?!api/|_next/).*)', headers: [{ key: 'Link', value: AGENT_LINK_HEADER }] },
      // The page's language for crawlers that don't run the root layout's lang script (lib/domains.ts
      // pageLang): Plnolet is Czech, the pages of app/(home) English. The other
      // website pages follow the visitor's language (lib/site-lang.ts): proxy.ts sends their
      // Content-Language with the variant.
      ...PLNOLET_PATHS.map((source) => ({ source, headers: [{ key: 'Content-Language', value: 'cs' }] })),
      ...ENGLISH_SITE_PATHS.map((source) => ({ source, headers: [{ key: 'Content-Language', value: 'en' }] })),
    ]
  },
  async rewrites() {
    return {
      beforeFiles: [],
      // The agent layer (lib/agents, owner 2026-11-05): same files on both hosts, served by /api/agent/*.
      afterFiles: [
        { source: '/robots.txt', destination: '/api/agent/robots' },
        { source: '/llms.txt', destination: '/api/agent/llms' },
        { source: '/llms-full.txt', destination: '/api/agent/llms-full' },
        { source: '/.well-known/:file*', destination: '/api/agent/well-known/:file*' },
        // The Qbox MCP connector address people paste into Claude (lib/qbox/oauth.ts).
        { source: '/qbox/mcp', destination: '/api/qbox/v1/connector' },
        // IndexNow key file (lib/agents/indexnow.ts), only when INDEXNOW_KEY is set at build time.
        ...(/^[A-Za-z0-9-]{8,128}$/.test(process.env.INDEXNOW_KEY?.trim() ?? '') ? [{ source: `/${process.env.INDEXNOW_KEY!.trim()}.txt`, destination: '/api/agent/indexnow-key' }] : []),
      ],
      fallback: [],
    }
  },
  async redirects() {
    return [
      ...movedPages(),
      // Domain split (lib/domains.ts): the website lives on assetradigital.agency, the app on
      // quantecode.com. Each host sends the other surface's paths across; /api/* never moves.
      // Previews and localhost match neither host and keep serving both surfaces.
      ...hostRedirects(SITE_PATHS.filter((p) => p !== '/'), APP_HOST_PATTERN, SITE_ORIGIN, 301),
      ...hostRedirects(APP_PATHS, SITE_HOST_PATTERN, APP_ORIGIN, 308),
      // Qads moved out of the Studio (was /project/:id/ads/...) and into a
      // standalone generator at /qads that doesn't tie to a specific project.
      // 308 (permanent, preserves method) rather than 307 so search engines +
      // deep links from old emails / OG previews permanently forward.
      { source: '/project/:id/ads', destination: '/qads', permanent: true },
      { source: '/project/:id/ads/:path*', destination: '/qads', permanent: true },
      // The old /domains page: buying a domain lives in the Studio now (Publish tab).
      { source: '/domains', destination: '/dashboard/domains', permanent: true },
    ]
  },
};

// Vercel BotID: invisible bot check for the public AssetraDigital endpoints (instrumentation-client.ts
// lists them; the routes call checkBotId()).
export default withBotId(nextConfig);
