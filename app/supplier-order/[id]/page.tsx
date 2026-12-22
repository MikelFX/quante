// /supplier-order/<id>?t=<token> — the page a supplier opens from its order e-mail (CLAUDE.md §13r):
// what to ship, and a form for the tracking number (or why it can't ship). No account: the link's
// token is the key. Czech: the suppliers are Czech wholesalers. Never indexed, no referrer (the
// token is in the address).
import type { Metadata } from 'next'
import { supplierOrderView } from '@/lib/suppliers/dispatch'
import { SupplierOrderForm } from './SupplierOrderForm'
import './order.css'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Objednávka k odeslání',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

export default async function SupplierOrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string }> }) {
  const [{ id }, { t }] = await Promise.all([params, searchParams])
  const view = await supplierOrderView(id, t)
  if (!view) {
    return (
      <div className="so-page" lang="cs">
        <main>
          <h1>Odkaz neplatí</h1>
          <p>Otevřete prosím odkaz přímo z e-mailu s objednávkou, nebo odpovězte na ten e-mail obchodníkovi.</p>
        </main>
      </div>
    )
  }
  return (
    <div className="so-page" lang="cs">
      <main>
        <p>{view.supplierName}</p>
        <h1>Objednávka {view.storeName} č. {view.orderNumber}</h1>
        <p>Pro: {view.shipTo.name}, {view.shipTo.city}, {view.shipTo.country} (celá adresa je v e-mailu)</p>
        <div className="so-card">
          <table>
            <thead><tr><th>Kód</th><th>Název</th><th>Ks</th></tr></thead>
            <tbody>
              {view.items.map((l) => (
                <tr key={l.productId + (l.variantId ?? '')}><td>{l.externalId}</td><td>{l.name}</td><td>{l.quantity}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="so-card">
          {view.status === 'shipped' ? (
            <p className="so-ok">Odesláno, číslo zásilky {view.trackingCode}. Děkujeme.</p>
          ) : view.status === 'cannot' ? (
            <p>Označeno, že zboží odeslat nemůžete. Obchodník o tom ví.</p>
          ) : (
            <SupplierOrderForm id={view.id} token={t ?? ''} />
          )}
        </div>
      </main>
    </div>
  )
}
