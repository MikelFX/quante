// DRAFT — must be reviewed by a qualified lawyer before relying on this in
// production, especially given cross-border Stripe Connect payments and GDPR obligations.
//
// BUSINESS DECISION REQUIRED: The refund window below is set to 14 days.
// Adjust this figure to match your actual policy before going live.
// Also confirm whether the "hosted-store" hosting subscription is refundable,
// and update Section 3 accordingly.

import { operator, isFilled } from '@/lib/site-config'
import { buildMetadata } from '@/lib/seo'
import { CREDIT_COSTS } from '@/lib/config'
import { siteHref } from '@/lib/domains'
import { LegalPage, Part } from '@/components/legal/Doc'

export const metadata = buildMetadata({
  title: 'Refunds',
  description: 'When we refund credits and hosting, when we don’t, and how to ask for a refund.',
  path: '/refund',
})

const EFFECTIVE = '1 July 2026'
// BUSINESS DECISION: adjust the refund window before going live.
const REFUND_WINDOW_DAYS = 14

export default function RefundPage() {
  const email = isFilled(operator.contactEmail) ? operator.contactEmail : null

  return (
    <LegalPage title="Refunds" meta={<>In force since {EFFECTIVE}. {operator.productOf}.</>}>
      <Part title="1. Credits">
        <p><strong>Unused purchased credits.</strong> If you have purchased a credit pack and have not spent those credits, you may request a full refund within {REFUND_WINDOW_DAYS} days of the original purchase. To request a refund, contact us using the details in Section 5 and include the email address on your account and the approximate date of purchase. We will process the refund to your original payment method within 10 business days.</p>
        <p><strong>Partially used credit packs.</strong> If you have spent some but not all credits from a pack, only the value of the remaining (unspent) credits is eligible for a pro-rata refund, subject to the {REFUND_WINDOW_DAYS}-day window above.</p>
        <p><strong>Credits already spent on generation.</strong> Credits that have been consumed to generate, iterate, or export a store are non-refundable, regardless of whether you are satisfied with the output. This is because the underlying AI API costs are incurred at the point of generation.</p>
        <p><strong>Complimentary starter credits.</strong> The {CREDIT_COSTS.welcome_grant} credits granted to new accounts at sign-up are complimentary and non-refundable in all circumstances.</p>
      </Part>

      <Part title="2. Domain purchases">
        <p>Domain registrations are processed through Namecheap and are generally non-refundable once the registration is confirmed, as the domain is immediately registered in your name with the relevant registry. Exceptions may apply if a registration fails technically. In that case we will investigate and issue a full refund if the domain was charged but not successfully registered.</p>
        <p>Domain renewals follow the same policy: once a renewal is processed, the charge is non-refundable.</p>
      </Part>

      <Part title="3. Subscriptions">
        <p><strong>Hosting.</strong> For the hosting subscription, the first {REFUND_WINDOW_DAYS} days after initial purchase are eligible for a full refund if you have not made significant use of the hosting service (i.e., you have not published a live store). After this window, the current billing period is non-refundable but you can cancel to prevent future renewals at any time.</p>
        <p><strong>Agency.</strong> You can cancel the Agency plan at any time in Billing. It runs to the end of the period you have paid for.</p>
        <p><strong>A website or store we build for you, paid monthly.</strong> This is a separate contract. How it ends is set in the <a href={siteHref('/obchodni-podminky?lang=en#pausal')}>terms for custom work</a>.</p>
      </Part>

      <Part title="4. EU consumer right of withdrawal">
        <p>If you are a consumer in the European Union, you have a statutory 14-day right of withdrawal from distance contracts. However, by purchasing credits and beginning to use them (or by starting a domain registration), you expressly consent to the immediate performance of the service, acknowledging that the right of withdrawal is lost once the service has been fully performed.</p>
        <p>For credits that have not been used at all within 14 days of purchase, the statutory withdrawal right applies in full.</p>
      </Part>

      <Part title="5. How to request a refund">
        <p>
          Contact us{email
            ? <> at <a href={`mailto:${email}`}>{email}</a></>
            : ' using the contact information in our Terms of Service'
          } with:
        </p>
        <ul>
          <li>The email address on your account</li>
          <li>The date and approximate amount of the purchase</li>
          <li>A brief description of your request</li>
        </ul>
        <p>We aim to respond within 3 business days and process approved refunds within 10 business days. Refunds are returned to the original payment method only.</p>
      </Part>

      <Part title="6. Changes to this policy">
        <p>We may update this policy from time to time. Any changes will be communicated with at least 14 days’ notice before they take effect. The policy in force at the time of your purchase governs any refund request for that purchase.</p>
      </Part>
    </LegalPage>
  )
}
