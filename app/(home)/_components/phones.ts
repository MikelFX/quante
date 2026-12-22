// The phones on the homepage. The body is our own Blender render (public/home/run/<id>-body.webp), the
// screen is live HTML set into it: both use the same camera, so the numbers below are the render's own
// (one unit = 58 mm⁻¹ × 1 mm; frame 1000 × 1500, 75 mm lens, camera 24 units away). Change a pose only
// together with a new render.
export type PhoneId = 'hero' | 'mamut' | 'axiom' | 'koen'

export type PhoneSpec = {
  /** the phone's turn in the render, degrees: x, y, z */
  turn: readonly [number, number, number]
  /** where the cropped render sits in the 1000 × 1500 frame: x, y, width, height */
  crop: readonly [number, number, number, number]
  /** status bar + home indicator: dark ink on a light store, or white on a dark one */
  ink: 'dark' | 'light'
  /** what is behind the status bar = the store's own header color */
  top: string
  /** the cart badge as the store draws it: background, digit */
  badge: readonly [string, string]
  /** height of the store's page under its header, in points (the screen is 390 wide) */
  page: number
  /** where the shopper stops on the way down, in points */
  stops: readonly [number, number, number, number]
  /** the button they tap at the third stop: x, y on the page */
  tap: readonly [number, number]
  /** what the store writes on that button afterwards: a picture and its place (x, y, width, height) */
  after?: { src: string; at: readonly [number, number, number, number] }
  delay: number
}

export const PHONES: Record<PhoneId, PhoneSpec> = {
  hero: { turn: [-13, -22, -15], crop: [86.4, 212.8, 820.8, 1135.2], ink: 'dark', top: '#fdeee3', badge: ['#d97f12', '#fff'], page: 2259, stops: [0, 0, 850, 1500], tap: [332, 1277], delay: 2.6 },
  mamut: { turn: [-7, 22, -8], crop: [185.6, 167.2, 604, 1160.8], ink: 'dark', top: '#fbf6ec', badge: ['#d4842b', '#fff'], page: 3639, stops: [0, 560, 1300, 2790], tap: [344, 1720], delay: 0.8 },
  axiom: { turn: [-8, -7, 2], crop: [223.2, 193.6, 565.6, 1128], ink: 'light', top: '#0a0a0c', badge: ['#3d7bff', '#0a0a0c'], page: 4239, stops: [0, 600, 1860, 3440], tap: [312, 2299], delay: 2.4 },
  koen: { turn: [-7, -23, 8], crop: [212.8, 166.4, 600, 1160.8], ink: 'dark', top: '#fafaf8', badge: ['#2c3e50', '#fafaf8'], page: 2789, stops: [640, 640, 960, 1500], tap: [195, 1318], after: { src: '/home/run/koen-reserved.webp', at: [24, 1292, 342, 52] }, delay: 1.6 },
}

/** The phone seen straight on (flat-body.webp): its place in the frame. */
export const FLAT = [221.1, 186.7, 557.8, 1126.7] as const
