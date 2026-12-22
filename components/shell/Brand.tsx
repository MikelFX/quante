// The mark and the name for pages that carry no .cm scope of their own (sign-in, /start, the app's
// bar). The same drawing as components/cream/bits.tsx Logo, sized by the font it is set in.
export function LogoMark() {
  return (
    <svg viewBox="0 0 56 64" aria-hidden="true">
      <rect width="56" height="64" rx="11" fill="currentColor" />
      <path d="M21.6 15.6h22.6v29.8h-8.8V30.7L19.7 49.4h-7.2v-3.7l17-21.2h-7.9z" fill="#faf6ee" />
    </svg>
  )
}

export function Brand({ size = 21 }: { size?: number }) {
  return (
    <span className="q-brand" style={{ fontSize: size }}>
      <LogoMark />
      <span><b>assetra</b>digital</span>
    </span>
  )
}
