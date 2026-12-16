import type { SiteLang } from '@/lib/site-lang'

// Titles and descriptions of the Quante pages per language (the pages under
// app/(site)/(quante)/l/[lang]/quante). The overview's description adds the intro line itself.
export const PAGE_META: Record<SiteLang, {
  homeTitle: string
  homeTail: string
  inDev: string
  agencyTitle: string
  agencyDescription: string
}> = {
  cs: {
    homeTitle: 'Quante — celý e-shop na jednom místě',
    homeTail: ' Generate, Qscan, Qgent s 20 agenty, Qdit, Qads a další produkty v jednom propojeném celku.',
    inDev: ' (ve vývoji)',
    agencyTitle: 'Quante pro agentury: Agency bez kreditů',
    agencyDescription: 'Měsíční tarif Agency pro agentury a studia: neomezeně obchodů, hromadné generování, úpravy, Qads i hosting bez kreditů. Měsíčně nebo ročně, s kalkulačkou, kdy se vyplatí.',
  },
  en: {
    homeTitle: 'Quante — your whole online store in one place',
    homeTail: ' Generate, Qscan, Qgent with 20 agents, Qdit, Qads and more in one connected app.',
    inDev: ' (in development)',
    agencyTitle: 'Quante for agencies: Agency without credits',
    agencyDescription: 'The Agency plan for agencies and studios: unlimited stores, batch generation, edits, Qads and hosting without credits. Monthly or yearly, with a calculator for when it pays off.',
  },
  de: {
    homeTitle: 'Quante — Ihr ganzer Onlineshop an einem Ort',
    homeTail: ' Generate, Qscan, Qgent mit 20 Agenten, Qdit, Qads und mehr in einer verbundenen App.',
    inDev: ' (in Entwicklung)',
    agencyTitle: 'Quante für Agenturen: Agency ohne Credits',
    agencyDescription: 'Der Agency-Tarif für Agenturen und Studios: unbegrenzt viele Shops, Stapel-Generierung, Änderungen, Qads und Hosting ohne Credits. Monatlich oder jährlich, mit einem Rechner, ab wann er sich lohnt.',
  },
  ru: {
    homeTitle: 'Quante — весь интернет-магазин в одном месте',
    homeTail: ' Generate, Qscan, Qgent с 20 агентами, Qdit, Qads и другие продукты в одном связанном приложении.',
    inDev: ' (в разработке)',
    agencyTitle: 'Quante для агентств: Agency без кредитов',
    agencyDescription: 'Тариф Agency для агентств и студий: неограниченное число магазинов, пакетная генерация, правки, Qads и хостинг без кредитов. Помесячно или за год, с калькулятором, когда он окупается.',
  },
}
