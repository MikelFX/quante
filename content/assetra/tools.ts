// Our five tools as the pages in four languages show them (/web-eshop, /custom, /produkty): Czech here,
// the other languages in ./i18n (ROWS_TOOLS). Each leads to its page on this website, which is English
// (content/tools.ts has every price and limit; none is typed here). Pictures: public/home/i-<id>.webp.
export const assetraTools = {
  label: 'Nástroje',
  title: 'Radši si to uděláte sami?',
  sub: 'Stejná AI, se kterou pracujeme my, je i pro vás. Jeden účet, jedny kredity, nic neinstalujete.',
  more: 'Podívat se',
  prices: { text: 'Kolik stojí kredity a co za ně dostanete, je v ceníku.', label: 'Ceník nástrojů', href: '/pricing' },
  items: [
    { id: 'studio', name: 'Studio', kind: 'postaví celý obchod', text: 'Popíšete, co prodáváte, a dostanete hotový e-shop. Starý obchod převede podle adresy.', href: '/studio' },
    { id: 'ads', name: 'Ads', kind: 'reklamy z jedné fotky', text: 'Z fotky produktu udělá reklamní fotky a videa s hlasem a titulky, v rozměrech pro každou síť.', href: '/ads' },
    { id: 'audit', name: 'Audit', kind: 'dvacet agentů, jeden verdikt', text: 'Dvacet specialistů projde váš e-shop a řekne, co brzdí nákup a jak to opravit.', href: '/audit' },
    { id: 'edit', name: 'Edit', kind: 'kliknete a změníte', text: 'Text, fotku i barvu změníte přímo na stránce. Na co kliknete, to upravíte.', href: '/edit' },
    { id: 'sandbox', name: 'Sandbox', kind: 'pro vaše AI agenty', text: 'Uzavřený počítač v cloudu, kde vaši agenti bezpečně spouštějí kód.', href: '/sandbox' },
  ],
} as const
