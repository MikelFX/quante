// DRAFT — must be reviewed by a qualified lawyer before relying on this in
// production, especially given cross-border Stripe Connect payments and GDPR obligations.

import { operator, operatorIdentity, isFilled } from '@/lib/site-config'
import { buildMetadata } from '@/lib/seo'
import { ConsentSettingsLink } from '@/components/consent/MarketingConsent'
import { LegalPage, Part } from '@/components/legal/Doc'

export const metadata = buildMetadata({
  title: 'Cookies',
  description: 'Which cookies and browser storage the AssetraDigital tools use, what for, for how long, and how to change your answer.',
  path: '/cookies',
})

const EFFECTIVE = '22 December 2026'

const COOKIES = [
  {
    name: '__session (Clerk)',
    type: 'Strictly necessary',
    storage: 'HTTP-only cookie',
    duration: 'Session / up to 7 days',
    purpose: 'Maintains your authenticated session in our tools. Set by Clerk (our authentication provider). Without this cookie the platform cannot verify your identity.',
  },
  {
    name: '__client_uat (Clerk)',
    type: 'Strictly necessary',
    storage: 'HTTP-only cookie',
    duration: 'Up to 1 year',
    purpose: 'Clerk token used to refresh session state across tabs without requiring a full re-authentication.',
  },
  {
    name: 'quante_banner_v1_dismissed',
    type: 'Functional / preference',
    storage: 'localStorage',
    duration: 'Persistent (until cleared)',
    purpose: 'Stores whether you have dismissed the site-wide announcement banner. No personal data is stored: the value is simply "1" when dismissed.',
  },
  {
    name: 'q_lang',
    type: 'Functional / preference',
    storage: 'First-party cookie on assetradigital.agency and quantecode.com',
    duration: '1 year',
    purpose: 'Remembers the language you picked, so the pages stay in it. The value is just "cs", "en", "de" or "ru".',
  },
  {
    name: 'qads:draft:v1 and similar drafts',
    type: 'Functional / preference',
    storage: 'sessionStorage / localStorage',
    duration: 'Until the tab is closed, answers from the start guide up to 24 hours',
    purpose: 'Keeps what you have written but not sent yet, so it is still there after you sign in or move to the next tool. It stays in your browser until you send it yourself.',
  },
  {
    name: 'q:consent:v1',
    type: 'Strictly necessary',
    storage: 'localStorage',
    duration: 'Persistent (until cleared or changed)',
    purpose: 'Remembers whether you allowed marketing cookies on quantecode.com, so we ask only once. Stores only your choice and its date.',
  },
  {
    name: '__oppref (OpenAI Ads measurement pixel)',
    type: 'Marketing, only with your consent',
    storage: 'First-party cookie on quantecode.com',
    duration: '30 days',
    purpose: 'Set by the OpenAI measurement pixel only after you click “Allow marketing”. It recognises a visit that came from an ad in ChatGPT so we can learn whether the ad led to a sign-up or a purchase. Data goes to OpenAI (ChatGPT Ads). Never on assetradigital.agency or on stores made with our tools.',
  },
  {
    name: 'Vercel Web Analytics / Speed Insights',
    type: 'Analytics (cookieless)',
    storage: 'None',
    duration: 'None',
    purpose: 'Aggregate visit and page-speed numbers without cookies; no individual visitor can be identified.',
  },
]

/** The first word of the type picks the sticker's color. */
const TAG: Record<string, string> = { Strictly: 'yellow', Functional: 'blue', Marketing: 'pink', Analytics: 'green' }

export default function CookiesPage() {
  const email = isFilled(operator.contactEmail) ? operator.contactEmail : null

  return (
    <LegalPage title="Cookies" meta={<>In force since {EFFECTIVE}. {operator.productOf}.</>} aside={<p><ConsentSettingsLink label="Open cookie settings" /></p>}>
      <Part title="1. What are cookies?">
        <p>Cookies are small text files placed on your device by websites you visit. We also use localStorage and sessionStorage, which keep small notes in your browser and are not sent to our servers with each request. Both technologies serve similar purposes: remembering your preferences and keeping you logged in.</p>
      </Part>

      <Part title="2. Cookies and storage we use">
        {COOKIES.map((c) => (
          <div key={c.name} className="ldoc-card">
            <header><b>{c.name}</b><span className="q-tag" data-c={TAG[c.type.split(/[ ,/]/)[0]]}>{c.type}</span></header>
            <p>{c.purpose}</p>
            <small>Where: {c.storage}. How long: {c.duration}.</small>
          </div>
        ))}
      </Part>

      <Part title="3. How to control and clear cookies">
        <p>You can control cookies through your browser settings. Disabling cookies may affect how our tools work. Signing in needs the session cookie.</p>
        <p>To clear the announcement banner preference stored in localStorage, open your browser’s developer tools, open Application, Local Storage and our address, and delete the <code>quante_banner_v1_dismissed</code> key.</p>
        <p>Marketing cookies are off until you allow them in the cookie bar. You can change your choice at any time under “Cookie settings” in the footer. <ConsentSettingsLink label="Open cookie settings" /></p>
        <p>Most browsers also support clearing all site data in their privacy settings. Refer to your browser’s help documentation for specific instructions.</p>
      </Part>

      <Part title="4. Third-party cookies">
        <p>Some of our sub-processors (notably Clerk for authentication and Stripe for payments) may set their own cookies when you interact with their embedded components. These are governed by their respective privacy policies.</p>
        <p>With your consent only, the pages on quantecode.com load the OpenAI measurement pixel (ChatGPT Ads), which sets the <code>__oppref</code> cookie and tells OpenAI when a visit that came from one of our ChatGPT ads leads to an action on our site. Without consent the pixel is not loaded at all. We do not sell cookie data.</p>
      </Part>

      <Part title="5. Changes to this policy">
        <p>If we introduce new cookies or change how existing ones are used, we will update this policy first. Cookies that need consent are only placed after you give it in the cookie bar.</p>
      </Part>

      <Part title="6. Contact">
        <p>
          {operatorIdentity()}
          {email && <>, <a href={`mailto:${email}`}>{email}</a></>}
        </p>
      </Part>
    </LegalPage>
  )
}
