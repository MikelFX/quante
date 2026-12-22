// DRAFT — must be reviewed by a qualified lawyer before relying on this in
// production, especially given cross-border Stripe Connect payments and GDPR obligations.
//
// Prices (owner 2026-12-14: „Sladit Terms s ceníkem“): section 4 prints the very table the
// pricing page prints (toolPriceTable) plus the packs, the offer and the plans from
// lib/credit-packs.ts + lib/config.ts — never a typed number (__tests__/terms-pricing.test.mjs).
// Currency is USD as Stripe charges it; Kč only as an approximation. No VAT claim: whether VAT
// applies is not decided yet (no business registered, CLAUDE.md §13d).
// Czech and English: ?lang= → the q_lang cookie → Accept-Language (lib/quante-lang.ts).

import { cookies, headers } from 'next/headers'
import { operator, operatorIdentity, isFilled } from '@/lib/site-config'
import { buildMetadata } from '@/lib/seo'
import { LANG_COOKIE, pickLang, type QuanteLang } from '@/lib/quante-lang'
import { CREDIT_COSTS } from '@/lib/config'
import { LegalPage, Part } from '@/components/legal/Doc'
import { CREDIT_PROMO, isCreditPromoActive } from '@/lib/credit-packs'
import {
  czkRate, kredity, creditsEn, toolOffers, toolPriceTable, toolPricing, toolPricingEn,
  promoFirstDayCs, promoFirstDayEn, promoLastDayCs, promoLastDayEn,
} from '@/content/assetra/tool-pricing'

export const metadata = buildMetadata({
  title: 'Terms of Service',
  description: 'The terms for using the AssetraDigital tools: accounts, credits and prices, hosting, who owns the code, and what is not allowed.',
  path: '/terms',
})

const EFFECTIVE = { en: '1 July 2026', cs: '1. 7. 2026' }
const UPDATED = { en: '22 December 2026', cs: '22. 12. 2026' }

type Search = Promise<Record<string, string | string[] | undefined>>
const mesice = (n: number) => `${n} ${n === 1 ? 'měsíc' : n <= 4 ? 'měsíce' : 'měsíců'}`
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/** Every credit price, the packs and the plans — the same data the pricing section prints. */
function Prices({ lang }: { lang: QuanteLang }) {
  const en = lang === 'en'
  const p = en ? toolPricingEn : toolPricing
  const cr = en ? creditsEn : kredity
  const promo = isCreditPromoActive()
  return (
    <>
      <h3>{en ? 'Credit packs' : 'Balíčky kreditů'}</h3>
      <ul data-terms="packs">
        {p.packs.map((k) => (
          <li key={k.id}>
            {cr(k.standard)}{k.bonus > 0 && (en ? ` (${k.baseCredits} + ${k.bonus} bonus)` : ` (${k.baseCredits} + ${k.bonus} navíc)`)}: <strong>{k.price} USD</strong>
            {!en && <> (asi {k.czk})</>}
          </li>
        ))}
      </ul>
      {promo && (
        <p data-terms="promo">
          {en
            ? `Time-limited offer: from ${promoFirstDayEn()} to ${promoLastDayEn()} (Prague time) every pack comes with ${CREDIT_PROMO.percent} % more credits (of its base credits) at the same price. The offer applies to checkouts opened in that period.`
            : `Časově omezená nabídka: od ${promoFirstDayCs()} do ${promoLastDayCs()} (pražského času) dostanete ke každému balíčku o ${CREDIT_PROMO.percent} % kreditů víc (ze základních kreditů balíčku) za stejnou cenu. Platí pro platby zahájené v tomto období.`}
        </p>
      )}

      <h3>{en ? 'What each action costs' : 'Kolik stojí jednotlivé akce'}</h3>
      <div data-terms="table">
        {toolPriceTable(lang).map((g) => (
          <div key={g.slug}>
            <p><strong>{g.name}</strong></p>
            <ul>
              {g.rows.map((r) => (
                <li key={r.label}>{r.label}: <strong>{r.value}</strong></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p>
        {en
          ? `Agency: paying yearly costs ${toolOffers.agencyAnnualUsd.toLocaleString('en-US')} USD (${toolOffers.agencyMonthsFree} months free against monthly payments). Fair use: ${p.agency.fairUse}.`
          : `Agency: roční platba stojí ${toolOffers.agencyAnnualUsd.toLocaleString('en-US').replace(',', ' ')} USD (${mesice(toolOffers.agencyMonthsFree)} zdarma oproti měsíčním platbám). Fair use: ${p.agency.fairUse}.`}
      </p>
    </>
  )
}

export default async function TermsPage({ searchParams }: { searchParams: Search }) {
  const q = await searchParams
  const [jar, head] = await Promise.all([cookies(), headers()])
  const lang = pickLang({ query: one(q.lang), cookie: jar.get(LANG_COOKIE)?.value, acceptLanguage: head.get('accept-language') })
  const en = lang === 'en'
  const email = isFilled(operator.contactEmail) ? operator.contactEmail : null
  const welcome = CREDIT_COSTS.welcome_grant

  return (
    <LegalPage
      lang={lang}
      title={en ? 'Terms of Service' : 'Obchodní podmínky'}
      contents={en ? 'What is inside' : 'Obsah'}
      meta={en
        ? <>In force since {EFFECTIVE.en}, last changed {UPDATED.en}. {operator.productOf}.</>
        : <>Platí od {EFFECTIVE.cs}, naposledy upraveno {UPDATED.cs}. Provozuje {operator.name}.</>}
      aside={<p><a href={`/terms?lang=${en ? 'cs' : 'en'}`} hrefLang={en ? 'cs' : 'en'} lang={en ? 'cs' : 'en'}>{en ? 'Číst česky' : 'Read in English'}</a></p>}
    >
      {en ? (
        <>
          <Part title="1. Acceptance">
            <p>By creating an account or using the AssetraDigital tools (“Service”), you agree to these Terms of Service (“Terms”). If you do not agree, do not use the Service.</p>
            <p>The Service is operated by {operatorIdentity()} (“AssetraDigital”, “we”, “us”, “our”).</p>
          </Part>

          <Part title="2. Description of the Service">
            <p>The Service is software as a service (SaaS) that uses artificial intelligence to help users design, build, deploy and promote online stores. It includes making and editing stores (Studio, Edit), bringing in an existing store (Import), store reviews (Audit), advertising (Ads) and isolated computers for AI agents (Sandbox). Until December 2026 the same tools were called Quante. The core workflow is:</p>
            <ul>
              <li>You describe the store you want in the chat (“Studio”).</li>
              <li>We generate the store’s code and content using Claude, an AI model provided by Anthropic, PBC.</li>
              <li>The store is put live on our hosting or exported as a ZIP file for self-hosting.</li>
            </ul>
            <p>We reserve the right to modify, suspend, or discontinue any part of the Service with reasonable notice.</p>
          </Part>

          <Part title="3. Accounts">
            <p>You must be at least 16 years old and provide accurate registration information. You are responsible for maintaining the confidentiality of your credentials and for all activity under your account.</p>
            <p>Accounts are personal and may not be transferred without our prior written consent.</p>
          </Part>

          <Part title="4. Prices, credits and billing">
            <p><strong>Currency.</strong> All prices are set in US dollars (USD) and charged in USD through Stripe. Stripe may show the amount converted into your local currency; the price is still set in USD. The amount shown in the Stripe checkout before you pay is the total you pay. We add nothing on top of it.</p>
            <p><strong>Credits.</strong> AI-powered features are paid with credits, bought in advance in packs. Credits are non-transferable and do not expire while your account exists. When an action fails, its credits are returned. Hosting and the Agency plan are subscriptions paid in USD, not in credits.</p>
            <p>The current prices below are the same as on our pricing page. Both come from the code that charges them.</p>
            <Prices lang="en" />
            <p>Putting a store live on our hosting costs no credits. It is included in the hosting plan. New accounts receive {welcome} complimentary credits; these are non-refundable.</p>
            <p>Prices may change; we will give at least 14 days’ notice before any change takes effect. A change never affects credits you have already bought or a subscription period you have already paid.</p>
          </Part>

          <Part title="5. Acceptable use">
            <p>You may not use the Service to generate content that:</p>
            <ul>
              <li>violates any applicable law or regulation</li>
              <li>infringes the intellectual property rights of any third party</li>
              <li>constitutes fraud, phishing, or misrepresentation</li>
              <li>is defamatory, harassing, or promotes hatred or violence</li>
              <li>contains malware, ransomware, or any harmful code</li>
            </ul>
            <p>You may not attempt to reverse-engineer, probe, or disrupt the Service’s infrastructure. We may suspend or terminate accounts that violate these restrictions without refund.</p>
          </Part>

          <Part title="6. Intellectual property">
            <p><strong>Your content.</strong> You retain ownership of any content, product descriptions, images, and other materials you upload or provide to the Service.</p>
            <p><strong>Generated output.</strong> The storefront code and other files generated by the Service on your behalf are owned by you. We grant you a perpetual, worldwide, royalty-free licence to use, modify, and distribute this output, including for commercial purposes. The generated output carries no branding of ours, no watermarks and no telemetry.</p>
            <p><strong>Platform.</strong> The platform, its codebase, design system, and AI scaffolding remain the exclusive property of {operator.name}. Nothing in these Terms transfers any rights in the platform to you.</p>
          </Part>

          <Part title="7. AI-generated content disclaimer">
            <p>AI-generated content (including copy, product descriptions, images, videos and design suggestions) is provided as a starting point and may not always be accurate, appropriate, or fit for purpose. You are responsible for reviewing and editing all AI-generated content before publishing it, and for labelling AI-made ads as such where the law or the ad network requires it.</p>
          </Part>

          <Part title="8. Third-party services">
            <p>The Service integrates with third-party providers including Stripe (payments), Vercel (hosting), Anthropic (AI), Clerk (authentication), and Namecheap (domain registration). Your use of these services is also subject to their respective terms and privacy policies. We are not responsible for the acts or omissions of third-party providers.</p>
          </Part>

          <Part title="9. Limitation of liability">
            <p>To the maximum extent permitted by applicable law, {operator.name} shall not be liable for any indirect, incidental, special, consequential, or punitive damages, including loss of profits, data, or business, arising out of or in connection with the Service.</p>
            <p>Our total liability to you for any claim arising under these Terms shall not exceed the total amounts paid by you to us in the twelve months preceding the claim.</p>
            <p>Nothing in these Terms limits our liability for fraud, gross negligence, or death or personal injury caused by our negligence, nor any right a consumer has under mandatory law.</p>
          </Part>

          <Part title="10. Warranty disclaimer">
            <p>The Service is provided “as is” and “as available” without warranties of any kind, express or implied, to the extent permitted by law. We do not warrant that the Service will be uninterrupted, error-free, or free of harmful components.</p>
          </Part>

          <Part title="11. Termination">
            <p>You may close your account at any time. We may suspend or terminate your access if you materially breach these Terms or if required by law, with notice where reasonably practicable.</p>
            <p>Upon termination, your right to use the Service ends. You may export your generated projects before closing your account. Unused purchased credits may be refunded as described in our <a href="/refund">refund policy</a>.</p>
          </Part>

          <Part title="12. Governing law and disputes">
            <p>These Terms are governed by the laws of the Czech Republic. Any dispute arising from these Terms that cannot be resolved amicably shall be submitted to the competent courts of the Czech Republic.</p>
            <p>If you are a consumer, you may also turn to the out-of-court dispute resolution body, the Czech Trade Inspection Authority (Česká obchodní inspekce, Gorazdova 1969/24, 120 00 Praha 2, <a href="https://adr.coi.cz" target="_blank" rel="noopener noreferrer">adr.coi.cz</a>).</p>
          </Part>

          <Part title="13. Changes to these Terms">
            <p>We may update these Terms from time to time. Material changes will be notified by email or a prominent notice in the Service at least 14 days before they take effect. Continued use after the effective date constitutes acceptance.</p>
          </Part>

          <Part title="14. Contact">
            <p>
              {operatorIdentity()}
              {email && <>, <a href={`mailto:${email}`}>{email}</a></>}
            </p>
          </Part>
        </>
      ) : (
        <>
          <Part title="1. Přijetí podmínek">
            <p>Založením účtu nebo používáním nástrojů AssetraDigital („služba“) souhlasíte s těmito obchodními podmínkami („podmínky“). Pokud nesouhlasíte, službu nepoužívejte.</p>
            <p>Službu provozuje {operatorIdentity()} („AssetraDigital“, „my“).</p>
          </Part>

          <Part title="2. Popis služby">
            <p>Služba je software jako služba (SaaS), který pomocí umělé inteligence pomáhá navrhnout, postavit, spustit a propagovat e-shopy. Patří do ní tvorba a úpravy obchodu (Studio, Edit), převod stávajícího obchodu (Import), kontrola obchodu (Audit), reklama (Ads) a oddělené počítače pro AI agenty (Sandbox). Do prosince 2026 se tytéž nástroje jmenovaly Quante. Základní postup:</p>
            <ul>
              <li>Popíšete obchod, který chcete, v chatu („Studio“).</li>
              <li>Vytvoříme kód a obsah obchodu pomocí modelu Claude od společnosti Anthropic, PBC.</li>
              <li>Obchod se spustí na našem hostingu, nebo si ho stáhnete jako ZIP a provozujete sami.</li>
            </ul>
            <p>Službu nebo její části můžeme po přiměřeném upozornění změnit, pozastavit nebo ukončit.</p>
          </Part>

          <Part title="3. Účty">
            <p>Musí vám být alespoň 16 let a při registraci musíte uvést pravdivé údaje. Odpovídáte za utajení přihlašovacích údajů a za veškerou činnost na svém účtu.</p>
            <p>Účet je osobní a bez našeho předchozího písemného souhlasu ho nelze převést.</p>
          </Part>

          <Part title="4. Ceny, kredity a platby">
            <p><strong>Měna.</strong> Všechny ceny jsou stanoveny v amerických dolarech (USD) a účtují se v USD přes Stripe. Stripe vám může částku ukázat přepočtenou na vaši měnu; cena je i tak stanovena v USD. Částka, kterou vidíte v platební bráně Stripe před zaplacením, je celková cena. Nic k ní nepřičítáme. Částky v Kč na českých stránkách jsou jen orientační (kurz {czkRate.rate} Kč za 1 USD ke dni {czkRate.asOf}).</p>
            <p><strong>Kredity.</strong> Funkce s AI se platí kredity, které si předem koupíte v balíčcích. Kredity nelze převést na jiný účet a nepropadají, dokud účet existuje. Když se akce nepovede, kredity se vrátí. Hosting a tarif Agency jsou předplatné placené v USD, ne v kreditech.</p>
            <p>Aktuální ceny níže jsou stejné jako v našem ceníku. Obojí se bere přímo z kódu, který je účtuje.</p>
            <Prices lang="cs" />
            <p>Spuštění obchodu na našem hostingu nestojí žádné kredity. Je součástí hostingu. Nový účet dostane {kredity(welcome)} zdarma; ty se nevracejí.</p>
            <p>Ceny se mohou změnit; změnu oznámíme nejméně 14 dní předem. Změna se nikdy nedotkne kreditů, které už máte koupené, ani již zaplaceného období předplatného.</p>
          </Part>

          <Part title="5. Přípustné použití">
            <p>Službu nesmíte použít k vytvoření obsahu, který:</p>
            <ul>
              <li>porušuje právní předpisy</li>
              <li>porušuje práva duševního vlastnictví třetích osob</li>
              <li>slouží k podvodu, phishingu nebo klamání</li>
              <li>je pomlouvačný, obtěžující nebo podněcuje k nenávisti či násilí</li>
              <li>obsahuje malware, ransomware nebo jiný škodlivý kód</li>
            </ul>
            <p>Nesmíte se pokoušet službu zpětně analyzovat, testovat její zabezpečení bez svolení ani narušovat její provoz. Účty, které tato pravidla poruší, můžeme pozastavit nebo zrušit bez náhrady.</p>
          </Part>

          <Part title="6. Duševní vlastnictví">
            <p><strong>Váš obsah.</strong> Obsah, popisy produktů, obrázky a další materiály, které do služby nahrajete, zůstávají vaše.</p>
            <p><strong>Výstup.</strong> Kód obchodu a další soubory, které pro vás služba vytvoří, patří vám. Udělujeme vám trvalou, celosvětovou a bezúplatnou licenci je používat, upravovat a šířit, i komerčně. Výstup nenese naši značku, vodoznaky ani měření.</p>
            <p><strong>Platforma.</strong> Platforma, její kód, design a AI podklady zůstávají výhradním vlastnictvím {operator.name}. Tyto podmínky na vás žádná práva k platformě nepřevádějí.</p>
          </Part>

          <Part title="7. Obsah vytvořený AI">
            <p>Obsah vytvořený umělou inteligencí (texty, popisy produktů, obrázky, videa, návrhy designu) je výchozí podklad a nemusí být vždy přesný, vhodný ani použitelný. Před zveřejněním ho musíte zkontrolovat a upravit a reklamy vytvořené AI označit, kde to vyžaduje zákon nebo reklamní síť.</p>
          </Part>

          <Part title="8. Služby třetích stran">
            <p>Služba využívá poskytovatele třetích stran, mimo jiné Stripe (platby), Vercel (hosting), Anthropic (AI), Clerk (přihlášení) a Namecheap (registrace domén). Na jejich použití se vztahují i jejich podmínky a zásady ochrany soukromí. Za jednání těchto poskytovatelů neodpovídáme.</p>
          </Part>

          <Part title="9. Omezení odpovědnosti">
            <p>V rozsahu, který dovoluje právo, {operator.name} neodpovídá za nepřímé, nahodilé, zvláštní ani následné škody, včetně ušlého zisku, ztráty dat nebo obchodu, vzniklé v souvislosti se službou.</p>
            <p>Naše celková odpovědnost vůči vám u jakéhokoli nároku z těchto podmínek nepřesáhne částku, kterou jste nám zaplatili za posledních dvanáct měsíců před vznikem nároku.</p>
            <p>Nic v těchto podmínkách neomezuje naši odpovědnost za podvod, hrubou nedbalost, újmu na zdraví či smrt způsobenou naší nedbalostí ani práva, která spotřebiteli dává kogentní právo.</p>
          </Part>

          <Part title="10. Vyloučení záruk">
            <p>V rozsahu, který dovoluje právo, poskytujeme službu tak, „jak je“ a „jak je dostupná“, bez výslovných i nevýslovných záruk. Nezaručujeme, že služba poběží bez přerušení, bez chyb nebo bez škodlivých součástí.</p>
          </Part>

          <Part title="11. Ukončení">
            <p>Účet můžete kdykoli zrušit. Přístup můžeme pozastavit nebo ukončit, pokud podstatně porušíte tyto podmínky nebo pokud to vyžaduje zákon; pokud to jde, předem vás upozorníme.</p>
            <p>Ukončením zaniká právo službu používat. Před zrušením účtu si můžete své projekty stáhnout. Nevyužité zakoupené kredity lze vrátit podle <a href="/refund">pravidel vracení peněz</a>.</p>
          </Part>

          <Part title="12. Rozhodné právo a spory">
            <p>Tyto podmínky se řídí právem České republiky. Spory, které se nepodaří vyřešit smírně, rozhodují příslušné soudy České republiky.</p>
            <p>Jste-li spotřebitel, můžete se obrátit i na subjekt mimosoudního řešení sporů, Českou obchodní inspekci (Gorazdova 1969/24, 120 00 Praha 2, <a href="https://adr.coi.cz" target="_blank" rel="noopener noreferrer">adr.coi.cz</a>).</p>
          </Part>

          <Part title="13. Změny podmínek">
            <p>Podmínky můžeme čas od času upravit. Podstatné změny oznámíme e-mailem nebo výrazným upozorněním ve službě nejméně 14 dní před účinností. Pokračováním v používání po dni účinnosti změny přijímáte.</p>
          </Part>

          <Part title="14. Kontakt">
            <p>
              {operatorIdentity()}
              {email && <>, <a href={`mailto:${email}`}>{email}</a></>}
            </p>
          </Part>
        </>
      )}
    </LegalPage>
  )
}
