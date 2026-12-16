import { qgentCard } from '../card'

// Share image of /quante/qgent in English, German and Russian (?lang=).
export const dynamic = 'force-static'

export function GET() {
  return qgentCard('en')
}
