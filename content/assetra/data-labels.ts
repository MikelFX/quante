// Data labels for our products that handle sensitive data (owner 2026-12-14: „U DocThink (smlouvy) a
// Kapsy (finance) chybí vysvětlení práce s daty. Přidej štítek: co se ukládá, mazání, kdo to vidí.“).
// Every sentence is what the app's code does, read on the date in `checked` (DocThink: repo
// MikelFX/docmodelfinal — app/api/docguard, lib/analysis.ts, app/api/share, lib/analysisHistory.ts;
// Kapsa: repo MikelFX/kapsa — supabase/migrations, app/api/account, app/api/messages, app/api/coach,
// config/limits.ts). When the app changes, change the label in the same breath. Never promise what the
// code does not do (an „erase now“ button DocThink does not have, a retention we don't enforce), and no
// company data (there is no company yet).

export type DataLabelKey = 'stored' | 'kept' | 'erase' | 'who' | 'ai'

export interface DataLabelRow {
  key: DataLabelKey
  /** The question the row answers, as the label's left column. */
  q: string
  /** The answer in a few words. */
  a: string
  /** What exactly, in plain words. */
  text: string
}

export interface DataLabel {
  product: string
  /** The date the rows were checked against the app's code (ISO). */
  checked: string
  title: string
  lead: string
  rows: DataLabelRow[]
}

/** The five questions every label answers, in this order (test). */
export const DATA_LABEL_KEYS: DataLabelKey[] = ['stored', 'kept', 'erase', 'who', 'ai']

export const docThinkData: DataLabel = {
  product: 'DocThink',
  checked: '2026-12-17',
  title: 'Co se děje s vaší smlouvou',
  lead: 'Smlouvy bývají citlivé. Tady je přesně, co DocThink uloží, na jak dlouho a kdo to uvidí.',
  rows: [
    {
      key: 'stored', q: 'Co se ukládá', a: 'Výsledek rozboru, ne smlouva',
      text: 'Samotnou smlouvu (text ani fotky) na serveru neukládáme, jen ji pošleme k vyhodnocení AI. Uložíme výsledek rozboru: verdikt, shrnutí, typ smlouvy, jméno druhé strany a nalezená rizika včetně doslovných citací ze smlouvy. Když si odemknete opravené znění nebo e-mail druhé straně, uložíme i ty. Historie vašich rozborů je jen ve vašem prohlížeči.',
    },
    {
      key: 'kept', q: 'Jak dlouho', a: '30 dní na serveru',
      text: 'Rozbor a odemčené výstupy držíme 30 dní, pak se smažou samy. Odkaz pro sdílení platí 7 dní. Historie v prohlížeči zůstane, dokud ji nesmažete (nejvýš 50 posledních rozborů).',
    },
    {
      key: 'erase', q: 'Mazání', a: 'Hned tlačítkem, jinak po 30 dnech',
      text: 'Pod každým rozborem je tlačítko „Smazat ze serveru“, které hned smaže rozbor, odemčené výstupy i odkaz pro sdílení. Jinak se smažou samy po 30 dnech. Historii v prohlížeči smažete v aplikaci v sekci Historie.',
    },
    {
      key: 'who', q: 'Kdo to vidí', a: 'Vy a ten, komu pošlete odkaz',
      text: 'Rozbor udělaný s přihlášením otevře jen váš účet. Rozbor bez účtu otevře jen ten, kdo má jeho odkaz s náhodným kódem. Odkaz pro sdílení otevře každý, komu ho pošlete. Technický přístup k databázi má jen provozovatel.',
    },
    {
      key: 'ai', q: 'Kam data odcházejí', a: 'AI Claude od Anthropicu',
      text: 'Text nebo fotky smlouvy a vaše otázky k ní zpracuje model Claude od společnosti Anthropic. Anthropic data poslaná přes API podle svých podmínek nepoužívá k tréninku AI a maže je do 30 dnů. Rozbory ukládá Upstash, přihlášení zajišťuje Clerk a platby kartou Stripe.',
    },
  ],
}

export const kapsaData: DataLabel = {
  product: 'Kapsa',
  checked: '2026-12-14',
  title: 'Co se děje s vašimi daty v Kapse',
  lead: 'Finance jsou citlivé. Tady je přesně, co Kapsa uloží, na jak dlouho a kdo to uvidí.',
  rows: [
    {
      key: 'stored', q: 'Co se ukládá', a: 'Jen to, co sami zadáte',
      text: 'E-mail pro přihlášení a údaje, které do Kapsy zadáte: výplata, pravidelné platby, rozpočty, dluhy, útraty a denní odpovědi. K tomu konverzace s AI koučem a, když si zapnete večerní připomínku, adresa pro upozornění do telefonu. Kapsa se nepřipojuje k vašemu bankovnímu účtu.',
    },
    {
      key: 'kept', q: 'Jak dlouho', a: 'Dokud máte účet',
      text: 'Údaje zůstávají, dokud je nesmažete nebo nezrušíte účet. Z konverzace s koučem držíme jen posledních 60 zpráv, starší se mažou samy.',
    },
    {
      key: 'erase', q: 'Mazání', a: 'Jedním tlačítkem v Profilu',
      text: 'V Profilu je „Smazat konverzaci s koučem“ a „Smazat účet a všechna data“, které smaže účet a s ním všechny vaše údaje najednou. Jednotlivou útratu smažete v přehledu.',
    },
    {
      key: 'who', q: 'Kdo to vidí', a: 'Jen vy',
      text: 'Databáze pustí každého uživatele jen k jeho vlastním údajům. Technický přístup k databázi má jen provozovatel a aplikace ho používá jen ke smazání účtu a k večerní připomínce.',
    },
    {
      key: 'ai', q: 'Kam data odcházejí', a: 'AI Claude od Anthropicu',
      text: 'Když napíšete koučovi, vaše zpráva, posledních 12 zpráv konverzace, váš rozpočet, dluhy a útraty za poslední zhruba měsíc se pošlou modelu Claude od společnosti Anthropic. Anthropic data poslaná přes API podle svých podmínek nepoužívá k tréninku AI a maže je do 30 dnů. Údaje ukládá Supabase. Limit a úroky počítá kód, ne AI.',
    },
  ],
}

/** „14. 12. 2026“ */
export function checkedLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d}. ${m}. ${y}`
}
