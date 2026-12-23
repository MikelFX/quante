// Content Creator — what the server says about a piece, in the page's language. The English sentence
// is the key (jobs store it); every fixed sentence of run.ts and deliver.ts has its Czech here (tested).
import type { QuanteLang } from '@/lib/quante-lang'

const CS: Record<string, string> = {
  'Something went wrong while preparing. Your credits were returned.': 'Příprava se nepovedla. Kredity jsme vrátili.',
  'Something went wrong while checking the result. Your credits were returned.': 'Kontrola výsledku se nepovedla. Kredity jsme vrátili.',
  'Preparing failed. Your credits were returned — please try again in a moment.': 'Příprava se nepovedla. Kredity jsme vrátili, zkuste to prosím za chvíli znovu.',
  'The plan came back incomplete. Your credits were returned — please try again.': 'Příprava se nedokončila. Kredity jsme vrátili, zkuste to prosím znovu.',
  'The plan came back unreadable. Your credits were returned — please try again.': 'Příprava se nedokončila. Kredity jsme vrátili, zkuste to prosím znovu.',
  'Preparing took too long. Your credits were returned — try a shorter clip.': 'Příprava trvala moc dlouho. Kredity jsme vrátili, zkuste kratší video.',
  'This request cannot be made here. Your credits were returned.': 'Tohle tu vytvořit nejde. Kredity jsme vrátili.',
  'No prompt to render. Your credits were returned.': 'Chybí prompt k vykreslení. Kredity jsme vrátili.',
  'Generation is not set up yet. Your credits were returned.': 'Tvorba se právě zapíná. Kredity jsme vrátili.',
  'The draft to finalise was not found. Your credits were returned.': 'Náhled k dokončení jsme nenašli. Kredity jsme vrátili.',
  'Could not read your upload. Your credits were returned.': 'Nahraný soubor nejde přečíst. Kredity jsme vrátili.',
  'Could not start the render. Your credits were returned.': 'Vykreslení se nepovedlo spustit. Kredity jsme vrátili.',
  'The video model refused this content. Your credits were returned.': 'Tenhle obsah model odmítl. Kredity jsme vrátili.',
  'The render failed. Your credits were returned.': 'Vykreslení se nepovedlo. Kredity jsme vrátili.',
  'Creating is not available right now. Your credits were returned. Please try again later.': 'Tvorba teď není dostupná. Kredity jsme vrátili, zkuste to prosím později.',
  'The check of the result could not run. Your credits were returned.': 'Kontrola výsledku neproběhla. Kredity jsme vrátili.',
  'The result could not be put together. Your credits were returned.': 'Výsledek se nepovedlo složit. Kredity jsme vrátili.',
  'Upload a video (MP4, MOV, WebM), a photo (JPEG, PNG, WebP) or a PDF.': 'Nahrajte video (MP4, MOV, WebM), fotku (JPEG, PNG, WebP) nebo PDF.',
  'The upload did not arrive. Try again.': 'Soubor nedorazil. Zkuste to znovu.',
  'This file type is not supported.': 'Tenhle typ souboru nejde použít.',
  'The file is not what its name says.': 'Soubor není tím, čím se tváří.',
  'The file could not be read.': 'Soubor nejde přečíst.',
  'Checking uploads is not available right now.': 'Kontrola souborů teď není dostupná.',
  'A video needs a video or photo to start from.': 'Video potřebuje na začátek video nebo fotku.',
  'A photo needs a video or photo to start from.': 'Fotka potřebuje na začátek video nebo fotku.',
  'You have reached the hourly limit. Try again later.': 'Dosáhli jste hodinového limitu. Zkuste to později.',
  'This draft is too old to finalise. Make a new version.': 'Náhled už je na finál moc starý. Vytvořte novou verzi.',
  'Your account is on hold.': 'Váš účet je pozastavený.',
  'Uploads are not set up yet.': 'Nahrávání se právě zapíná. Zkuste to prosím později.',
  'Content Creator is not set up yet.': 'Content Creator se právě zapíná. Zkuste to prosím později.',
  'Sign in first.': 'Nejdřív se přihlaste.',
  'Too many requests. Try again in a minute.': 'Moc požadavků najednou. Zkuste to za minutu.',
  'Too many changes. Try again later.': 'Moc změn najednou. Zkuste to později.',
  'Say what the ad sells.': 'Napište, co reklama prodává.',
  'Shop not found.': 'Tenhle e-shop jsme nenašli.',
  'Design not found.': 'Tenhle design už není k dispozici.',
  'The earlier piece is no longer here.': 'Předchozí příspěvek už tu není.',
  'The files of this piece have been deleted.': 'Soubory tohoto příspěvku už jsou smazané.',
  'The piece could not be moved to Ads. Please try again.': 'Příspěvek se nepovedlo přenést do reklam. Zkuste to prosím znovu.',
  'The ad could not be removed. Please try again.': 'Reklamu se nepovedlo odebrat. Zkuste to prosím znovu.',
}
const WRITING = 'The picture came back with writing in it'

export function serverText(lang: QuanteLang, words: string | null | undefined): string | null {
  if (!words) return null
  if (lang === 'en') return words
  if (words.startsWith(WRITING)) return 'V obrázku se objevilo cizí písmo. Kredity jsme vrátili, zkuste to znovu nebo změňte scénu.'
  const size = words.match(/^The file is too big \(max (\d+) MB\)\.$/)
  if (size) return `Soubor je moc velký (nejvýš ${size[1]} MB).`
  const long = words.match(/^Videos can be up to (\d+) seconds long\.$/)
  if (long) return `Video může mít nejvýš ${long[1]} sekund.`
  return CS[words] ?? words
}
