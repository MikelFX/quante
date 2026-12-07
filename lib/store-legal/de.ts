// Die Rechtstexte des Shops auf Deutsch (CLAUDE.md §13zh): Übersetzung der AGB nach tschechischem Recht
// für Verkäufer in Tschechien (Widerrufsbelehrung und Muster-Widerrufsformular im Wortlaut von Anhang I
// der Richtlinie 2011/83/EU), allgemeine AGB für Verkäufer anderswo. Geprüft am 2026-12-07.

import { STORE_STRINGS } from '../store-template/i18n-strings.ts'
import {
  COI, LANG_NAMES_IN, UOOU, fullAddress, listOf, textsDate, toolLine, toolName,
  type LegalCtx, type LegalPack, type LegalPage,
} from './shared.ts'

const L = 'de' as const
const W = STORE_STRINGS.de

function seller(ctx: LegalCtx): string {
  return ctx.b.name || 'der Betreiber des Shops'
}

function contactLine(ctx: LegalCtx): string {
  const b = ctx.b
  const parts = [b.email ? `E-Mail ${b.email}` : '', b.phone ? `Telefon ${b.phone}` : ''].filter(Boolean)
  return parts.length ? parts.join(', ') : 'siehe Seite Kontakt'
}

function sellerIntro(ctx: LegalCtx): string {
  const b = ctx.b
  const ids = [b.taxId ? `Ident.-Nr. ${b.taxId}` : '', b.vatId ? `USt-IdNr. ${b.vatId}` : ''].filter(Boolean).join(', ')
  const addr = fullAddress(b, L)
  return `Verkäufer ist ${seller(ctx)}${ids ? ` (${ids})` : ''}${addr ? `, mit Sitz in ${addr}` : ''} („Verkäufer“ oder „wir“). Kontakt: ${contactLine(ctx)}.`
}

function payments(ctx: LegalCtx): string[] {
  const p = ctx.p
  const out = ['per Karte über ein sicheres Zahlungs-Gateway']
  if (p?.providers?.length) out.push('online per Karte oder Bank-Button über ein Zahlungs-Gateway')
  if (p?.bankTransfer?.enabled === true) out.push('per Banküberweisung – Kontonummer, Betrag und Verwendungszweck sehen Sie nach Absenden der Bestellung und in der Bestätigungs-E-Mail; wir versenden, sobald die Zahlung bei uns eingegangen ist')
  if (p?.cod?.enabled === true) out.push('per Nachnahme – Sie zahlen bei Zustellung des Pakets; den Aufpreis sehen Sie im Warenkorb')
  return out
}

function shippingMethods(ctx: LegalCtx): string {
  const s = ctx.s
  const names = (s?.methods ?? []).map((m) => m.label).filter(Boolean)
  if (s?.pickupEnabled) names.push('Selbstabholung')
  return names.length ? listOf(names, 'und') : 'die im Warenkorb angezeigten Versandarten'
}

function langList(ctx: LegalCtx): string {
  return listOf(ctx.langs.map((l) => LANG_NAMES_IN.de[l]), 'und')
}

function termsCz(ctx: LegalCtx): LegalPage {
  const b = ctx.b
  const addr = fullAddress(b, L)
  const who = [seller(ctx), addr, b.phone ? `Tel. ${b.phone}` : '', b.email ? `E-Mail ${b.email}` : ''].filter(Boolean).join(', ')
  const returnTo = [seller(ctx), addr].filter(Boolean).join(', ')
  return {
    title: 'Allgemeine Geschäftsbedingungen',
    lang: L,
    sections: [
      {
        heading: '1. Allgemeines',
        body: [
          `Diese Allgemeinen Geschäftsbedingungen gelten für den Kauf von Waren in diesem Onlineshop. ${sellerIntro(ctx)}`,
          'Soweit diese Bedingungen nichts regeln, gilt das tschechische Gesetz Nr. 89/2012 Slg., Bürgerliches Gesetzbuch, und, wenn Sie Verbraucher sind, auch das Gesetz Nr. 634/1992 Slg. über den Verbraucherschutz. Verbraucher ist, wer außerhalb seiner gewerblichen oder selbständigen beruflichen Tätigkeit kauft.',
        ],
      },
      {
        heading: '2. Bestellung und Vertragsschluss',
        body: [
          'Wählen Sie die Waren aus und legen Sie sie in den Warenkorb. Im Warenkorb geben Sie Ihren Namen, Ihre E-Mail-Adresse, optional Ihre Telefonnummer und die Lieferadresse an, wählen Versand- und Zahlungsart und sehen den Gesamtpreis einschließlich Versand und etwaiger Aufpreise.',
          `Bis zum Absenden der Bestellung können Sie alle Angaben im Warenkorb prüfen und korrigieren, Mengen ändern und Waren entfernen – so erkennen und berichtigen Sie Eingabefehler vor dem Absenden. Sie senden die Bestellung mit der Schaltfläche „${W.placeOrder}“ ab (bei Online-Zahlung „${W.proceedToPayment}“); damit verpflichten Sie sich zur Zahlung des Kaufpreises.`,
          'Der Vertrag kommt zustande, sobald wir die Annahme Ihrer Bestellung per E-Mail bestätigen. An offensichtliche Preisfehler (etwa Tippfehler) sind wir nicht gebunden; in diesem Fall kontaktieren wir Sie und erstatten bereits gezahlte Beträge unverzüglich.',
          'Wir speichern den geschlossenen Vertrag (die Bestellung) elektronisch, solange es für seine Erfüllung nötig und gesetzlich vorgeschrieben ist; Dritten ist er nicht zugänglich. Diese AGB sind auf dieser Seite jederzeit abrufbar, und Sie können sie speichern oder ausdrucken.',
          `Der Vertrag kann in folgenden Sprachen geschlossen werden: ${langList(ctx)}. Wir sind an keinen Verhaltenskodex gebunden. Für die Nutzung von Fernkommunikationsmitteln (Internet, Telefon) berechnen wir nichts zusätzlich.`,
        ],
      },
      {
        heading: '3. Preise und Zahlung',
        body: [
          `Die Preise stehen bei den Waren und im Warenkorb${b.vatRegistered ? ' und enthalten die Mehrwertsteuer' : '; der Verkäufer ist nicht umsatzsteuerpflichtig registriert'}. Versandkosten und einen etwaigen Aufpreis für die gewählte Zahlungsart sehen Sie im Warenkorb, bevor Sie die Bestellung absenden.`,
          `Sie können bezahlen: ${payments(ctx).join('; ')}. Welche Zahlungsarten für Ihre Bestellung verfügbar sind, sehen Sie im Warenkorb.`,
          'Nach der Zahlung senden wir Ihnen den Kaufbeleg per E-Mail.',
        ],
      },
      {
        heading: '4. Versand und Lieferung',
        body: [
          `Wir liefern mit: ${shippingMethods(ctx)}. Den Preis jeder Versandart sehen Sie im Warenkorb${ctx.s?.freeShippingFrom ? '; ab dem im Warenkorb angegebenen Betrag ist der Versand kostenlos' : ''}.`,
          'Sofern bei der Ware nichts anderes angegeben ist, versenden wir sie unverzüglich und liefern spätestens 30 Tage nach Vertragsschluss; bei Zahlung per Überweisung beginnt diese Frist mit dem Zahlungseingang.',
          'Prüfen Sie bei der Übernahme, ob die Verpackung unbeschädigt ist. Ist die Sendung offensichtlich beschädigt, können Sie die Annahme verweigern oder den Schaden mit dem Zusteller dokumentieren. Die Gefahr geht mit der Übernahme der Ware auf Sie über.',
        ],
      },
      {
        heading: '5. Widerrufsbelehrung',
        body: [
          'Wenn Sie Verbraucher sind, haben Sie das Recht, einen in diesem Shop geschlossenen Vertrag nach der folgenden Belehrung zu widerrufen.',
          'Widerrufsrecht',
          'Sie haben das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen. Die Widerrufsfrist beträgt vierzehn Tage ab dem Tag, an dem Sie oder ein von Ihnen benannter Dritter, der nicht der Beförderer ist, die Waren in Besitz genommen haben bzw. hat; werden mehrere Waren getrennt geliefert, die letzte Ware.',
          `Um Ihr Widerrufsrecht auszuüben, müssen Sie uns (${who}) mittels einer eindeutigen Erklärung (z. B. ein mit der Post versandter Brief oder E-Mail) über Ihren Entschluss, diesen Vertrag zu widerrufen, informieren. Sie können dafür das beigefügte Muster-Widerrufsformular verwenden, das jedoch nicht vorgeschrieben ist.`,
          'Zur Wahrung der Widerrufsfrist reicht es aus, dass Sie die Mitteilung über die Ausübung des Widerrufsrechts vor Ablauf der Widerrufsfrist absenden.',
          'Folgen des Widerrufs',
          'Wenn Sie diesen Vertrag widerrufen, haben wir Ihnen alle Zahlungen, die wir von Ihnen erhalten haben, einschließlich der Lieferkosten (mit Ausnahme der zusätzlichen Kosten, die sich daraus ergeben, dass Sie eine andere Art der Lieferung als die von uns angebotene, günstigste Standardlieferung gewählt haben), unverzüglich und spätestens binnen vierzehn Tagen ab dem Tag zurückzuzahlen, an dem die Mitteilung über Ihren Widerruf dieses Vertrags bei uns eingegangen ist. Für diese Rückzahlung verwenden wir dasselbe Zahlungsmittel, das Sie bei der ursprünglichen Transaktion eingesetzt haben, es sei denn, mit Ihnen wurde ausdrücklich etwas anderes vereinbart; in keinem Fall werden Ihnen wegen dieser Rückzahlung Entgelte berechnet. Wir können die Rückzahlung verweigern, bis wir die Waren wieder zurückerhalten haben oder bis Sie den Nachweis erbracht haben, dass Sie die Waren zurückgesandt haben, je nachdem, welches der frühere Zeitpunkt ist.',
          `Sie haben die Waren unverzüglich und in jedem Fall spätestens binnen vierzehn Tagen ab dem Tag, an dem Sie uns über den Widerruf dieses Vertrags unterrichten, an uns (${returnTo || 'Anschrift siehe Seite Kontakt'}) zurückzusenden oder zu übergeben. Die Frist ist gewahrt, wenn Sie die Waren vor Ablauf der Frist von vierzehn Tagen absenden.`,
          'Sie tragen die unmittelbaren Kosten der Rücksendung der Waren.',
          'Sie müssen für einen etwaigen Wertverlust der Waren nur aufkommen, wenn dieser Wertverlust auf einen zur Prüfung der Beschaffenheit, Eigenschaften und Funktionsweise der Waren nicht notwendigen Umgang mit ihnen zurückzuführen ist.',
          'Das Widerrufsrecht besteht insbesondere nicht bei Waren, die nach Ihren Vorgaben angefertigt oder eindeutig auf Ihre persönlichen Bedürfnisse zugeschnitten sind, bei Waren, die schnell verderben können, bei versiegelten Waren, die aus Gründen des Gesundheitsschutzes oder der Hygiene nicht zur Rückgabe geeignet sind, wenn ihre Versiegelung entfernt wurde, und bei versiegelten Ton- oder Videoaufnahmen oder Computersoftware, deren Versiegelung entfernt wurde (§ 1837 des tschechischen Bürgerlichen Gesetzbuchs).',
        ],
      },
      {
        heading: '6. Muster-Widerrufsformular',
        body: [
          '(Wenn Sie den Vertrag widerrufen wollen, dann füllen Sie bitte dieses Formular aus und senden Sie es zurück.)',
          `– An: ${[seller(ctx), addr, b.email].filter(Boolean).join(', ')}`,
          '– Hiermit widerrufe(n) ich/wir (*) den von mir/uns (*) abgeschlossenen Vertrag über den Kauf der folgenden Waren (*)/die Erbringung der folgenden Dienstleistung (*):',
          '– Bestellt am (*)/erhalten am (*):',
          '– Name des/der Verbraucher(s):',
          '– Anschrift des/der Verbraucher(s):',
          '– Unterschrift des/der Verbraucher(s) (nur bei Mitteilung auf Papier):',
          '– Datum:',
          '(*) Unzutreffendes streichen.',
        ],
      },
      {
        heading: '7. Mängelrechte (Reklamation)',
        body: [
          'Wir haften dafür, dass die Ware bei der Übernahme mangelfrei ist – insbesondere, dass sie der Beschreibung entspricht, sich für den gewöhnlichen Verwendungszweck eignet und in der vereinbarten Menge und Qualität, mit dem vereinbarten Zubehör und der Anleitung geliefert wird.',
          'Einen Mangel, der sich innerhalb von zwei Jahren nach der Übernahme zeigt, können Sie bei uns geltend machen. Zeigt sich ein Mangel innerhalb eines Jahres nach der Übernahme, wird vermutet, dass die Ware schon bei der Übernahme mangelhaft war, es sei denn, dies ist mit der Art der Ware oder des Mangels unvereinbar.',
          'Ist die Ware mangelhaft, können Sie Reparatur oder Ersatz verlangen. Ist das unmöglich, lehnen wir die Beseitigung ab oder erfolgt sie nicht in angemessener Zeit, tritt der Mangel wiederholt auf oder liegt eine wesentliche Vertragsverletzung vor, können Sie eine angemessene Preisminderung verlangen oder vom Vertrag zurücktreten. Wegen eines unerheblichen Mangels ist ein Rücktritt ausgeschlossen.',
          `Ihre Reklamation senden Sie ${b.email ? `per E-Mail an ${b.email}` : 'per E-Mail'}${addr ? ` oder per Post an ${addr}` : ''}, mit Bestellnummer, Beschreibung des Mangels und gewünschter Abhilfe. Wir bestätigen den Eingang der Reklamation unverzüglich in Textform (wann Sie sie geltend gemacht haben, was sie betrifft und welche Abhilfe Sie wünschen). Wir erledigen die Reklamation unverzüglich, spätestens innerhalb von 30 Tagen nach ihrem Eingang, sofern wir keine längere Frist vereinbaren, und bestätigen Ihnen das Ergebnis in Textform.`,
          'Die reklamierte Ware übernehmen wir auf unsere Kosten. Sie haben Anspruch auf Ersatz der Kosten, die Ihnen bei der Geltendmachung einer berechtigten Reklamation zweckmäßig entstanden sind.',
        ],
      },
      {
        heading: '8. Bewertungen',
        body: ['Zeigt der Shop Bewertungen oder Stimmen von Kunden, prüfen wir nicht, ob sie von Verbrauchern stammen, die die Ware tatsächlich gekauft oder genutzt haben.'],
      },
      {
        heading: '9. Beschwerden und außergerichtliche Streitbeilegung',
        body: [
          `Beschwerden bearbeiten wir ${b.email ? `unter ${b.email}` : 'über die Angaben auf der Seite Kontakt'}.`,
          `Wenn Sie Verbraucher sind, haben Sie das Recht auf außergerichtliche Beilegung von Streitigkeiten aus dem Kaufvertrag. Zuständig ist die Tschechische Handelsinspektion (${COI.name}), ${COI.address}, Tschechien, Ident.-Nr. ${COI.ico}, ${COI.adrUrl}. Den Antrag können Sie spätestens ein Jahr nach dem Tag stellen, an dem Sie den streitigen Anspruch erstmals bei uns geltend gemacht haben.`,
          `Die Einhaltung des Verbraucherschutzrechts überwacht die Tschechische Handelsinspektion (${COI.web}), den Datenschutz das Amt für den Schutz personenbezogener Daten (${UOOU.name}, ${UOOU.web}).`,
        ],
      },
      {
        heading: '10. Schlussbestimmungen',
        body: [
          'Für den Vertrag und diese AGB gilt tschechisches Recht. Wenn Sie Verbraucher mit gewöhnlichem Aufenthalt in einem anderen Mitgliedstaat der Europäischen Union sind, verlieren Sie nicht den Schutz, den Ihnen die zwingenden Bestimmungen des Rechts dieses Staates gewähren.',
          'Wie wir personenbezogene Daten verarbeiten, beschreibt die Datenschutzerklärung.',
          `Diese AGB gelten ab dem ${textsDate(L)}. Für eine Bestellung gilt die Fassung, die beim Absenden gültig war.`,
        ],
      },
    ],
  }
}

function termsGeneric(ctx: LegalCtx): LegalPage {
  const b = ctx.b
  const addr = fullAddress(b, L)
  return {
    title: 'Allgemeine Geschäftsbedingungen',
    lang: L,
    sections: [
      { heading: '1. Verkäufer', body: [`Diese Allgemeinen Geschäftsbedingungen gelten für den Kauf von Waren in diesem Onlineshop. ${sellerIntro(ctx)}`] },
      {
        heading: '2. Bestellung und Vertragsschluss',
        body: [
          `Bis zum Absenden der Bestellung können Sie alle Angaben im Warenkorb prüfen und korrigieren. Sie senden die Bestellung mit der Schaltfläche „${W.placeOrder}“ ab (bei Online-Zahlung „${W.proceedToPayment}“); damit verpflichten Sie sich zur Zahlung des Kaufpreises. Der Vertrag kommt zustande, sobald wir die Annahme Ihrer Bestellung per E-Mail bestätigen.`,
          `Der Vertrag kann in folgenden Sprachen geschlossen werden: ${langList(ctx)}.`,
        ],
      },
      { heading: '3. Preise und Zahlung', body: [`Die Preise sind Endpreise und stehen bei den Waren und im Warenkorb, zusammen mit den Versandkosten. Sie können bezahlen: ${payments(ctx).join('; ')}.`] },
      { heading: '4. Versand', body: [`Wir liefern mit: ${shippingMethods(ctx)}. Preise und voraussichtliche Lieferzeiten sehen Sie im Warenkorb.`] },
      {
        heading: '5. Widerruf und Reklamationen',
        body: [
          `Wenn Sie Verbraucher sind, können Sie einen Fernabsatzvertrag innerhalb der gesetzlichen Frist (in der Europäischen Union 14 Tage ab Erhalt der Ware) ohne Angabe von Gründen widerrufen. Senden Sie Widerruf oder Reklamation ${b.email ? `an ${b.email}` : 'an die Angaben auf der Seite Kontakt'}${addr ? ` oder an ${addr}` : ''}. Ihre gesetzlichen Mängelrechte bleiben unberührt.`,
        ],
      },
      {
        heading: '6. Anwendbares Recht',
        body: [
          'Für den Vertrag gilt das Recht des Staates, in dem der Verkäufer seinen Sitz hat; wenn Sie Verbraucher sind, verlieren Sie nicht den Schutz, den Ihnen die zwingenden Bestimmungen des Rechts Ihres gewöhnlichen Aufenthaltsstaates gewähren.',
          `Diese AGB gelten ab dem ${textsDate(L)}.`,
        ],
      },
    ],
  }
}

function adNetworkSharing(ctx: LegalCtx): string[] {
  if (!ctx.tools.length) return []
  const names = ctx.tools.map((t) => `${toolName(t, L)} (${t.provider})`).join(', ')
  return [
    `Nur wenn Sie es im Cookie-Banner erlauben, erhalten die in unserer Cookie-Richtlinie genannten Analyse- und Werbetools – ${names} – Daten über Ihren Besuch: die aufgerufenen Seiten, angesehene und in den Warenkorb gelegte Produkte, Ihre Bestellungen und deren Wert, zusammen mit Ihrer IP-Adresse, Browserdaten und den Kennungen in ihren Cookies. Sie nutzen sie, um unsere Werbung und unseren Shop zu messen, die Werbenetzwerke auch, um Ihnen passende Werbung zu zeigen. Für die Erhebung und Übermittlung dieser Daten sind wir gemeinsam mit dem Anbieter verantwortlich; was ein Anbieter danach damit tut, regelt seine eigene Datenschutzerklärung, und einige können die Daten mit den dort beschriebenen Garantien außerhalb der EU übermitteln. Sie können Ihre Einwilligung jederzeit in den Cookie-Einstellungen auf der Seite Cookie-Richtlinie widerrufen.`,
  ]
}

function privacy(ctx: LegalCtx): LegalPage {
  const b = ctx.b
  const addr = fullAddress(b, L)
  return {
    title: 'Datenschutzerklärung',
    lang: L,
    sections: [
      { heading: '1. Verantwortlicher', body: [`Verantwortlicher für Ihre personenbezogenen Daten ist ${seller(ctx)}${b.taxId ? `, Ident.-Nr. ${b.taxId}` : ''}${addr ? `, ${addr}` : ''}. Kontakt: ${contactLine(ctx)}.`] },
      {
        heading: '2. Welche Daten wir verarbeiten',
        body: [
          'Bei einer Bestellung: Name, E-Mail-Adresse, Telefonnummer (falls angegeben), Lieferadresse, Inhalt der Bestellung sowie Zahlungsart und -status. Beim Besuch des Shops: technische Daten wie IP-Adresse und Browsertyp sowie Cookies gemäß unserer Cookie-Richtlinie. Wenn Sie Cookies erlaubt haben und über eine Anzeige gekommen sind, speichern wir mit Ihrer Bestellung auch die Kennzeichnung dieser Anzeige (utm_*-Parameter und die Klick-ID des Werbenetzwerks), um zu sehen, welche Anzeige die Bestellung gebracht hat.',
        ],
      },
      {
        heading: '3. Zwecke und Rechtsgrundlagen',
        body: [
          'Abwicklung der Bestellung, Zahlung, Lieferung und Kommunikation zur Bestellung – Vertragserfüllung (Art. 6 Abs. 1 lit. b DSGVO). Buchhaltung und Steuern – rechtliche Verpflichtung (lit. c). Betrugsprävention und Verteidigung unserer Ansprüche – berechtigtes Interesse (lit. f). Analyse- und Marketing-Cookies und Anzeigenmessung – Ihre Einwilligung (lit. a), die Sie jederzeit widerrufen können.',
          'Die für eine Bestellung nötigen Daten sind für den Vertragsschluss erforderlich; ohne sie können wir die Bestellung nicht abwickeln. Eine automatisierte Entscheidungsfindung oder ein Profiling mit Rechtswirkung findet nicht statt.',
        ],
      },
      {
        heading: '4. Empfänger',
        body: [
          'Wir geben Daten nur an diejenigen weiter, die sie für den Betrieb des Shops benötigen: Zahlungsdienstleister, Versanddienstleister, den Anbieter der Shop-Plattform sowie E-Mail- und Hosting-Dienstleister. Sie handeln nach unseren Weisungen oder nach ihren eigenen Datenschutzpflichten. Wir verkaufen keine personenbezogenen Daten.',
          ...adNetworkSharing(ctx),
        ],
      },
      {
        heading: '5. Speicherdauer',
        body: ['Bestelldaten und Belege bewahren wir so lange auf, wie es das Buchhaltungs- und Steuerrecht verlangt (in der Regel 10 Jahre) und solange Ansprüche aus dem Vertrag geltend gemacht werden können; andere Daten nur so lange wie für die genannten Zwecke nötig, auf Einwilligung beruhende Daten bis zum Widerruf.'],
      },
      {
        heading: '6. Ihre Rechte',
        body: [
          `Sie haben das Recht auf Auskunft über Ihre Daten, auf Berichtigung, Löschung, Einschränkung der Verarbeitung und Datenübertragbarkeit, das Recht, einer auf berechtigtem Interesse beruhenden Verarbeitung zu widersprechen, und das Recht, eine Einwilligung jederzeit zu widerrufen. Schreiben Sie uns ${b.email ? `an ${b.email}` : 'über die oben genannten Kontaktdaten'}. Sie haben außerdem das Recht, sich bei einer Aufsichtsbehörde zu beschweren – in Tschechien beim Amt für den Schutz personenbezogener Daten (${UOOU.name}), ${UOOU.address}, ${UOOU.web}, oder bei der Aufsichtsbehörde Ihres Wohnsitzlandes.`,
        ],
      },
      { body: [`Diese Datenschutzerklärung gilt ab dem ${textsDate(L)}.`] },
    ],
  }
}

function cookies(ctx: LegalCtx): LegalPage {
  const analytics = ctx.tools.filter((t) => t.category === 'analytics')
  const marketing = ctx.tools.filter((t) => t.category === 'marketing')
  const line = (t: (typeof ctx.tools)[number]) => toolLine(t, L, 'Cookies')
  return {
    title: 'Cookie-Richtlinie',
    lang: L,
    sections: [
      {
        heading: '1. Was sind Cookies',
        body: ['Cookies sind kleine Textdateien, die eine Website auf Ihrem Gerät speichert. Dieser Shop nutzt sie, damit er funktioniert, und mit Ihrer Einwilligung auch, um zu verstehen, wie er genutzt wird, und um unsere Werbung zu messen.'],
      },
      {
        heading: '2. Welche Cookies wir verwenden',
        body: [
          'Notwendig (immer aktiv): Warenkorb, Kasse und Ihre Cookie-Auswahl (im lokalen Speicher Ihres Browsers), das Cookie store-lang, das sich 1 Jahr lang die von Ihnen selbst gewählte Sprache merkt, sowie die gespeicherten Übersetzungen des Shops. Ohne sie funktioniert der Shop nicht, daher lassen sie sich nicht abschalten.',
          analytics.length
            ? 'Analyse (optional, nur mit Ihrer Einwilligung):'
            : 'Analyse (optional): Der Shop verwendet derzeit kein Analysetool. Sollte er eines einsetzen, wird es hier aufgeführt und nur mit Ihrer Einwilligung verwendet.',
          ...analytics.map(line),
          'Marketing (optional, nur mit Ihrer Einwilligung): Das Cookie store_attribution merkt sich 30 Tage lang, über welchen Anzeigenlink Sie gekommen sind, damit eine Bestellung der richtigen Anzeige zugeordnet wird; es bleibt in diesem Shop und wird nicht an Werbenetzwerke weitergegeben.',
          ...marketing.map(line),
          ...(marketing.length
            ? ['Diese Werbenetzwerke erhalten die aufgerufenen Seiten, angesehene und in den Warenkorb gelegte Produkte sowie Ihre Bestellungen mit deren Wert, verknüpft mit den Kennungen in ihren Cookies; sie können sie mit dem verbinden, was sie aus Ihrem Konto bei ihnen wissen. Siehe unsere Datenschutzerklärung.']
            : []),
        ],
      },
      {
        heading: '3. Cookies verwalten',
        body: [
          'Bevor Sie im Cookie-Banner antworten, läuft nichts Optionales: Sie können alle akzeptieren, nur die notwendigen Cookies behalten oder in den Einstellungen wählen. Ihre Auswahl können Sie jederzeit mit der Schaltfläche Cookie-Einstellungen auf dieser Seite ändern oder widerrufen; die Cookies aller Dienste, die Sie abschalten, werden von der Domain dieses Shops gelöscht. Cookies können Sie auch in Ihren Browsereinstellungen löschen.',
        ],
      },
      { body: [`Diese Richtlinie gilt ab dem ${textsDate(L)}. Bei Fragen wenden Sie sich an ${ctx.b.email || 'uns über die Seite Kontakt'}.`] },
    ],
  }
}

function contact(ctx: LegalCtx): LegalPage {
  const b = ctx.b
  const lines: string[] = []
  if (b.name) lines.push(b.name)
  const addr = fullAddress(b, L)
  if (addr) lines.push(addr)
  if (b.email) lines.push(`E-Mail: ${b.email}`)
  if (b.phone) lines.push(`Telefon: ${b.phone}`)
  if (b.taxId) lines.push(`Ident.-Nr.: ${b.taxId}`)
  if (b.vatId) lines.push(`USt-IdNr.: ${b.vatId}`)
  return { title: 'Kontakt', lang: L, sections: [{ body: lines.length ? lines : ['Die Kontaktdaten wurden noch nicht eingetragen.'] }] }
}

export const de: LegalPack = {
  terms: (ctx) => (ctx.czech ? termsCz(ctx) : termsGeneric(ctx)),
  privacy,
  cookies,
  contact,
}
