import { Button, CheckList, InView, Pill, SectionLabel, SectionTitle, Sub, delay } from '@ad/ui'
import { L, t, tf } from '@/content/assetra/i18n'
import { beforeAfter, proPages, renewalPrices, webRenewal, type ProPage } from '@/content/assetra/pro'
import { SimilarCta } from '../products/SimilarCta'
import { Contact } from '../home/sections'
import { BeforeAfter } from './BeforeAfter'

// „Nový web místo zastaralého“ (owner 2026-12-18, content/assetra/pro.ts): the homepage card and the
// personal page /pro/<firma>. Prices only from the /web-eshop price list (renewalPrices). Styles .rw-*,
// .ba-*, .pro-* at the end of packages/ui/styles/hrana.css.

const needOf = (plan: ProPage['plan']) => (plan === 'E-shop' ? 'E-shop' : 'Firemní web')

/** Price block: 0 Kč upfront, from N Kč a month incl. hosting + upkeep, or once. */
function RenewalPrice({ plan }: { plan: ProPage['plan'] }) {
  const p = renewalPrices(plan)
  return (
    <div className="rw-price">
      <p className="rw-up"><b>{p.upfront}</b> {t('předem')}</p>
      <p className="rw-mo"><span>{t('od')}</span> <b>{p.monthly}</b> <span>{t('Kč měsíčně')}</span></p>
      <p className="rw-inc">{tf('Hosting, správa a drobné úpravy v ceně · minimálně {n} měsíců', { n: p.months })}</p>
      <p className="rw-once">{tf('nebo jednorázově od {price} Kč', { price: p.oneOff })}</p>
    </div>
  )
}

function slider(page: ProPage, note?: string) {
  const s = L(page.shots)
  return (
    <BeforeAfter before={page.shots.before} after={page.shots.after} beforeAlt={s.beforeAlt} afterAlt={s.afterAlt} labels={L(beforeAfter)} note={note} />
  )
}

/** Homepage card, right under the six AI services. */
export function RenewalCard() {
  const w = L(webRenewal)
  const sample = proPages.find((p) => p.sample)!
  return (
    <InView className="w rw" id="novy-web">
      <article className="rw-card glass spot rv" data-web-renewal>
        <div className="rw-txt">
          <span className="rw-k">{w.kicker}</span>
          <h3>{w.title}</h3>
          <p>{w.text}</p>
          <CheckList items={w.checks} className="rw-checks" />
          <RenewalPrice plan="Web" />
          <div className="ctas">
            <SimilarCta need="Firemní web" message={w.message} label={w.cta} via="pro" />
            <Button href={w.moreHref}>{w.more}</Button>
          </div>
        </div>
        <div className="rw-vis">{slider(sample, w.sampleNote)}</div>
      </article>
    </InView>
  )
}

/** /pro/<firma>: the business's site next to our proposal, a short note, the offer and the form. */
export function ProPageView({ page }: { page: ProPage }) {
  const p = L(page)
  const need = needOf(page.plan)
  return (
    <>
      <InView className="sec mod-top pro-top" initial>
        <div className="w">
          <Pill badge={page.sample ? t('Ukázka') : t('Pro vás')}>{page.company}</Pill>
          <SectionTitle as="h1">{tf('Nový web pro {company}', { company: page.company })}</SectionTitle>
          <div className="pro-note rv" style={delay(0.1)}>
            <p>{p.greeting}</p>
            <p>{p.intro}</p>
            <p className="pro-sign">Michal Svoboda · AssetraDigital</p>
          </div>
          <div className="pro-stage rv" style={delay(0.2)}>
            {slider(page, page.sample ? t(webRenewal.sampleNote) : tf('Současný web {url}, snímek z {date}', { url: page.oldUrl ?? '', date: page.shotDate }))}
          </div>
          <div className="ctas rv" style={delay(0.3)}>
            <SimilarCta need={need} message={p.message} label={t('Chci nový web')} via="pro" beam />
            <Button href="/web-eshop">{t('Jak pracujeme')}</Button>
          </div>
        </div>
      </InView>
      <InView className="sec" id="co-se-zmeni">
        <div className="w">
          <SectionLabel num="01">{t('Co se změní')}</SectionLabel>
          <SectionTitle>{t('Co návrh řeší')}</SectionTitle>
          <ul className="cs-ba pro-changes">
            {p.changes.map((c, i) => (
              <li key={c.title} className="glass rv" style={delay(0.06 * i)}>
                <b>{c.title}</b>
                <span className="cs-b"><i>{t('Dnes')}</i>{c.before}</span>
                <span className="cs-a"><i>{t('Nově')}</i>{c.after}</span>
              </li>
            ))}
          </ul>
        </div>
      </InView>
      <InView className="sec" id="cena">
        <div className="w">
          <div className="cs-cta pro-offer glass rv">
            <div>
              <SectionLabel num="02">{t('Cena')}</SectionLabel>
              <SectionTitle>{t('Bez vstupní investice')}</SectionTitle>
              <Sub>{t('Návrh nového webu ukážeme zdarma. Když se vám bude líbit, web postavíme a dál se o něj staráme za měsíční paušál. Doména, kód i data zůstávají vaše.')}</Sub>
              <div className="ctas">
                <SimilarCta need={need} message={p.message} label={t('Chci nový web')} via="pro" />
                <Button href="/web-eshop#cenik">{t('Ceník webů')}</Button>
              </div>
            </div>
            <RenewalPrice plan={page.plan} />
          </div>
        </div>
      </InView>
      <Contact num="03" />
    </>
  )
}
