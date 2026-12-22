// @ad/ui: the building blocks shared by the website and the app. Styles: import
// '@ad/ui/styles/assetra.css' (structure) and '@ad/ui/styles/paper.css' (the cream look) in the
// surface layout and put `ad hr` on its root; the fonts are on <html> (./fonts.ts).
export * from './components/primitives'
export * from './components/blocks'
export * from './components/form'
export { InView } from './components/InView'
export { MotionToggle } from './components/toggles'
export { Segmented, ChipGroup } from './components/Segmented'
export { useMotionSetting, useMotionAllowed, setMotion } from './motion'
