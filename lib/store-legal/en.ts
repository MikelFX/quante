// The store's legal pages in English (CLAUDE.md §13zh): a translation of the Czech-law terms for
// sellers in the Czech Republic (the withdrawal information and the model form in the wording of
// Annex I of Directive 2011/83/EU), generic terms for sellers elsewhere. Checked 2026-12-07.

import { STORE_STRINGS } from '../store-template/i18n-strings.ts'
import {
  COI, LANG_NAMES_IN, UOOU, fullAddress, listOf, textsDate, toolLine, toolName,
  type LegalCtx, type LegalPack, type LegalPage,
} from './shared.ts'

const L = 'en' as const
const W = STORE_STRINGS.en

function seller(ctx: LegalCtx): string {
  return ctx.b.name || 'the store operator'
}

function contactLine(ctx: LegalCtx): string {
  const b = ctx.b
  const parts = [b.email ? `email ${b.email}` : '', b.phone ? `phone ${b.phone}` : ''].filter(Boolean)
  return parts.length ? parts.join(', ') : 'see the Contact page'
}

function sellerIntro(ctx: LegalCtx): string {
  const b = ctx.b
  const ids = [b.taxId ? `company ID ${b.taxId}` : '', b.vatId ? `VAT ID ${b.vatId}` : ''].filter(Boolean).join(', ')
  const addr = fullAddress(b, L)
  return `The seller is ${seller(ctx)}${ids ? ` (${ids})` : ''}${addr ? `, registered at ${addr}` : ''} (the “seller” or “we”). Contact: ${contactLine(ctx)}.`
}

function payments(ctx: LegalCtx): string[] {
  const p = ctx.p
  const out = ['by card through a secure payment gateway']
  if (p?.providers?.length) out.push('online by card or bank button through a payment gateway')
  if (p?.bankTransfer?.enabled === true) out.push('by bank transfer – you will see the account number, amount and reference after placing the order and in the confirmation email; we ship once the payment has reached our account')
  if (p?.cod?.enabled === true) out.push('cash on delivery – you pay when the parcel is delivered; the surcharge is shown in the cart')
  return out
}

function shippingMethods(ctx: LegalCtx): string {
  const s = ctx.s
  const names = (s?.methods ?? []).map((m) => m.label).filter(Boolean)
  if (s?.pickupEnabled) names.push('personal collection')
  return names.length ? listOf(names, 'and') : 'the methods shown in the cart'
}

function langList(ctx: LegalCtx): string {
  return listOf(ctx.langs.map((l) => LANG_NAMES_IN.en[l]), 'and')
}

function termsCz(ctx: LegalCtx): LegalPage {
  const b = ctx.b
  const addr = fullAddress(b, L)
  const who = [seller(ctx), addr, b.phone ? `phone ${b.phone}` : '', b.email ? `email ${b.email}` : ''].filter(Boolean).join(', ')
  const returnTo = [seller(ctx), addr].filter(Boolean).join(', ')
  return {
    title: 'Terms and Conditions',
    lang: L,
    sections: [
      {
        heading: '1. Introduction',
        body: [
          `These terms and conditions govern purchases of goods in this online store. ${sellerIntro(ctx)}`,
          'Matters not covered by these terms are governed by Czech Act No. 89/2012 Coll., the Civil Code, and, if you are a consumer, also by Act No. 634/1992 Coll., on Consumer Protection. A consumer is anyone who buys outside the scope of their business or independent profession.',
        ],
      },
      {
        heading: '2. Orders and conclusion of the contract',
        body: [
          'Choose the goods and add them to the cart. In the cart you fill in your name, email, phone (optional) and delivery address, choose the shipping and payment method and see the total price including shipping and any surcharges.',
          `Until you send the order you can check and correct all details in the cart, change quantities and remove goods – so you can find and correct any input errors before sending it. You send the order with the button “${W.placeOrder}” (when paying online, “${W.proceedToPayment}”); by doing so you undertake to pay the purchase price.`,
          'The contract is concluded when we confirm acceptance of your order by email. We are not bound by an obvious pricing error (such as a typo); in that case we will contact you and refund any amount already paid without undue delay.',
          'We archive the concluded contract (order) electronically for as long as needed to perform it and as required by law; it is not accessible to third parties. These terms are available on this page at any time, and you can save or print them.',
          `The contract can be concluded in the following languages: ${langList(ctx)}. We are not bound by any code of conduct. We charge nothing extra for the use of means of distance communication (internet, phone).`,
        ],
      },
      {
        heading: '3. Price and payment',
        body: [
          `Prices are shown with the goods and in the cart${b.vatRegistered ? ', including VAT' : '; the seller is not registered for VAT'}. The shipping price and any surcharge for the chosen payment method are shown in the cart before you send the order.`,
          `You can pay: ${payments(ctx).join('; ')}. The payment methods available for your order are shown in the cart.`,
          'Once paid, we will email you the proof of purchase.',
        ],
      },
      {
        heading: '4. Shipping and delivery',
        body: [
          `We deliver using: ${shippingMethods(ctx)}. The price of each method is shown in the cart${ctx.s?.freeShippingFrom ? '; above the amount shown in the cart, shipping is free' : ''}.`,
          'Unless stated otherwise for the goods, we dispatch them without undue delay and deliver them within 30 days of the conclusion of the contract at the latest; when you pay by bank transfer, this period runs from when the payment reaches us.',
          'Check that the packaging is intact when you take over the parcel. If it is visibly damaged, you may refuse it or record the damage with the carrier. The risk of damage to the goods passes to you when you take them over.',
        ],
      },
      {
        heading: '5. Information on the right of withdrawal',
        body: [
          'If you are a consumer, you have the right to withdraw from a contract concluded in this store in accordance with the following information.',
          'Right of withdrawal',
          'You have the right to withdraw from this contract within 14 days without giving any reason. The withdrawal period will expire after 14 days from the day on which you acquire, or a third party other than the carrier and indicated by you acquires, physical possession of the goods; where several goods are delivered separately, of the last good.',
          `To exercise the right of withdrawal, you must inform us (${who}) of your decision to withdraw from this contract by an unequivocal statement (e.g. a letter sent by post or email). You may use the attached model withdrawal form, but it is not obligatory.`,
          'To meet the withdrawal deadline, it is sufficient for you to send your communication concerning your exercise of the right of withdrawal before the withdrawal period has expired.',
          'Effects of withdrawal',
          'If you withdraw from this contract, we shall reimburse to you all payments received from you, including the costs of delivery (with the exception of the supplementary costs resulting from your choice of a type of delivery other than the least expensive type of standard delivery offered by us), without undue delay and in any event not later than 14 days from the day on which we are informed about your decision to withdraw from this contract. We will carry out such reimbursement using the same means of payment as you used for the initial transaction, unless you have expressly agreed otherwise; in any event, you will not incur any fees as a result of such reimbursement. We may withhold reimbursement until we have received the goods back or you have supplied evidence of having sent back the goods, whichever is the earliest.',
          `You shall send back the goods or hand them over to us at ${returnTo || 'the address shown on the Contact page'} without undue delay and in any event not later than 14 days from the day on which you communicate your withdrawal from this contract to us. The deadline is met if you send back the goods before the period of 14 days has expired.`,
          'You will have to bear the direct cost of returning the goods.',
          'You are only liable for any diminished value of the goods resulting from the handling other than what is necessary to establish the nature, characteristics and functioning of the goods.',
          'The right of withdrawal does not apply in particular to goods made to your specifications or clearly personalised, goods liable to deteriorate rapidly, sealed goods which are not suitable for return for health or hygiene reasons and which you have unsealed, and sealed audio or video recordings or computer software which you have unsealed (Section 1837 of the Civil Code).',
        ],
      },
      {
        heading: '6. Model withdrawal form',
        body: [
          '(complete and return this form only if you wish to withdraw from the contract)',
          `– To: ${[seller(ctx), addr, b.email].filter(Boolean).join(', ')}`,
          '– I/We (*) hereby give notice that I/We (*) withdraw from my/our (*) contract of sale of the following goods (*)/for the provision of the following service (*):',
          '– Ordered on (*)/received on (*):',
          '– Name of consumer(s):',
          '– Address of consumer(s):',
          '– Signature of consumer(s) (only if this form is notified on paper):',
          '– Date:',
          '(*) Delete as appropriate.',
        ],
      },
      {
        heading: '7. Rights in case of defects (complaints)',
        body: [
          'We are responsible for the goods being free of defects when you take them over – in particular that they match their description, are fit for the purpose for which such goods are normally used and are delivered in the agreed quantity and quality, with the agreed accessories and instructions.',
          'You can claim a defect that appears within two years of taking over the goods with us. If a defect appears within one year of taking over, the goods are presumed to have been defective when taken over, unless this is incompatible with the nature of the goods or of the defect.',
          'If the goods are defective, you can ask for them to be repaired or replaced. If that is impossible, if we refuse to remedy the defect or fail to do so within a reasonable time, if the defect recurs or if it is a material breach of contract, you can ask for a reasonable price reduction or withdraw from the contract. You cannot withdraw from the contract because of an insignificant defect.',
          `Send your complaint ${b.email ? `by email to ${b.email}` : 'by email'}${addr ? ` or by post to ${addr}` : ''}, with the order number, a description of the defect and the remedy you want. We will confirm receipt of the complaint in text form without undue delay (when you made it, what it concerns and the remedy you want). We will settle the complaint without undue delay and within 30 days of its receipt at the latest unless we agree on a longer period, and confirm the outcome to you in text form.`,
          'We take over the goods for the complaint at our own expense. You are entitled to reimbursement of the costs reasonably incurred in making a justified complaint.',
        ],
      },
      {
        heading: '8. Reviews',
        body: ['If the store shows customer ratings or testimonials, we do not verify that they come from consumers who actually bought or used the goods.'],
      },
      {
        heading: '9. Complaints and out-of-court dispute resolution',
        body: [
          `We handle complaints ${b.email ? `at ${b.email}` : 'through the details on the Contact page'}.`,
          `If you are a consumer, you have the right to out-of-court resolution of a dispute arising from the purchase contract. The competent body is the Czech Trade Inspection Authority (${COI.name}), ${COI.address}, Czech Republic, company ID ${COI.ico}, ${COI.adrUrl}. You can file a request within one year of the day you first raised the claim in dispute with us.`,
          `Compliance with consumer protection law is supervised by the Czech Trade Inspection Authority (${COI.web}) and data protection by the Office for Personal Data Protection (${UOOU.name}, ${UOOU.web}).`,
        ],
      },
      {
        heading: '10. Final provisions',
        body: [
          'The contract and these terms are governed by Czech law. If you are a consumer habitually resident in another member state of the European Union, you do not lose the protection afforded to you by the mandatory provisions of the law of that state.',
          'How we process personal data is described in the Privacy Policy.',
          `These terms apply from ${textsDate(L)}. An order is governed by the version in effect when it was sent.`,
        ],
      },
    ],
  }
}

function termsGeneric(ctx: LegalCtx): LegalPage {
  const b = ctx.b
  const addr = fullAddress(b, L)
  return {
    title: 'Terms and Conditions',
    lang: L,
    sections: [
      { heading: '1. Seller', body: [`These terms and conditions govern purchases of goods in this online store. ${sellerIntro(ctx)}`] },
      {
        heading: '2. Orders and conclusion of the contract',
        body: [
          `Until you send the order you can check and correct all details in the cart. You send the order with the button “${W.placeOrder}” (when paying online, “${W.proceedToPayment}”); by doing so you undertake to pay the purchase price. The contract is concluded when we confirm acceptance of your order by email.`,
          `The contract can be concluded in the following languages: ${langList(ctx)}.`,
        ],
      },
      { heading: '3. Price and payment', body: [`Prices are final and shown with the goods and in the cart, together with the shipping price. You can pay: ${payments(ctx).join('; ')}.`] },
      { heading: '4. Shipping', body: [`We deliver using: ${shippingMethods(ctx)}. Prices and estimated delivery times are shown in the cart.`] },
      {
        heading: '5. Withdrawal and complaints',
        body: [
          `If you are a consumer, you may withdraw from a distance contract within the statutory period (in the European Union, 14 days from receiving the goods) without giving a reason. Send a withdrawal or a complaint ${b.email ? `to ${b.email}` : 'to the details on the Contact page'}${addr ? ` or to ${addr}` : ''}. Your statutory rights in case of defects are not affected.`,
        ],
      },
      {
        heading: '6. Governing law',
        body: [
          "The contract is governed by the law of the seller's country of registration; if you are a consumer, you do not lose the protection afforded to you by the mandatory provisions of the law of your country of habitual residence.",
          `These terms apply from ${textsDate(L)}.`,
        ],
      },
    ],
  }
}

function adNetworkSharing(ctx: LegalCtx): string[] {
  if (!ctx.tools.length) return []
  const names = ctx.tools.map((t) => `${toolName(t, L)} (${t.provider})`).join(', ')
  return [
    `Only if you allow it in the cookie banner, the analytics and advertising tools named in our Cookie Policy — ${names} — receive data about your visit: the pages you view, the products you look at or add to the cart, your orders and their value, together with your IP address, browser data and the identifiers in their cookies. They use it to measure our ads and our store, and the ad networks also to show you relevant ads. For collecting and passing on this data we and the provider are jointly responsible; what a provider does with it afterwards is governed by its own privacy policy, and some of them may transfer it outside the EU under the safeguards those policies describe. You can withdraw your consent at any time in the Cookie settings on the Cookie Policy page.`,
  ]
}

function privacy(ctx: LegalCtx): LegalPage {
  const b = ctx.b
  const addr = fullAddress(b, L)
  return {
    title: 'Privacy Policy',
    lang: L,
    sections: [
      { heading: '1. Controller', body: [`The controller of your personal data is ${seller(ctx)}${b.taxId ? `, company ID ${b.taxId}` : ''}${addr ? `, ${addr}` : ''}. Contact: ${contactLine(ctx)}.`] },
      {
        heading: '2. What we process',
        body: [
          'When you order: your name, email, phone (if given), delivery address, the contents of the order and the payment method and status. When you browse the store: technical data such as your IP address and browser type, and cookies as described in our Cookie Policy. If you accepted cookies and arrived through an ad, we also store the tags of that ad with your order (utm_* parameters and the click id of the ad network) to see which ad brought it.',
        ],
      },
      {
        heading: '3. Why and on what basis',
        body: [
          'Processing your order, payment, delivery and order communication – performance of the contract (Art. 6(1)(b) GDPR). Accounting and tax – legal obligation (point (c)). Fraud prevention and defending our claims – legitimate interest (point (f)). Analytics and marketing cookies and ad measurement – your consent (point (a)), which you can withdraw at any time.',
          'The data needed to process an order are required to conclude the contract; without them we cannot process it. We do not carry out automated decision-making or profiling with legal effects.',
        ],
      },
      {
        heading: '4. Who we share it with',
        body: [
          'We share data only with those who need it to run the store: payment providers, carriers, the provider of the store platform and of email and hosting services. They act on our instructions or under their own data protection obligations. We do not sell personal data.',
          ...adNetworkSharing(ctx),
        ],
      },
      {
        heading: '5. How long',
        body: ['We keep order data and invoices for as long as accounting and tax law requires (usually 10 years) and for as long as claims under the contract can be made; other data only as long as needed for the purposes above, and data based on consent until you withdraw it.'],
      },
      {
        heading: '6. Your rights',
        body: [
          `You have the right to access your data, to have it corrected or erased, to restrict its processing and to data portability, the right to object to processing based on legitimate interest and the right to withdraw consent at any time. Write to us ${b.email ? `at ${b.email}` : 'using the details above'}. You also have the right to lodge a complaint with a supervisory authority – in the Czech Republic, the Office for Personal Data Protection (${UOOU.name}), ${UOOU.address}, ${UOOU.web}.`,
        ],
      },
      { body: [`This policy applies from ${textsDate(L)}.`] },
    ],
  }
}

function cookies(ctx: LegalCtx): LegalPage {
  const analytics = ctx.tools.filter((t) => t.category === 'analytics')
  const marketing = ctx.tools.filter((t) => t.category === 'marketing')
  const line = (t: (typeof ctx.tools)[number]) => toolLine(t, L, 'Cookies')
  return {
    title: 'Cookie Policy',
    lang: L,
    sections: [
      {
        heading: '1. What are cookies',
        body: ['Cookies are small text files a website stores on your device. This store uses them to work and, with your consent, to understand how it is used and to measure our ads.'],
      },
      {
        heading: '2. Cookies we use',
        body: [
          "Necessary (always on): the cart, checkout and your cookie choice (kept in your browser's local storage), the store-lang cookie, which remembers for 1 year the language you picked yourself, and the store's saved translations. The store cannot work without them, so they cannot be switched off.",
          analytics.length
            ? 'Analytics (optional, only with your consent):'
            : 'Analytics (optional): this store currently uses no analytics tool. If it starts to, it will be listed here and used only with your consent.',
          ...analytics.map(line),
          'Marketing (optional, only with your consent): the store_attribution cookie remembers for 30 days which ad link brought you, so an order is credited to the right ad; it stays in this store and is not shared with ad networks.',
          ...marketing.map(line),
          ...(marketing.length
            ? ['These ad networks receive the pages you view, the products you look at or add to the cart, and your orders with their value, linked to the identifiers in their cookies; they may combine it with what they know from your account with them. See our Privacy Policy.']
            : []),
        ],
      },
      {
        heading: '3. Managing cookies',
        body: [
          "Nothing optional runs before you answer the cookie banner: you can accept all, keep only the necessary cookies, or choose in Settings. You can change or withdraw your choice at any time with the Cookie settings button on this page; the cookies of anything you switch off are deleted from this store's domain. You can also delete cookies in your browser settings.",
        ],
      },
      { body: [`This policy applies from ${textsDate(L)}. Contact ${ctx.b.email || 'us via the Contact page'} with any questions about it.`] },
    ],
  }
}

function contact(ctx: LegalCtx): LegalPage {
  const b = ctx.b
  const lines: string[] = []
  if (b.name) lines.push(b.name)
  const addr = fullAddress(b, L)
  if (addr) lines.push(addr)
  if (b.email) lines.push(`Email: ${b.email}`)
  if (b.phone) lines.push(`Phone: ${b.phone}`)
  if (b.taxId) lines.push(`Company ID: ${b.taxId}`)
  if (b.vatId) lines.push(`VAT ID: ${b.vatId}`)
  return { title: 'Contact', lang: L, sections: [{ body: lines.length ? lines : ['Contact details have not been added yet.'] }] }
}

export const en: LegalPack = {
  terms: (ctx) => (ctx.czech ? termsCz(ctx) : termsGeneric(ctx)),
  privacy,
  cookies,
  contact,
}
