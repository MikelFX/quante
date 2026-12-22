// Shared tag registry + slug helper for the product changelog.
// app/api/admin/changelog/route.ts validates against the same list.

export const CHANGELOG_TAGS = [
  'feature',
  'bugfix',
  'platform',
  'ai',
  'design',
  'domains',
  'reliability',
] as const

export type ChangelogTag = (typeof CHANGELOG_TAGS)[number]

export function isChangelogTag(value: unknown): value is ChangelogTag {
  return typeof value === 'string' && (CHANGELOG_TAGS as readonly string[]).includes(value)
}

/** The sticker each tag gets: its word and its color (`.q-tag[data-c]`, paper-app.css). */
export const TAG_LOOK: Record<ChangelogTag, { word: string; color: string }> = {
  feature:     { word: 'New', color: 'green' },
  bugfix:      { word: 'Fixed', color: 'peach' },
  platform:    { word: 'Under the hood', color: 'blue' },
  ai:          { word: 'AI', color: 'lilac' },
  design:      { word: 'Look', color: 'pink' },
  domains:     { word: 'Domains', color: 'blue' },
  reliability: { word: 'Reliability', color: 'yellow' },
}

export function slugify(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '') // strip combining diacritical marks
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}
