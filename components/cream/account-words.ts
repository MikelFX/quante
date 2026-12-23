import { ruCredits, type SiteLang } from '@/lib/site-lang'

// The account in the bar, in the four languages of the website (lib/site-lang.ts).
interface Words { account: string; credits: (n: number) => string; buy: string; dashboard: string; settings: string; out: string; verify: string; agency: string }
export const ACCOUNT: Record<SiteLang, Words> = {
  en: { account: 'Your account', credits: (n) => `${n} ${n === 1 ? 'credit' : 'credits'}`, buy: 'Buy credits', dashboard: 'Dashboard', settings: 'Account settings', out: 'Sign out', verify: 'Verify your e-mail to get your free credits.', agency: 'Agency plan. Creator is paid in credits.' },
  cs: { account: 'Váš účet', credits: (n) => `${n} ${n === 1 ? 'kredit' : n > 1 && n < 5 ? 'kredity' : 'kreditů'}`, buy: 'Dokoupit kredity', dashboard: 'Dashboard', settings: 'Nastavení účtu', out: 'Odhlásit se', verify: 'Potvrďte svůj e-mail a dostanete kredity zdarma.', agency: 'Tarif Agency. Creator se platí kredity.' },
  de: { account: 'Ihr Konto', credits: (n) => `${n} ${n === 1 ? 'Credit' : 'Credits'}`, buy: 'Credits kaufen', dashboard: 'Dashboard', settings: 'Kontoeinstellungen', out: 'Abmelden', verify: 'Bestätigen Sie Ihre E-Mail und Sie bekommen Gratis-Credits.', agency: 'Tarif Agency. Creator wird mit Credits bezahlt.' },
  ru: { account: 'Ваш аккаунт', credits: ruCredits, buy: 'Купить кредиты', dashboard: 'Панель', settings: 'Настройки аккаунта', out: 'Выйти', verify: 'Подтвердите e-mail и получите бесплатные кредиты.', agency: 'Тариф Agency. Creator оплачивается кредитами.' },
}
