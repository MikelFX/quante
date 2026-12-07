// Qads liquid look — the one way both renderers (mercury headings, studio backdrop) ask for WebGL.
// Software renderers are refused: the shaders would crawl there, and Chrome's software compositor
// mirrors the holes it cuts into a WebGL canvas that sits behind opaque elements. Such a device
// keeps the CSS fallback. `localStorage['qads:liquid'] = 'force'` lifts the rule and pins the full
// quality (pace.ts would step it down) — for screenshots taken in headless browsers, which only
// have a slow software GL.

export function liquidContext(canvas: HTMLCanvasElement, attrs: WebGLContextAttributes): WebGL2RenderingContext | null {
  try {
    return canvas.getContext('webgl2', { ...attrs, failIfMajorPerformanceCaveat: !liquidForced() })
  } catch {
    return null
  }
}

/** `localStorage['qads:liquid'] = 'force'`: the full look whatever the machine says of itself. */
export function liquidForced(): boolean {
  try { return window.localStorage.getItem('qads:liquid') === 'force' } catch { return false }
}
