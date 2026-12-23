// Content Creator — what a customer reads when the render model never delivered (pure). The provider's
// own words stay with the render (qads_items.error_message) and in the log. UNAVAILABLE is also for our
// own account with the provider running out: the customer can change nothing about it, so it says when
// to come back instead of asking for another input. Czech: app/creator/errors.ts (tested).
export const UNAVAILABLE = 'Creating is not available right now. Your credits were returned. Please try again later.'
export const RENDER_FAILED = 'The render failed. Your credits were returned.'

export function renderFailure(provider: string | null | undefined): string {
  return /^Higgsfield API (?:401|402|403|408|429|5\d\d)\b|\b(?:credits?|balance|quota|billing|payment|top[- ]?up|rate limit|too many requests|fetch failed|timed? ?out|unavailable)\b/i.test(provider ?? '') ? UNAVAILABLE : RENDER_FAILED
}

/** A render the provider never confirmed: the function died between booking it and sending it. */
export const UNSENT_MS = 6 * 60_000
/** Longest a piece may take from its start. Renders take minutes; after this nobody is waited for. */
export const GIVE_UP_MS = 90 * 60_000
