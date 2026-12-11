import { qgentCard } from './card'

// Share image of /quante/qgent (Czech). English: /og/qgent/en.
export const dynamic = 'force-static'

export function GET() {
  return qgentCard('cs')
}
