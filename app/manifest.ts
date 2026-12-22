import type { MetadataRoute } from 'next'

// Web app manifest (/manifest.webmanifest), linked from every page on both hosts. Its icons are the
// pixel-A tiles from scripts/brand-icons.py — what Android, Chrome and Google use for the brand.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'AssetraDigital',
    short_name: 'Assetra',
    description: 'Online stores, built and grown with AI. We build it for you, or give you the tools.',
    start_url: '/',
    display: 'browser',
    background_color: '#faf6ee',
    theme_color: '#faf6ee',
    icons: [
      { src: '/icon1.png', sizes: '96x96', type: 'image/png' },
      { src: '/icon2.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
