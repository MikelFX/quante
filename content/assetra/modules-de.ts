// German copy of the Quante modules (owner 2026-12-16: EN / CS / DE / RU on every page). Same facts
// as the Czech data in ./modules.ts — that file stays the source of truth for what ships (status, app
// entries, order); this one only translates the words. When a Czech line changes, change it here.

import type { ModuleSlug } from './modules'
import type { ModuleCopy } from './modules-en'

export const MODULES_DE: Record<ModuleSlug, ModuleCopy> = {
  generate: {
    short: 'Ein ganzer Onlineshop aus einer kurzen Beschreibung.',
    tag: 'Generator',
    lead: 'Beschreiben Sie Ihren Shop, und Quante baut ihn: Es schreibt den Code, stellt ihn auf Vercel bereit und sorgt dafür, dass er sich fehlerfrei erstellen lässt.',
    features: [
      { title: 'Briefing im Chat', text: 'Quante fragt wie ein Designer: was Sie verkaufen, an wen, welchen Look Sie wollen und welchen nicht. Aus Ihren Antworten entsteht das Briefing.' },
      { title: 'Eigener Code für jeden Shop', text: 'Seiten und Design werden für jeden Shop einzeln geschrieben. Warenkorb und Kasse laufen auf einem bewährten Kern und funktionieren deshalb immer.' },
      { title: 'Baut und repariert sich selbst', text: 'Der Shop wird testweise auf Vercel gebaut. Schlägt der Build fehl, liest Quante den Fehler, korrigiert den Code und versucht es erneut, bis zu fünfmal.' },
      { title: 'Änderungen in einem Satz', text: 'Beschreiben Sie eine Änderung im Chat, und Quante setzt sie um.' },
      { title: 'Eigene Verwaltung', text: 'Bestellungen, Produkte und Kunden. Zahlungen über Comgate, GoPay oder PayPal, Versandetiketten für Zásilkovna, GLS und DHL.' },
      { title: 'Der Code gehört Ihnen', text: 'Laden Sie das ganze Projekt als ZIP herunter. Sie zahlen einmal pro Shop, jeder weitere Download ist kostenlos.' },
    ],
    note: 'Lässt sich ein Shop auch nach fünf Korrekturen nicht erstellen, bekommen Sie die Credits für die Generierung zurück. Die Korrekturen selbst sind kostenlos.',
    links: {
      qscan: 'Qscan übernimmt Ihren bestehenden Shop anhand seiner Adresse.',
      qdit: 'Details passen Sie von Hand direkt auf der Seite an.',
      qads: 'Werbefotos und -videos für die fertigen Produkte.',
    },
    appLabel: 'Shop erstellen',
  },
  qscan: {
    short: 'Macht aus Ihrem bestehenden Shop anhand der Adresse einen neuen, besseren Shop in Quante.',
    tag: 'Scan',
    badge: 'Neu',
    lead: 'Geben Sie die Adresse eines Shops oder einer Website ein. Qscan übernimmt Produkte, Preise, Fotos, Videos und Texte, und Quante baut daraus einen neuen, deutlich schöneren Shop.',
    features: [
      { title: 'Nur die Adresse', text: 'Shopify, WooCommerce, Shoptet oder eine einfache Website. Nichts muss von Hand exportiert werden.' },
      { title: 'Produkte, Fotos, Videos', text: 'Qscan geht den Shop durch und sammelt Produkte mit Preisen und Varianten, Fotos, Videos, Texte, Farben und Schriften.' },
      { title: 'Fotos liegen bei uns', text: 'Fotos und Videos werden zu uns kopiert, damit der neue Shop auch dann funktioniert, wenn Sie den alten abschalten.' },
      { title: 'Ein neuer Shop in Quante', text: 'Aus dem Scan wird ein ganz normaler Quante-Shop, den Sie im Studio weiter bearbeiten.' },
      { title: 'Hosting oder Code', text: 'Hosten Sie den fertigen Shop monatlich oder jährlich bei uns oder laden Sie den gesamten Code herunter.' },
    ],
    note: 'Scannen Sie nur einen Shop, der Ihnen gehört oder dessen Inhalte Sie verwenden dürfen. Von YouTube und Vimeo eingebettete Videos werden nicht kopiert. Der Scan ist kostenlos, der Aufbau des Shops kostet so viel wie eine normale Generierung.',
    links: {
      generate: 'Quante Generate baut den gescannten Shop.',
      qdit: 'Änderungen nach dem Umzug machen Sie in Qdit.',
      qgent: 'Die 20 Agenten von Qgent prüfen den alten Shop, und der neue erhält die Vorschläge, die Sie angenommen haben.',
    },
    appLabel: 'Shop scannen',
  },
  qgent: {
    short: '20 Agenten prüfen Ihren Shop gleichzeitig, schlagen Änderungen vor oder bauen daraus einen neuen.',
    tag: '20 Agenten',
    badge: '20 Agenten',
    lead: 'Zwanzig Agenten gehen Ihren Onlineshop gleichzeitig Schicht für Schicht durch, schlagen Änderungen vor, und Sie wählen die aus, die Sie wollen.',
    features: [
      { title: 'Nur die Adresse', text: 'Geben Sie die Adresse des Shops ein, und die Agenten lesen die Startseite und eine Produktseite. Nichts zu installieren.' },
      { title: '20 Spezialisten zugleich', text: 'Jeder Agent achtet auf etwas anderes: Überschriften, Texte, Buttons, Produkte, Preise, Versand, Vertrauen, SEO, Barrierefreiheit, Mobilansicht, Geschwindigkeit und das rechtliche Minimum.' },
      { title: 'Live, Schicht für Schicht', text: 'Sie sehen zu, wie die Agenten die Seite Schicht für Schicht durchgehen; Vorschläge erscheinen, sobald sie gefunden werden.' },
      { title: 'Ja oder nein', text: 'Nehmen Sie jeden Vorschlag an oder lehnen Sie ihn ab. Auf Ihrer Website ändert sich nichts, und wir speichern nichts.' },
      { title: 'Aus dem alten Shop ein neuer', text: 'Anhand der Adresse bauen die Agenten in Quante einen neuen Shop mit den angenommenen Vorschlägen. Sie sehen zu, wie er Teil für Teil entsteht.' },
      { title: 'Im Studio für Ihren Shop', text: 'Bei einem in Quante erstellten Shop prüft Qgent auch den Code. Jede Änderung zeigt es zuerst, führt sie erst nach Ihrer Bestätigung aus, und sie lässt sich rückgängig machen. Zahlungen, Versand und Preise ändert es nie ohne gesonderte Bestätigung.' },
    ],
    note: 'Schicken Sie die Agenten nur zu einem Shop, der Ihnen gehört oder dessen Inhalte Sie verwenden dürfen. Die Code-Prüfung eines Quante-Shops finden Sie im Studio im Modus „Qgent“. Auf der Website von AssetraDigital beantwortet Qgent außerdem Fragen der Besucher.',
    links: {
      qscan: 'Der neue Shop aus dem alten entsteht auf Grundlage eines Qscan-Scans.',
      generate: 'Quante Generate baut den neuen Shop mit den angenommenen Vorschlägen.',
      qdit: 'Statt einen Vorschlag zu bestätigen, können Sie die Änderung in Qdit von Hand machen.',
      qads: 'Was es über Ihren Shop erfahren hat, gibt es für Werbung an Qads weiter.',
    },
    appLabel: '20 Agenten losschicken',
  },
  qdit: {
    short: 'Von Hand bearbeiten, direkt auf der Seite: klicken, umschreiben, verschieben.',
    tag: 'Editor',
    lead: 'Bearbeiten Sie von Hand, direkt auf der Seite. Klicken Sie auf einen Text und schreiben Sie ihn um, verschieben oder löschen Sie Elemente. KI nur, wenn Sie wollen.',
    features: [
      { title: 'Klicken und umschreiben', text: 'Ein Doppelklick auf einen Text in der Live-Vorschau des Shops genügt, um ihn zu bearbeiten.' },
      { title: 'Design je Gerät', text: 'Schriften, Farben, Layout, Abstände und Rahmen, getrennt für Computer, Tablet und Smartphone.' },
      { title: 'Verschieben, hinzufügen, löschen', text: 'Elemente nach oben oder unten verschieben, einen Button, eine Überschrift, einen Text oder ein Bild hinzufügen.' },
      { title: 'KI auf Wunsch', text: 'Fragen Sie Quante zum ausgewählten Element oder lassen Sie die KI ein neues erstellen.' },
      { title: 'Für Kunden geht nichts kaputt', text: 'Änderungen werden als Entwurf gespeichert. Kunden sehen sie erst, wenn Sie auf „Veröffentlichen“ klicken.' },
      { title: 'Geschützte Bereiche', text: 'Warenkorb, Kasse und Rechtsseiten fasst der Editor nie an, damit der Shop immer funktioniert.' },
    ],
    note: 'Den Editor finden Sie im Studio jedes Shops unter „Edit visually“. Er funktioniert am Computer.',
    links: {
      generate: 'Sie bearbeiten einen Shop, den Quante Generate gebaut hat.',
      qgent: 'Qgent schlägt Ihnen die Änderungen vor.',
    },
    appLabel: 'Quante öffnen',
  },
  qads: {
    short: 'Werbevideos und -fotos für Ihren Shop, fertig zum Herunterladen.',
    tag: 'Werbung',
    badge: 'Neu',
    lead: 'Werbefotos und -videos aus Fotos Ihres Produkts. Laden Sie die fertigen Dateien herunter und nutzen Sie sie, wo Sie möchten.',
    features: [
      { title: 'Aus einem Produktfoto', text: 'Laden Sie ein bis vier Fotos des Produkts hoch und geben Sie seinen Namen und eine kurze Beschreibung ein.' },
      { title: 'Formate für Social Media', text: '9:16, 4:5, 1:1 und 16:9, bis zu vier Varianten je Format.' },
      { title: 'Fünf Stile', text: 'Packshot, Lifestyle, UGC, filmisch und minimalistisch.' },
      { title: 'Videos in 1080p, 4 bis 30 Sekunden', text: 'Scharfe Videos für Anzeigen und Stories.' },
      { title: 'Character', text: 'Erstellen Sie eine KI-Figur, die in einem 10 oder 15 Sekunden langen Hochformatvideo mit Stimme und Lippensynchronisation über Ihr Produkt spricht. Das Skript schreibt die KI anhand des Produktfotos.' },
      { title: 'Werbetexte', text: 'Hook, Haupttext, Überschrift, Call-to-Action, Skript und Untertitel. Auf Tschechisch, Slowakisch, Englisch oder Deutsch.' },
      { title: 'Fertig zum Herunterladen', text: 'Jede Datei einzeln oder alles als ZIP. Qads veröffentlicht nichts; wo Ihre Anzeigen laufen, entscheiden Sie.' },
    ],
    note: 'Fotos und Videos entstehen mit Higgsfield. Credits werden im Voraus abgebucht und für fehlgeschlagene Elemente erstattet.',
    links: {
      generate: 'Werbung für die Produkte eines Shops, den Quante Generate gebaut hat.',
      qgent: 'Qgent gibt Qads weiter, was es über Ihren Shop weiß.',
    },
    appLabel: 'Qads öffnen',
  },
  qails: {
    short: 'Die E-Mails all Ihrer Shops an einem Ort.',
    tag: 'E-Mail',
    lead: 'Die E-Mails all Ihrer Shops an einem Ort, nach Shop sortiert.',
    features: [
      { title: 'Ein Posteingang', text: 'Bestellungen, Fragen und Reklamationen aus allen Shops zusammen.' },
      { title: 'Nach Shop', text: 'Jede Nachricht zeigt, zu welchem Shop sie gehört.' },
      { title: 'Suche über alle Shops', text: 'Eine Suche durchsucht die E-Mails aller Shops.' },
    ],
    note: 'Qails ist in Entwicklung; einen Termin nennen wir noch nicht.',
    links: {
      generate: 'E-Mails der Shops, die Quante Generate gebaut hat.',
      qgent: 'Qgent wird auch wissen, wonach Ihre Kunden fragen.',
    },
  },
}

export const QUANTE_INTRO_DE = {
  sub: 'Ihr ganzer Onlineshop an einem Ort: generieren, bearbeiten, bewerben und betreiben.',
}

export const QUANTE_FLOW_DE: Record<ModuleSlug, { title: string; text: string }> = {
  qscan: { title: 'Umzug', text: 'Qscan übernimmt Ihren bestehenden Shop anhand seiner Adresse.' },
  generate: { title: 'Aufbau', text: 'Quante Generate baut den Shop aus einem Briefing und sorgt dafür, dass er sich erstellen lässt.' },
  qdit: { title: 'Feinschliff', text: 'In Qdit bearbeiten Sie Texte, Look und Layout direkt auf der Seite.' },
  qgent: { title: 'Prüfung', text: 'Die zwanzig Agenten von Qgent gehen den Shop Schicht für Schicht durch, und Sie nehmen die Vorschläge an, die Sie wollen.' },
  qads: { title: 'Werbung', text: 'Qads erstellt Werbefotos und -videos zum Herunterladen.' },
  qails: { title: 'Kommunikation', text: 'Qails bringt die E-Mails all Ihrer Shops an einen Ort.' },
}

export const QUANTE_START_DE = {
  title: 'Womit möchten Sie anfangen?',
  sub: 'Wählen Sie ein Ziel, und Quante bringt Sie direkt zum richtigen Produkt, das Briefing schon ausgefüllt.',
  goals: {
    ads: { title: 'Werbung für ein Produkt', text: 'Werbevideos und -fotos, eine KI-Figur, die das Produkt präsentiert, oder ein 30-Tage-Plan.' },
    scan: { title: 'Meinen Shop umziehen', text: 'Geben Sie die Adresse ein, und Qscan baut aus Produkten, Fotos und Texten einen neuen Shop.' },
    new: { title: 'Ein neuer Shop', text: 'Beschreiben Sie, was Sie verkaufen, und Quante baut den ganzen Shop samt Kasse.' },
    qgent: { title: 'Meinen Shop prüfen', text: 'Geben Sie die Adresse ein, und 20 Agenten gehen ihn Schicht für Schicht durch. Nehmen Sie ihre Vorschläge an oder lehnen Sie sie ab.' },
  } as Record<string, { title: string; text: string }>,
}

const DE_LIVE = ['Noch kein Modul ist verfügbar', 'Ein Modul ist verfügbar', 'Zwei Module sind verfügbar', 'Drei Module sind verfügbar', 'Vier Module sind verfügbar', 'Fünf Module sind verfügbar', 'Sechs Module sind verfügbar']

/** „Fünf Module sind verfügbar und sofort nutzbar. Qails ist in Entwicklung.“ */
export function statusLineDe(live: number, dev: string[]): string {
  const devText = !dev.length ? '' : dev.length === 1 ? ` ${dev[0]} ist in Entwicklung.` : ` ${dev.slice(0, -1).join(', ')} und ${dev[dev.length - 1]} sind in Entwicklung.`
  return `${DE_LIVE[live] ?? `${live} Module sind verfügbar`}${live ? ' und sofort nutzbar.' : '.'}${devText}`
}
