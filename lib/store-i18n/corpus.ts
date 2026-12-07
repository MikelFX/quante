// The texts a code-gen store shows, read from its own source files (CLAUDE.md §13zh): what the
// platform translates once into the store's other languages. In the browser the store's translator
// looks up every text node and a few attributes (alt, title, placeholder, aria-label) in a dictionary
// of [text, translation] pairs, whitespace-normalized; a text built from pieces (`${n} kusů`,
// 'Celkem: ' + price) is a pattern with {0}, {1} … where the changing parts go.
//
// Pure: TypeScript's parser and nothing else, so __tests__/store-i18n.test.mjs feeds it strings.
// It errs on the side of including a string — a string that is never shown costs a few tokens; a
// shown one that is missed stays untranslated. What it leaves out on purpose: imports, types, class
// names and styles, addresses and ids, comparisons, and the arguments of calls that take codes
// (t(), fetch(), cn(), localStorage …). The fixed words of the store (lib/i18n.ts) are translated by
// people and are not here.

import ts from 'typescript'

export const CORPUS_MAX_TEXTS = 4000
export const CORPUS_MAX_CHARS = 250_000
const MAX_PLACEHOLDERS = 4

/** A file whose texts are the store's own (the caller passes the platform's locked files). */
export function corpusFile(path: string, locked: ReadonlySet<string>): boolean {
  if (locked.has(path)) return false
  if (!/\.(tsx?|jsx?)$/.test(path) || /\.d\.ts$/.test(path)) return false
  if (!/^(app|components|data|lib)\//.test(path)) return false
  if (/^lib\/store\//.test(path) || /^app\/api\//.test(path)) return false
  return true
}

/** Order of reading (the caps keep the first): what every page shows, then pages, then the rest. */
function filePriority(p: string): number {
  if (p === 'data/config.ts') return 0
  if (p === 'app/layout.tsx' || p.startsWith('components/layout/')) return 1
  if (p === 'app/page.tsx' || /^components\/store\/Home/.test(p)) return 2
  if (p === 'data/products.ts') return 3
  if (p.startsWith('app/')) return 4
  if (p.startsWith('components/')) return 5
  if (p.startsWith('data/')) return 6
  return 7
}

export function normText(s: string): string {
  return String(s ?? '').replace(/\s+/g, ' ').trim()
}

// ─── What counts as a shown text ─────────────────────────────────────────────────────────────

const CLASS_TOKEN = /^!?-?[a-z0-9]+(?:[-:/.[\]#%()'_,][a-z0-9[\]#%()'_.,/:-]*)*$/
const UTILITY_WORDS = new Set([
  'flex', 'grid', 'block', 'inline', 'hidden', 'contents', 'table', 'relative', 'absolute', 'fixed', 'sticky', 'static',
  'italic', 'underline', 'uppercase', 'lowercase', 'capitalize', 'truncate', 'container', 'group', 'peer', 'border',
  'rounded', 'shadow', 'transition', 'grow', 'shrink', 'invisible', 'visible', 'isolate', 'prose', 'antialiased', 'ring', 'outline',
])

/** „flex items-center gap-2“, „hidden md:block“: Tailwind classes, not words. */
export function looksLikeClassList(s: string): boolean {
  const tokens = normText(s).split(' ').filter((t) => !/^\{\d\}$/.test(t))
  if (!tokens.length) return false
  let codeish = 0
  for (const t of tokens) {
    if (!CLASS_TOKEN.test(t)) return false
    if (/[-:/[\]]/.test(t) || UTILITY_WORDS.has(t)) codeish++
  }
  return codeish > 0 && codeish >= tokens.length / 2
}

function singleWord(w: string, displayKey: boolean): boolean {
  if (/[/\\_=<>{}[\]|`~^*#@$;]/.test(w)) return false // a path, code, a handle
  if (/^\p{Ll}+\p{Lu}/u.test(w)) return false // camelCase
  if (/^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(w)) return false // kebab-case
  if (/\.\p{L}/u.test(w)) return false // file.ext, a.b
  if (/\d/.test(w)) return displayKey
  if (/^[A-Z]+$/.test(w)) return w.length >= 5 // NOVINKA yes, CZK / GET no
  if (/^\p{Lu}[\p{Ll}\p{M}'’-]*[.!?:…]?$/u.test(w)) return true // Capitalized
  if (/[^\x00-\x7F]/.test(w) && /^[\p{L}\p{M}'’-]+[.!?:…]?$/u.test(w)) return true // a word beyond ASCII
  return displayKey && /^[\p{L}\p{M}'’-]+[.!?:…]?$/u.test(w)
}

const CSS_WORDS = new Set([
  'solid', 'dashed', 'dotted', 'double', 'none', 'auto', 'inherit', 'initial', 'unset', 'transparent', 'currentcolor',
  'center', 'left', 'right', 'top', 'bottom', 'inset', 'normal', 'bold', 'bolder', 'lighter', 'italic', 'uppercase',
  'lowercase', 'capitalize', 'nowrap', 'pointer', 'block', 'inline', 'inline-block', 'inline-flex', 'flex', 'grid', 'hidden',
  'absolute', 'relative', 'fixed', 'sticky', 'ease', 'ease-in', 'ease-out', 'ease-in-out', 'linear', 'infinite', 'both',
  'forwards', 'backwards', 'alternate', 'cover', 'contain', 'repeat', 'no-repeat', 'space-between', 'space-around',
  'space-evenly', 'column', 'row', 'wrap', 'visible', 'scroll', 'border-box', 'content-box', '!important', 'to', 'at',
  'circle', 'ellipse', 'start', 'end', 'middle', 'baseline', 'stretch', 'serif', 'sans-serif', 'monospace', 'system-ui',
  'fit-content', 'max-content', 'min-content', 'transform', 'opacity', 'color', 'background', 'all', 'width', 'height',
  'box-shadow', 'filter', 'smooth', 'underline', 'line-through',
])

/** „1px solid var(--color-border)“, „0.6rem 1.1rem“: a CSS value. */
export function looksLikeCss(s: string): boolean {
  const tokens = normText(s).replace(/,/g, ' ').split(' ').filter(Boolean)
  return tokens.length > 0 && tokens.every((raw) => {
    const x = raw.replace(/^\(+/, '').replace(/\)+[;]?$/, '')
    return x === '' ||
      /^-?[\d.]+(px|rem|em|vh|vw|vmin|vmax|dvh|svh|lvh|%|fr|deg|turn|ms|s|ch|ex|pt|x)?$/i.test(x) ||
      /^#[0-9a-f]{3,8}$/i.test(x) ||
      /^(var|calc|min|max|clamp|rgba?|hsla?|url|linear-gradient|radial-gradient|conic-gradient|repeat|minmax|translate[xyz3d]*|rotate[xyz]*|scale[xyz]*|cubic-bezier|steps|blur|brightness|saturate|drop-shadow|color-mix|env)\(/i.test(x) ||
      /^--[\w-]+$/.test(x) ||
      CSS_WORDS.has(x.toLowerCase())
  })
}

/** Worth translating: words a person reads, not a code, a class list, an address or a number. */
export function looksLikeText(raw: string, displayKey = false): boolean {
  const t = normText(raw)
  if (t.length < 2 || t.length > 5000) return false
  const bare = t.replace(/\{\d\}/g, ' ')
  const letters = (bare.match(/\p{L}/gu) ?? []).length
  if (letters < 2) return false
  if (/^(https?:\/\/|www\.|mailto:|tel:|\/|#|\.\.?\/)/i.test(t)) return false
  if (/^\S+@\S+\.\S+$/.test(t)) return false
  const nonSpace = bare.replace(/\s+/g, '').length
  if (nonSpace && letters / nonSpace < 0.4) return false
  if (looksLikeClassList(t) || looksLikeCss(t)) return false
  if (/^[\w$.-]+\(.*\)$/.test(t)) return false // rgba(…), var(--x), calc(…)
  if (!/\s/.test(t)) return singleWord(t, displayKey)
  return true
}

// ─── HTML entities in JSX text (React decodes them) ─────────────────────────────────────────

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…',
  laquo: '«', raquo: '»', bdquo: '„', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', sbquo: '‚', copy: '©',
  reg: '®', trade: '™', euro: '€', times: '×', middot: '·', bull: '•', deg: '°', shy: '­', thinsp: ' ',
}

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m
    }
    return ENTITIES[e.toLowerCase()] ?? m
  })
}

// ─── Where a string is not shown ────────────────────────────────────────────────────────────

/** Object keys whose value is never shown (ids, addresses, styles …). */
const SKIP_KEYS = new Set([
  'id', 'key', 'slug', 'href', 'src', 'srcSet', 'url', 'path', 'route', 'pathname', 'image', 'images', 'img', 'imgs',
  'photo', 'photos', 'picture', 'thumbnail', 'thumb', 'poster', 'video', 'videos', 'logo', 'logoUrl', 'logoText', 'icon',
  'variant', 'type', 'kind', 'as', 'size', 'sizes', 'color', 'className', 'class', 'currency', 'language', 'lang', 'locale',
  'country', 'countryCode', 'sku', 'gtin', 'ean', 'email', 'phone', 'tel', 'street', 'city', 'zip', 'postalCode',
  'ico', 'dic', 'vat', 'vatId', 'taxId', 'iban', 'bankAccount', 'instagram', 'facebook', 'tiktok', 'twitter', 'youtube',
  'linkedin', 'pinterest', 'handle', 'username', 'target', 'rel', 'method', 'mode', 'status', 'state', 'format', 'layout',
  'align', 'position', 'width', 'height', 'ratio', 'aspect', 'aspectRatio', 'weight', 'fontWeight', 'transform',
  'transition', 'animation', 'easing', 'duration', 'delay', 'gap', 'radius', 'rounded', 'shadow',
  'opacity', 'zIndex', 'anchor', 'hash', 'query', 'param', 'params', 'field', 'inputMode', 'autoComplete', 'role',
  'htmlFor', 'ref', 'element', 'component', 'font', 'fontFamily', 'heading_font', 'accent', 'bg', 'background',
  'mime', 'mimeType', 'encoding', 'charset', 'domain', 'host', 'origin', 'api', 'endpoint', 'token', 'secret',
])
/** Keys whose whole value is code (styles, theme, page metadata only robots read). */
const SKIP_SUBTREE_KEYS = new Set([
  'style', 'styles', 'sx', 'css', 'design', 'colors', 'colours', 'palette', 'fonts', 'theme', 'tokens', 'classNames',
  'openGraph', 'twitter', 'icons', 'robots', 'alternates', 'viewport', 'other', 'verification', 'manifest', 'metadataBase',
])
/** Inline-style properties outside a `style` object (const box = { padding: …, border: … }). */
const CSS_KEY = /^(padding|margin|border)(Top|Bottom|Left|Right|Inline|Block)?(Width|Color|Style|Radius)?$|^border(Top|Bottom)(Left|Right)Radius$|^background(Color|Image|Size|Position|Repeat|Clip)?$|^outline(Offset|Color|Width|Style)?$|^grid(TemplateColumns|TemplateRows|Column|Row|Area|AutoFlow|AutoRows)?$|^flex(Direction|Wrap|Grow|Shrink|Basis|Flow)?$|^(transition|animation)(Duration|Delay|TimingFunction|Property|Name)?$|^transform(Origin)?$|^font(Size|Style|Variant)$|^(inset|letterSpacing|lineHeight|textTransform|textAlign|textDecoration|textShadow|textOverflow|textIndent|boxShadow|cursor|display|whiteSpace|wordBreak|verticalAlign|listStyle|filter|backdropFilter|WebkitBackdropFilter|clipPath|pointerEvents|userSelect|rowGap|columnGap|visibility|boxSizing|isolation|mixBlendMode|willChange|scrollBehavior|touchAction|appearance|caretColor|accentColor|zIndex|opacity|top|left|right|bottom|objectFit|objectPosition)$|^overflow[XY]?$|^(justify|align|place)(Content|Items|Self)$|^(min|max)(Width|Height)$/

/** Keys whose value is surely shown: a single lowercase word there is a text too. */
const DISPLAY_KEY = /^(name|title|label|text|heading|headline|subtitle|subheading|description|desc|summary|category|categories|collection|tags?|caption|cta|button|tagline|quote|author|question|answer|q|a|badge|placeholder|alt|note|message|content|body|copy|eyebrow|kicker|lead|intro|features?|benefits?|highlights?|options?|values?|items?|words?|unit|materials?)$|(Text|Label|Title|Heading|Caption|Description|Name)$/

/** JSX attributes of plain elements that people read. */
const ELEMENT_TEXT_ATTRS = new Set(['alt', 'title', 'placeholder', 'aria-label', 'aria-description', 'label'])
/** Props of components that are never shown. */
const SKIP_PROPS = new Set([
  'className', 'class', 'href', 'src', 'srcSet', 'id', 'key', 'ref', 'type', 'variant', 'size', 'as', 'icon', 'color',
  'slug', 'image', 'images', 'img', 'photo', 'logo', 'target', 'rel', 'style', 'sizes', 'priority', 'fill', 'width',
  'height', 'quality', 'loading', 'layout', 'objectFit', 'objectPosition', 'lang', 'dir', 'role', 'tabIndex', 'htmlFor',
  'method', 'action', 'encType', 'mode', 'align', 'position', 'columns', 'name', 'autoComplete', 'inputMode', 'pattern',
  'prefetch', 'scroll', 'replace', 'locale', 'currency', 'fetchPriority', 'decoding', 'crossOrigin', 'referrerPolicy',
  'viewBox', 'xmlns', 'd', 'stroke', 'strokeWidth', 'strokeLinecap', 'strokeLinejoin', 'transform', 'points', 'cx', 'cy', 'r',
])
/** Calls whose arguments are codes, never words people read. */
const SKIP_CALLS = new Set([
  't', 'tParts', 'fetch', 'require', 'import', 'querySelector', 'querySelectorAll', 'getElementById', 'getElementsByClassName',
  'getElementsByTagName', 'closest', 'matches', 'addEventListener', 'removeEventListener', 'dispatchEvent', 'getItem',
  'setItem', 'removeItem', 'getAttribute', 'setAttribute', 'hasAttribute', 'removeAttribute', 'toggleAttribute', 'stringify',
  'parse', 'split', 'join', 'replace', 'replaceAll', 'includes', 'startsWith', 'endsWith', 'indexOf', 'lastIndexOf', 'match',
  'matchAll', 'test', 'exec', 'search', 'padStart', 'padEnd', 'cn', 'clsx', 'twMerge', 'classNames', 'cva', 'cx', 'push',
  'prefetch', 'redirect', 'permanentRedirect', 'notFound', 'revalidatePath', 'revalidateTag', 'encodeURIComponent',
  'decodeURIComponent', 'encodeURI', 'decodeURI', 'parseInt', 'parseFloat', 'Number', 'Symbol', 'BigInt', 'log', 'warn',
  'debug', 'trace', 'assert', 'cookies', 'headers', 'get', 'has', 'set', 'delete', 'append', 'at', 'slice',
  'substring', 'substr', 'toLowerCase', 'toUpperCase', 'trim', 'localeCompare', 'normalize', 'createElement', 'getComputedStyle',
  'getPropertyValue', 'setProperty', 'removeProperty', 'scrollTo', 'scrollIntoView', 'postMessage', 'open', 'assign', 'atob',
  'btoa', 'toLocaleString', 'toLocaleDateString', 'toLocaleTimeString', 'NumberFormat', 'DateTimeFormat', 'PluralRules',
  'RelativeTimeFormat', 'Collator', 'ListFormat', 'DisplayNames', 'formatMoney', 'formatDate', 'useSearchParams', 'keyframes',
  'animate', 'useMotionValue', 'useTransform', 'useSpring', 'matchMedia', 'setTimeout', 'setInterval', 'requestAnimationFrame',
  'Image', 'loadScript', 'gtag', 'fbq', 'ttq',
])
const COMPARISONS = new Set([
  ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken, ts.SyntaxKind.LessThanToken, ts.SyntaxKind.GreaterThanToken,
  ts.SyntaxKind.LessThanEqualsToken, ts.SyntaxKind.GreaterThanEqualsToken, ts.SyntaxKind.InstanceOfKeyword, ts.SyntaxKind.InKeyword,
])

function keyName(name: ts.PropertyName | ts.BindingName | undefined): string | null {
  if (!name) return null
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name) || ts.isPrivateIdentifier(name)) return name.text
  if (ts.isComputedPropertyName(name) && ts.isStringLiteralLike(name.expression)) return name.expression.text
  return null
}

function calleeName(e: ts.Expression): string | null {
  if (ts.isIdentifier(e)) return e.text
  if (ts.isPropertyAccessExpression(e)) return e.name.text
  if (ts.isElementAccessExpression(e) && ts.isStringLiteralLike(e.argumentExpression)) return e.argumentExpression.text
  if (ts.isCallExpression(e)) return calleeName(e.expression)
  if (ts.isParenthesizedExpression(e) || ts.isNonNullExpression(e)) return calleeName(e.expression)
  return null
}

function tagName(el: ts.JsxOpeningLikeElement): { name: string; component: boolean } {
  const t = el.tagName
  const name = ts.isIdentifier(t) ? t.text : t.getText()
  return { name, component: !/^[a-z]/.test(name) || name.includes('.') }
}

// ─── Patterns ───────────────────────────────────────────────────────────────────────────────

type Piece = { text: string } | { hole: ts.Expression }

function templatePieces(t: ts.TemplateExpression): Piece[] {
  const out: Piece[] = [{ text: t.head.text }]
  for (const span of t.templateSpans) {
    out.push({ hole: span.expression })
    out.push({ text: span.literal.text })
  }
  return out
}

/** The operands of a + chain (a + b + c), left to right. */
function plusOperands(e: ts.Expression): ts.Expression[] {
  const inner = ts.isParenthesizedExpression(e) ? e.expression : e
  if (ts.isBinaryExpression(inner) && inner.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    return [...plusOperands(inner.left), ...plusOperands(inner.right)]
  }
  return [e]
}

function isStringish(e: ts.Expression): boolean {
  return ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e) || ts.isTemplateExpression(e)
}

/** Pieces → „text {0} text“ (null when it has too many holes). The holes are visited by the caller. */
function patternOf(pieces: Piece[]): string | null {
  let n = 0
  let out = ''
  for (const p of pieces) {
    if ('text' in p) out += p.text
    else {
      if (n >= MAX_PLACEHOLDERS) return null
      out += '{' + n++ + '}'
    }
  }
  return out
}

// ─── The walk ───────────────────────────────────────────────────────────────────────────────

interface Ctx {
  displayKey: boolean
  /** Inside the value of `brand` (the store's own name is not translated). */
  inBrand: boolean
}

export function extractFileTexts(path: string, source: string): string[] {
  const kind = /\.(tsx|jsx)$/.test(path) ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  const sf = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, kind)
  const out: string[] = []
  const add = (s: string, displayKey: boolean) => {
    const t = normText(s)
    if (looksLikeText(t, displayKey)) out.push(t)
  }

  const visit = (node: ts.Node, ctx: Ctx): void => {
    // Never shown: module paths, types, directives, enums.
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) || ts.isImportEqualsDeclaration(node)) return
    if (ts.isTypeNode(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node) || ts.isEnumDeclaration(node)) return
    if (ts.isExpressionStatement(node) && ts.isStringLiteral(node.expression)) return // 'use client'
    if (ts.isTaggedTemplateExpression(node) || ts.isRegularExpressionLiteral(node)) return
    if (ts.isCaseClause(node)) {
      node.statements.forEach((s) => visit(s, ctx))
      return
    }
    if (ts.isElementAccessExpression(node)) {
      visit(node.expression, ctx)
      return
    }
    if (ts.isBinaryExpression(node) && COMPARISONS.has(node.operatorToken.kind)) return
    if (ts.isNewExpression(node)) return
    if (ts.isCallExpression(node)) {
      const name = calleeName(node.expression)
      visit(node.expression, ctx)
      if (name && SKIP_CALLS.has(name)) return
      node.arguments.forEach((a) => visit(a, { ...ctx, displayKey: false }))
      return
    }

    // Object literals: values under known keys.
    if (ts.isPropertyAssignment(node)) {
      const k = keyName(node.name)
      if (k && SKIP_SUBTREE_KEYS.has(k)) return
      if (k && SKIP_KEYS.has(k)) return
      if (k && CSS_KEY.test(k) && !DISPLAY_KEY.test(k)) return
      if (k === 'name' && ctx.inBrand) return
      // A product's brand is a name; the store's `brand: { … }` holds its tagline too.
      if (k === 'brand' && !ts.isObjectLiteralExpression(node.initializer)) return
      visit(node.initializer, { displayKey: !!k && DISPLAY_KEY.test(k), inBrand: k === 'brand' })
      return
    }
    if (ts.isBindingElement(node)) {
      // A default value: ({ title = 'Vítejte' }) — shown.
      const k = keyName(node.propertyName ?? node.name)
      if (node.initializer) visit(node.initializer, { displayKey: !!k && DISPLAY_KEY.test(k), inBrand: false })
      if (!ts.isIdentifier(node.name)) visit(node.name, ctx)
      return
    }
    if (ts.isVariableDeclaration(node)) {
      const k = keyName(node.name)
      if (node.initializer) visit(node.initializer, { displayKey: !!k && DISPLAY_KEY.test(k), inBrand: false })
      if (!ts.isIdentifier(node.name)) visit(node.name, ctx)
      return
    }
    if (ts.isJsxExpression(node)) {
      // {'Doprava zdarma'} or {cond ? 'Skladem' : 'Vyprodáno'} between tags: shown.
      const child = ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent)
      if (node.expression) visit(node.expression, child ? { ...ctx, displayKey: true } : ctx)
      return
    }

    // JSX.
    if (ts.isJsxText(node)) {
      if (!node.containsOnlyTriviaWhiteSpaces) add(decodeEntities(node.text), true)
      return
    }
    if (ts.isJsxAttribute(node)) {
      const parent = node.parent.parent as ts.JsxOpeningLikeElement
      const { component } = tagName(parent)
      const name = ts.isIdentifier(node.name) ? node.name.text : node.name.getText()
      const shown = component
        ? !SKIP_PROPS.has(name) && !/^data-/.test(name) && (!/^aria-/.test(name) || name === 'aria-label')
        : ELEMENT_TEXT_ATTRS.has(name) || /^on[A-Z]/.test(name)
      if (!shown || !node.initializer) return
      const displayKey = DISPLAY_KEY.test(name) || ELEMENT_TEXT_ATTRS.has(name)
      if (ts.isStringLiteral(node.initializer)) add(decodeEntities(node.initializer.text), displayKey)
      else visit(node.initializer, { displayKey, inBrand: false })
      return
    }

    // Strings.
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      add(node.text, ctx.displayKey)
      return
    }
    if (ts.isTemplateExpression(node)) {
      const pattern = patternOf(templatePieces(node))
      if (pattern !== null) add(pattern, ctx.displayKey)
      node.templateSpans.forEach((s) => visit(s.expression, { ...ctx, displayKey: false }))
      return
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      const ops = plusOperands(node)
      if (ops.some(isStringish)) {
        const pieces: Piece[] = []
        for (const op of ops) {
          if (ts.isStringLiteral(op) || ts.isNoSubstitutionTemplateLiteral(op)) pieces.push({ text: op.text })
          else if (ts.isTemplateExpression(op)) pieces.push(...templatePieces(op))
          else pieces.push({ hole: op })
        }
        const pattern = patternOf(pieces)
        if (pattern !== null) add(pattern, ctx.displayKey)
        for (const p of pieces) if ('hole' in p) visit(p.hole, { ...ctx, displayKey: false })
        return
      }
    }
    ts.forEachChild(node, (c) => visit(c, ctx))
  }

  visit(sf, { displayKey: false, inBrand: false })
  return out
}

/** Every text of the store, once, in reading order, within the caps. */
export function extractCorpus(
  files: Record<string, string>,
  locked: ReadonlySet<string>,
  opts: { maxTexts?: number; maxChars?: number } = {},
): string[] {
  const maxTexts = opts.maxTexts ?? CORPUS_MAX_TEXTS
  const maxChars = opts.maxChars ?? CORPUS_MAX_CHARS
  const paths = Object.keys(files)
    .filter((p) => typeof files[p] === 'string' && corpusFile(p, locked))
    .sort((a, b) => filePriority(a) - filePriority(b) || a.localeCompare(b))
  const seen = new Set<string>()
  const out: string[] = []
  let chars = 0
  for (const p of paths) {
    let texts: string[]
    try {
      texts = extractFileTexts(p, files[p])
    } catch {
      continue // a file the parser cannot read is skipped, never the whole store
    }
    for (const t of texts) {
      if (seen.has(t)) continue
      if (out.length >= maxTexts || chars + t.length > maxChars) return out
      seen.add(t)
      out.push(t)
      chars += t.length
    }
  }
  return out
}

/** The labels of the merchant's own shipping methods (shown in the cart, typed in the Studio). */
export function shippingTexts(shipping: unknown): string[] {
  const methods = shipping && typeof shipping === 'object' ? (shipping as { methods?: unknown }).methods : null
  if (!Array.isArray(methods)) return []
  const out: string[] = []
  for (const m of methods) {
    const label = m && typeof m === 'object' ? (m as { label?: unknown }).label : null
    if (typeof label === 'string' && looksLikeText(label, true)) out.push(normText(label))
  }
  return out
}
