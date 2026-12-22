// DRAFT — must be reviewed by a qualified lawyer before relying on this in
// production, especially given cross-border Stripe Connect payments and GDPR obligations.

import { operator, isFilled } from '@/lib/site-config'
import { buildMetadata } from '@/lib/seo'
import { LegalPage, Part } from '@/components/legal/Doc'

export const metadata = buildMetadata({
  title: 'Privacy',
  description: 'What personal data the AssetraDigital tools collect, why, who processes it, how long we keep it and what rights you have.',
  path: '/privacy',
})

const EFFECTIVE = '1 July 2026'

export default function PrivacyPage() {
  const email = isFilled(operator.contactEmail) ? operator.contactEmail : null

  return (
    <LegalPage title="Privacy" meta={<>In force since {EFFECTIVE}. {operator.productOf}.</>}>
      <Part title="1. Who we are and how to reach us">
        <p>The tools on assetradigital.agency and quantecode.com (Studio, Ads, Audit, Edit and Sandbox) are run by {operator.name}. The data controller is:</p>
        <p className="ldoc-card">
          {operator.name}, {operator.role}
          {isFilled(operator.address) && <><br />{operator.address}</>}
          {email && <><br /><a href={`mailto:${email}`}>{email}</a></>}
        </p>
        <p>For questions about this policy or to exercise your rights, contact us at the address above. We will respond within 30 days.</p>
      </Part>

      <Part title="2. Data we collect and why">
        <p><strong>Account data.</strong> When you sign up, we collect your email address and (optionally) your name. Legal basis: performance of a contract.</p>
        <p><strong>Payment data.</strong> Payment card information is processed exclusively by Stripe. We receive only a token and last-four-digits confirmation; we never store raw card details. Legal basis: performance of a contract.</p>
        <p><strong>Store content.</strong> Text, product descriptions, images, and other content you enter into the Studio are stored to provide the Service. Legal basis: performance of a contract.</p>
        <p><strong>AI generation inputs.</strong> Your prompts and the AI-generated manifests are stored per project to support version history and iteration. These inputs are transmitted to Anthropic's API for processing. Legal basis: performance of a contract.</p>
        <p><strong>Usage data.</strong> We log which features you use, credit transactions, and error events, primarily for debugging and product improvement. Legal basis: legitimate interests.</p>
        <p><strong>Domain registration data.</strong> If you buy a domain through us, your name and address are shared with Namecheap as required for ICANN-compliant domain registration. Legal basis: performance of a contract.</p>
        <p><strong>Free website audit.</strong> If you ask for a free audit on our pages, we store the address of your website or store, your e-mail, the language and page you sent it from, the time of your consent, your browser type and a one-way hash of your IP address (never the address itself, used only against abuse). We use them to review the site, prepare a sample of how it could look and send it to you, nothing else; you confirm the site is yours or that you may act for it. Legal basis: steps taken at your request before entering into a contract; abuse protection is a legitimate interest. You can withdraw the request at any time by e-mail and we delete it.</p>
        <p><strong>Session & authentication data.</strong> We use Clerk to manage authentication. Clerk stores your session token in a secure HTTP-only cookie. Legal basis: performance of a contract / legitimate interests.</p>
      </Part>

      <Part title="3. Sub-processors">
        <p>We use the following third-party processors who may access your data:</p>
        {[
            ['Stripe, Inc.', 'Payment processing, Stripe Connect for merchant payouts', 'United States (EU SCCs / Privacy Shield successor in place)'],
            ['Vercel, Inc.', 'Cloud hosting and serverless infrastructure for the platform', 'United States (EU SCCs)'],
            ['Anthropic, PBC', 'AI model inference (Claude API) for store generation', 'United States (EU SCCs)'],
            ['Namecheap, Inc.', 'Domain registration and DNS management', 'United States (EU SCCs)'],
            ['Clerk, Inc.', 'Authentication and session management', 'United States (EU SCCs)'],
            ['Supabase, Inc.', 'PostgreSQL database hosting', 'EU region'],
          ].map(([name, purpose, transfer]) => (
          <div key={name} className="ldoc-card">
            <p><strong>{name}</strong></p>
            <p>{purpose}</p>
            <small>{transfer}</small>
          </div>
        ))}
      </Part>

      <Part title="4. Data retention">
        <p>We retain your personal data for as long as your account is active. If you delete your account:</p>
        <ul>
          <li>Account data is deleted within 30 days.</li>
          <li>Store content and manifests are deleted within 30 days.</li>
          <li>Payment records are retained for 7 years as required by Czech accounting law.</li>
          <li>Anonymised usage logs may be retained for up to 2 years for product analytics.</li>
        </ul>
      </Part>

      <Part title="5. Your rights under GDPR">
        <p>If you are in the European Economic Area, you have the following rights:</p>
        <ul>
          <li><strong>Access.</strong> Request a copy of the personal data we hold about you.</li>
          <li><strong>Rectification.</strong> Ask us to correct inaccurate or incomplete data.</li>
          <li><strong>Erasure.</strong> Request deletion of your data where there is no overriding legitimate interest or legal obligation.</li>
          <li><strong>Restriction.</strong> Ask us to restrict processing in certain circumstances.</li>
          <li><strong>Portability.</strong> Receive your data in a structured, machine-readable format.</li>
          <li><strong>Objection.</strong> Object to processing based on legitimate interests.</li>
          <li><strong>Withdraw consent.</strong> Where processing is based on consent, withdraw it at any time without affecting prior lawful processing.</li>
        </ul>
        <p>To exercise any of these rights, contact us{email ? <> at <a href={`mailto:${email}`}>{email}</a></> : ' using the contact details in Section 1'}. We will respond within 30 days.</p>
      </Part>

      <Part title="6. Right to complain">
        <p>You have the right to lodge a complaint with the Czech Office for Personal Data Protection (Úřad pro ochranu osobních údajů, ÚOOÚ):</p>
        <p>
          Website: <a href="https://www.uoou.cz" target="_blank" rel="noopener noreferrer">www.uoou.cz</a><br />
          Pplk. Sochora 27, 170 00 Prague 7, Czech Republic
        </p>
        <p>We would, however, appreciate the chance to address your concerns before you contact the supervisory authority.</p>
      </Part>

      <Part title="7. Security">
        <p>We use industry-standard security measures including encryption in transit (TLS), encryption at rest (for sensitive database fields), short-lived access tokens, and row-level security policies on our database. No system is completely secure; in the event of a data breach that materially affects your rights, we will notify you and the relevant supervisory authority as required by GDPR.</p>
      </Part>

      <Part title="8. Cookies and local storage">
        <p>We use browser cookies and local storage for authentication sessions and user preferences (such as dismissing announcements). With your consent only, the pages on quantecode.com also use the OpenAI measurement pixel (ChatGPT Ads) to learn whether a visit from one of our ads led to a sign-up or purchase; the legal basis is your consent, which you can withdraw at any time in Cookie settings. The <a href="/cookies">cookie page</a> lists them all.</p>
      </Part>

      <Part title="9. Changes to this policy">
        <p>We may update this policy from time to time. Material changes will be notified by email or a prominent in-app notice at least 14 days before they take effect. The date at the top of this page is the date of the latest revision.</p>
      </Part>
    </LegalPage>
  )
}
