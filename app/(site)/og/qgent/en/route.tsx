import { qgentCard } from '../card'

// Share image of /en/qgent.
export const dynamic = 'force-static'

export function GET() {
  return qgentCard('en')
}
