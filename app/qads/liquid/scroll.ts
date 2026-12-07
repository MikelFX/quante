// Qads liquid look — is the page being scrolled right now? Both loops (the studio behind the page
// and the mercury headings) hold still while it is (owner 2026-12-07: „když scrolluju tak se to
// seká“): a scroll frame belongs to the compositor, and every glass pane over a studio that just
// changed would have to be blurred again. They go on where they stopped once the page rests.
// One passive listener for the whole page; capture, so inner scrollers (the studio sheet) count too.

/** How long after the last scroll event the page still counts as scrolling (ms). */
export const SCROLL_IDLE_MS = 180

let last = -Infinity
let wired = false

export function watchScroll() {
  if (wired || typeof window === 'undefined') return
  wired = true
  window.addEventListener('scroll', () => { last = performance.now() }, { passive: true, capture: true })
}

/** True while something on the page scrolled within the last SCROLL_IDLE_MS (`now`: an animation frame's time). */
export function scrollingAt(now: number): boolean {
  return now - last < SCROLL_IDLE_MS
}
