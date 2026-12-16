import Link from 'next/link'
import { BinaryStrip, GiantWordmark, InView, Logo, ParticleZone, Todo } from '@ad/ui'
import { company, contact, legalPages } from '@/content/assetra/site'
import { productLinks, quanteHome } from '@/content/assetra/modules'
import { kapsa, kapsaStatusLabel } from '@/content/assetra/kapsa'
import { elSklad } from '@/content/assetra/el-sklad'
import { docThink } from '@/content/assetra/docthink'
import { ASSETRA_MODULE_PAGES, productBySlug } from '@/content/assetra/products'
import { uiCopy } from './quante/ui-copy'
import { L, t } from '@/content/assetra/i18n'
import { webLang } from '@/lib/web-lang'

type FooterProduct = { label: string; href: string; badge?: string; dev?: boolean }

// Two groups, the same headings as the „Produkty“ menu (owner 2026-12-05: Quante's Q products apart from the rest).
// Quante: the overview + every module with its highlight (content/assetra/modules.ts); a module with a landing
// on this website (content/assetra/products.ts) links to it, the rest to quantecode.com.
const quanteProducts = (): FooterProduct[] => [
  { label: 'Quante', href: quanteHome() },
  ...productLinks().map((p) => ({ label: p.name, href: ASSETRA_MODULE_PAGES[p.slug] ?? p.href, badge: p.badge && t(p.badge), dev: p.dev })),
]
// Our own apps outside Quante with a page on this website (content/assetra/kapsa.ts, el-sklad.ts, docthink.ts).
const otherProducts = (): FooterProduct[] => [
  { label: kapsa.name, href: kapsa.path, badge: kapsa.status === 'dev' ? t(kapsaStatusLabel()) : undefined, dev: kapsa.status === 'dev' },
  { label: elSklad.name, href: elSklad.path },
  { label: docThink.name, href: docThink.path },
  { label: productBySlug('branka')!.name, href: productBySlug('branka')!.path },
  { label: t('Všechny produkty'), href: '/produkty' },
]
const productGroups = () => [
  { id: 'ft-quante', title: uiCopy(webLang()).productsOfQuante, items: quanteProducts() },
  { id: 'ft-dalsi', title: t('Další naše produkty'), items: otherProducts() },
]

export function SiteFooter() {
  return (
    <InView as="footer" className="ft" id="paticka">
      <div className="w">
        <div className="ftg ftg-5">
          <div>
            <Logo href="#top" label={t('Assetra Digital, nahoru')} />
            <p>{company.name}</p>
          </div>
          <dl className="ftd">
            <div><dt>{t('Kontakt')}</dt><dd>{company.person}</dd></div>
            <div><dt>{t('Adresa')}</dt><dd>{company.seat ?? <Todo>[{t('adresa')}]</Todo>}</dd></div>
            <div><dt>E-mail</dt><dd>{contact.email ? <a href={'mailto:' + contact.email}>{contact.email}</a> : <Todo>[e-mail]</Todo>}</dd></div>
          </dl>
          {productGroups().map((g) => (
            <nav key={g.id} className="ftl ftp" aria-labelledby={g.id}>
              <p className="ftk" id={g.id}>{g.title}</p>
              {g.items.map((p) => (
                <Link key={p.href} href={p.href}>
                  {p.label}
                  {p.badge && <span className={'ftn' + (p.dev ? ' ftn-dev' : '')}>{p.badge}</span>}
                </Link>
              ))}
            </nav>
          ))}
          <nav className="ftl" aria-labelledby="ft-dokumenty">
            <p className="ftk" id="ft-dokumenty">{t('Dokumenty')}</p>
            {L(legalPages).map((p) => <Link key={p.slug} href={'/' + p.slug}>{p.title}</Link>)}
            {/* The page for AI agents and the people who send them (owner 2026-12-14: he couldn't find it). */}
            <Link href="/agents">{t('Pro AI agenty')}</Link>
          </nav>
        </div>
      </div>
      <div className="w">
        <ParticleZone className="pz-f" shapes={['@logo', '@sphere']} />
      </div>
      <BinaryStrip text="AI/SOFTWARE/CRM/WEB/E-SHOP/" />
      <GiantWordmark />
      <div className="w ftb">
        <span>© 2026 {company.name}</span>
        <a href="#top">{t('Nahoru ↑')}</a>
      </div>
    </InView>
  )
}
