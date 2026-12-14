// assetradigital.agency/agents — the human page about our agent layer (lib/agents, owner 2026-12-14:
// „přidej lidskou stránku /agents“). Agents asking for Markdown (Accept: text/markdown, /agents.md,
// or any client that does not prefer HTML) still get the Markdown page from lib/agents/pages.ts.
// Words only: every address comes from AGENT_LINKS, every skill from the A2A card (lib/agents/a2a.ts,
// a test keeps a Czech line for each), every number from GET /api/agent/v1/stats. No prices here.

import type { A2aSkillId } from '@/lib/agents/a2a'

export const agentsPage = {
  path: '/agents',
  title: 'Web pro lidi i pro AI asistenty',
  description: 'Jak AI asistenti (ChatGPT, Claude, Perplexity a další) čtou weby AssetraDigital a Quante: vizitka agenta, MCP server, llms.txt, katalog a pravidla pro AI.',
  hero: {
    tag: 'Pro AI agenty',
    title: 'Web, který přečte člověk i AI asistent',
    lead: 'Čím dál víc lidí se ptá ChatGPT, Clauda nebo Perplexity místo vyhledávače. Naše weby proto mají i vchod pro AI asistenty: najdou v něm nabídku, přesné ceny z našeho fakturačního kódu, všechny stránky jako text a mohou za svého člověka poslat poptávku. Tady ukazujeme, co přesně tam je.',
    checks: ['Bez registrace a bez klíče', 'Ceny přímo z kódu, který účtuje', 'Poptávka jen se souhlasem člověka'],
  },
  skills: {
    label: 'Co umí',
    title: 'Co se tu AI asistent dozví a co může udělat',
    note: 'Stejné schopnosti uvádí naše vizitka agenta (A2A) i MCP server. Nic nekupují, neplatí ani nespouštějí kód.',
    items: {
      'catalog-and-prices': { title: 'Nabídka a ceny', text: 'Všechny služby a produkty AssetraDigital, Quante a Qbox se stavem a přesnými cenami. Co ještě nezveřejňujeme, má hodnotu null, asistent si nic nedomýšlí.' },
      'search-site': { title: 'Hledání na webu', text: 'Hledá česky i anglicky ve všech veřejných stránkách a vrací odstavce s odkazy, které může citovat.' },
      'read-page': { title: 'Stránky jako text', text: 'Každou stránku dostane jako čistý Markdown, bez menu a animací.' },
      contact: { title: 'Kontakt', text: 'Jak nás člověk zastihne: formulář, e-mail, telefon a kde začít s Quante.' },
      changelog: { title: 'Novinky', text: 'Co je nového v Quante, od nejnovějšího.' },
      'agent-ready-stores': { title: 'Obchody pro agenty', text: 'Adresář e-shopů, ve kterých AI asistent umí sám najít zboží, spočítat cenu a objednat.' },
      'request-quote': { title: 'Poptávka za člověka', text: 'Asistent nám pošle poptávku, jen když o to jeho člověk požádá a dá souhlas. Odpovídáme my, přímo člověku.' },
    } satisfies Record<A2aSkillId, { title: string; text: string }>,
  },
  doors: {
    label: 'Vchody',
    title: 'Kudy k nám agenti chodí',
    lead: 'Standardní adresy, které AI nástroje samy hledají. Všechny jsou veřejné a zdarma.',
  },
  policy: {
    label: 'Pravidla',
    title: 'Co AI smí s naším obsahem',
    lead: 'V robots.txt to říkáme strojově čitelně (Content-Signal). Je to přání, ne zámek: slušné AI firmy se jím řídí.',
    items: [
      // Ano / Ne is read from CONTENT_SIGNAL (lib/agents/discovery.ts), never typed here
      { signal: 'search', k: 'Vyhledávání', t: 'Indexovat naše stránky a odkazovat na ně.' },
      { signal: 'ai-input', k: 'Odpovědi AI', t: 'Použít naše stránky v odpovědi, s odkazem na zdroj.' },
      { signal: 'ai-train', k: 'Trénink modelů', t: 'Učit se z našich veřejných textů. Rozhodli jsme se vědomě (prosinec 2026): chceme, aby nás AI modely znaly.' },
    ],
    privateNote: 'Aplikace Quante, účty, objednávky a data zákazníků jsou pro roboty zavřené.',
  },
  numbers: {
    label: 'Čísla',
    title: 'Kolik agentů k nám chodí',
    note: 'Počítáme anonymně: agent = otisk adresy a klienta za den, nic se neukládá v čitelné podobě. Návštěvy z AI asistentů jsou lidé, kteří k nám přišli z odkazu v odpovědi AI.',
  },
  end: {
    title: 'Chcete, aby AI asistenti uměli číst i váš web?',
    lead: 'Totéž umíme připravit pro váš web nebo e-shop. Napište nám, co máte, a probereme to.',
    cta: 'Napsat nám',
  },
} as const
