// Les pages légales de la boutique en français (CLAUDE.md §13zh) : traduction des conditions générales
// de droit tchèque pour les vendeurs établis en République tchèque (information sur la rétractation et
// formulaire type dans la rédaction de l'annexe I de la directive 2011/83/UE), conditions générales
// génériques pour les vendeurs établis ailleurs. Vérifié le 2026-12-07.

import { STORE_STRINGS } from '../store-template/i18n-strings.ts'
import {
  COI, LANG_NAMES_IN, UOOU, fullAddress, listOf, textsDate, toolLine, toolName,
  type LegalCtx, type LegalPack, type LegalPage,
} from './shared.ts'

const L = 'fr' as const
const W = STORE_STRINGS.fr

function seller(ctx: LegalCtx): string {
  return ctx.b.name || 'l’exploitant de la boutique'
}

function contactLine(ctx: LegalCtx): string {
  const b = ctx.b
  const parts = [b.email ? `e-mail ${b.email}` : '', b.phone ? `téléphone ${b.phone}` : ''].filter(Boolean)
  return parts.length ? parts.join(', ') : 'voir la page Contact'
}

function sellerIntro(ctx: LegalCtx): string {
  const b = ctx.b
  const ids = [b.taxId ? `n° d’identification ${b.taxId}` : '', b.vatId ? `n° de TVA ${b.vatId}` : ''].filter(Boolean).join(', ')
  const addr = fullAddress(b, L)
  return `Le vendeur est ${seller(ctx)}${ids ? ` (${ids})` : ''}${addr ? `, dont le siège est situé ${addr}` : ''} (le « vendeur » ou « nous »). Contact : ${contactLine(ctx)}.`
}

function payments(ctx: LegalCtx): string[] {
  const p = ctx.p
  const out = ['par carte bancaire via une passerelle de paiement sécurisée']
  if (p?.providers?.length) out.push('en ligne par carte ou bouton de paiement bancaire via une passerelle de paiement')
  if (p?.bankTransfer?.enabled === true) out.push('par virement bancaire – le numéro de compte, le montant et la référence s’affichent après l’envoi de la commande et figurent dans l’e-mail de confirmation ; nous expédions dès réception du paiement')
  if (p?.cod?.enabled === true) out.push('contre remboursement – vous payez à la livraison du colis ; le supplément est indiqué dans le panier')
  return out
}

function shippingMethods(ctx: LegalCtx): string {
  const s = ctx.s
  const names = (s?.methods ?? []).map((m) => m.label).filter(Boolean)
  if (s?.pickupEnabled) names.push('retrait sur place')
  return names.length ? listOf(names, 'et') : 'les modes indiqués dans le panier'
}

function langList(ctx: LegalCtx): string {
  return listOf(ctx.langs.map((l) => LANG_NAMES_IN.fr[l]), 'et')
}

function termsCz(ctx: LegalCtx): LegalPage {
  const b = ctx.b
  const addr = fullAddress(b, L)
  const who = [seller(ctx), addr, b.phone ? `tél. ${b.phone}` : '', b.email ? `e-mail ${b.email}` : ''].filter(Boolean).join(', ')
  const returnTo = [seller(ctx), addr].filter(Boolean).join(', ')
  return {
    title: 'Conditions générales de vente',
    lang: L,
    sections: [
      {
        heading: '1. Dispositions générales',
        body: [
          `Les présentes conditions générales de vente régissent l’achat de produits dans cette boutique en ligne. ${sellerIntro(ctx)}`,
          'Pour tout ce qui n’est pas prévu par les présentes conditions, s’appliquent la loi tchèque n° 89/2012 Sb., Code civil, et, si vous êtes consommateur, la loi n° 634/1992 Sb. relative à la protection des consommateurs. Est consommateur toute personne qui achète en dehors de son activité commerciale ou professionnelle.',
        ],
      },
      {
        heading: '2. Commande et conclusion du contrat',
        body: [
          'Choisissez les produits et ajoutez-les au panier. Dans le panier, vous indiquez vos nom et prénom, votre e-mail, votre téléphone (facultatif) et l’adresse de livraison, choisissez le mode de livraison et de paiement et voyez le prix total, livraison et éventuels suppléments compris.',
          `Jusqu’à l’envoi de la commande, vous pouvez vérifier et corriger toutes les informations du panier, modifier les quantités et retirer des produits – vous repérez et corrigez ainsi les erreurs de saisie avant l’envoi. Vous envoyez la commande avec le bouton « ${W.placeOrder} » (en cas de paiement en ligne, « ${W.proceedToPayment} ») ; vous vous engagez ainsi à payer le prix.`,
          'Le contrat est conclu lorsque nous confirmons l’acceptation de votre commande par e-mail. Nous ne sommes pas liés par une erreur de prix manifeste (par exemple une faute de frappe) ; dans ce cas, nous vous contactons et vous remboursons sans retard tout montant déjà payé.',
          'Nous archivons le contrat conclu (la commande) sous forme électronique pendant la durée nécessaire à son exécution et prévue par la loi ; il n’est pas accessible aux tiers. Les présentes conditions sont disponibles à tout moment sur cette page, et vous pouvez les enregistrer ou les imprimer.',
          `Le contrat peut être conclu dans les langues suivantes : ${langList(ctx)}. Nous ne sommes liés par aucun code de conduite. Nous ne facturons aucun supplément pour l’utilisation de moyens de communication à distance (internet, téléphone).`,
        ],
      },
      {
        heading: '3. Prix et paiement',
        body: [
          `Les prix figurent sur la fiche des produits et dans le panier${b.vatRegistered ? ', TVA comprise' : ' ; le vendeur n’est pas assujetti à la TVA'}. Les frais de livraison et un éventuel supplément pour le mode de paiement choisi s’affichent dans le panier avant l’envoi de la commande.`,
          `Vous pouvez payer : ${payments(ctx).join(' ; ')}. Les modes de paiement disponibles pour votre commande s’affichent dans le panier.`,
          'Une fois le paiement reçu, nous vous envoyons le justificatif d’achat par e-mail.',
        ],
      },
      {
        heading: '4. Livraison',
        body: [
          `Nous livrons par : ${shippingMethods(ctx)}. Le prix de chaque mode s’affiche dans le panier${ctx.s?.freeShippingFrom ? ' ; au-delà du montant indiqué dans le panier, la livraison est gratuite' : ''}.`,
          'Sauf indication contraire sur le produit, nous l’expédions sans retard et le livrons au plus tard 30 jours après la conclusion du contrat ; en cas de paiement par virement, ce délai court à compter de la réception du paiement.',
          'Vérifiez à la réception que l’emballage est intact. Si le colis est visiblement endommagé, vous pouvez le refuser ou faire constater les dommages par le transporteur. Les risques sont transférés au moment où vous prenez possession des produits.',
        ],
      },
      {
        heading: '5. Information sur le droit de rétractation',
        body: [
          'Si vous êtes consommateur, vous avez le droit de vous rétracter d’un contrat conclu dans cette boutique selon l’information suivante.',
          'Droit de rétractation',
          'Vous avez le droit de vous rétracter du présent contrat sans donner de motif dans un délai de quatorze jours. Le délai de rétractation expire quatorze jours après le jour où vous-même, ou un tiers autre que le transporteur et désigné par vous, prenez physiquement possession du bien ; en cas de plusieurs biens livrés séparément, du dernier bien.',
          `Pour exercer le droit de rétractation, vous devez nous notifier (${who}) votre décision de rétractation du présent contrat au moyen d’une déclaration dénuée d’ambiguïté (par exemple, lettre envoyée par la poste ou courrier électronique). Vous pouvez utiliser le modèle de formulaire de rétractation ci-dessous, mais ce n’est pas obligatoire.`,
          'Pour que le délai de rétractation soit respecté, il suffit que vous transmettiez votre communication relative à l’exercice du droit de rétractation avant l’expiration du délai de rétractation.',
          'Effets de la rétractation',
          'En cas de rétractation de votre part du présent contrat, nous vous rembourserons tous les paiements reçus de vous, y compris les frais de livraison (à l’exception des frais supplémentaires découlant du fait que vous avez choisi, le cas échéant, un mode de livraison autre que le mode moins coûteux de livraison standard proposé par nous) sans retard excessif et, en tout état de cause, au plus tard quatorze jours à compter du jour où nous sommes informés de votre décision de rétractation du présent contrat. Nous procéderons au remboursement en utilisant le même moyen de paiement que celui que vous aurez utilisé pour la transaction initiale, sauf si vous convenez expressément d’un moyen différent ; en tout état de cause, ce remboursement n’occasionnera pas de frais pour vous. Nous pouvons différer le remboursement jusqu’à ce que nous ayons reçu le bien ou jusqu’à ce que vous ayez fourni une preuve d’expédition du bien, la date retenue étant celle du premier de ces faits.',
          `Vous devrez renvoyer ou rendre le bien à nous-mêmes (${returnTo || 'adresse indiquée sur la page Contact'}) sans retard excessif et, en tout état de cause, au plus tard quatorze jours après que vous nous aurez communiqué votre décision de rétractation du présent contrat. Ce délai est réputé respecté si vous renvoyez le bien avant l’expiration du délai de quatorze jours.`,
          'Vous devrez prendre en charge les frais directs de renvoi du bien.',
          'Votre responsabilité n’est engagée qu’à l’égard de la dépréciation du bien résultant de manipulations autres que celles nécessaires pour établir la nature, les caractéristiques et le bon fonctionnement de ce bien.',
          'Le droit de rétractation ne s’applique notamment pas aux biens confectionnés selon vos spécifications ou nettement personnalisés, aux biens susceptibles de se détériorer rapidement, aux biens scellés ne pouvant être renvoyés pour des raisons d’hygiène ou de protection de la santé et qui ont été descellés, ni aux enregistrements audio ou vidéo ou logiciels scellés qui ont été descellés (article 1837 du Code civil tchèque).',
        ],
      },
      {
        heading: '6. Modèle de formulaire de rétractation',
        body: [
          '(Veuillez compléter et renvoyer le présent formulaire uniquement si vous souhaitez vous rétracter du contrat.)',
          `– À l’attention de : ${[seller(ctx), addr, b.email].filter(Boolean).join(', ')}`,
          '– Je/Nous (*) vous notifie/notifions (*) par la présente ma/notre (*) rétractation du contrat portant sur la vente du bien (*)/pour la prestation de services (*) ci-dessous :',
          '– Commandé le (*)/reçu le (*) :',
          '– Nom du (des) consommateur(s) :',
          '– Adresse du (des) consommateur(s) :',
          '– Signature du (des) consommateur(s) (uniquement en cas de notification du présent formulaire sur papier) :',
          '– Date :',
          '(*) Rayez la mention inutile.',
        ],
      },
      {
        heading: '7. Garantie des défauts (réclamations)',
        body: [
          'Nous garantissons que le produit est exempt de défauts au moment où vous en prenez possession – notamment qu’il correspond à sa description, convient à l’usage habituel de ce type de produit et est livré dans la quantité et la qualité convenues, avec les accessoires et le mode d’emploi convenus.',
          'Vous pouvez nous signaler un défaut qui apparaît dans les deux ans suivant la prise de possession. Si un défaut apparaît dans l’année suivant la prise de possession, le produit est présumé avoir été défectueux dès ce moment, sauf si cela est incompatible avec la nature du produit ou du défaut.',
          'Si le produit est défectueux, vous pouvez demander sa réparation ou son remplacement. Si cela est impossible, si nous refusons de remédier au défaut ou n’y remédions pas dans un délai raisonnable, si le défaut se reproduit ou s’il s’agit d’une violation essentielle du contrat, vous pouvez demander une réduction de prix appropriée ou résoudre le contrat. Un défaut mineur ne permet pas de résoudre le contrat.',
          `Envoyez votre réclamation ${b.email ? `par e-mail à ${b.email}` : 'par e-mail'}${addr ? ` ou par courrier à ${addr}` : ''}, avec le numéro de commande, la description du défaut et la solution souhaitée. Nous en accusons réception sans retard par écrit (date de la réclamation, objet et solution souhaitée). Nous traitons la réclamation sans retard, au plus tard dans les 30 jours suivant sa réception sauf si nous convenons d’un délai plus long, et vous confirmons la solution par écrit.`,
          'Nous reprenons le produit réclamé à nos frais. Vous avez droit au remboursement des frais raisonnablement engagés pour faire valoir une réclamation justifiée.',
        ],
      },
      {
        heading: '8. Avis',
        body: ['Si la boutique affiche des notes ou des avis de clients, nous ne vérifions pas qu’ils proviennent de consommateurs ayant réellement acheté ou utilisé le produit.'],
      },
      {
        heading: '9. Réclamations et règlement extrajudiciaire des litiges',
        body: [
          `Nous traitons les réclamations ${b.email ? `à l’adresse ${b.email}` : 'via les coordonnées de la page Contact'}.`,
          `Si vous êtes consommateur, vous avez droit au règlement extrajudiciaire d’un litige né du contrat de vente. L’organisme compétent est l’Inspection tchèque du commerce (${COI.name}), ${COI.address}, République tchèque, n° d’identification ${COI.ico}, ${COI.adrUrl}. Vous pouvez présenter votre demande au plus tard un an après le jour où vous avez fait valoir pour la première fois auprès de nous le droit objet du litige.`,
          `Le respect du droit de la consommation est contrôlé par l’Inspection tchèque du commerce (${COI.web}) et la protection des données par l’Office pour la protection des données personnelles (${UOOU.name}, ${UOOU.web}).`,
        ],
      },
      {
        heading: '10. Dispositions finales',
        body: [
          'Le contrat et les présentes conditions sont régis par le droit tchèque. Si vous êtes un consommateur ayant sa résidence habituelle dans un autre État membre de l’Union européenne, vous conservez la protection que vous assurent les dispositions impératives du droit de cet État.',
          'Le traitement des données personnelles est décrit dans la Politique de confidentialité.',
          `Les présentes conditions s’appliquent à compter du ${textsDate(L)}. Une commande est régie par la version en vigueur au moment de son envoi.`,
        ],
      },
    ],
  }
}

function termsGeneric(ctx: LegalCtx): LegalPage {
  const b = ctx.b
  const addr = fullAddress(b, L)
  return {
    title: 'Conditions générales de vente',
    lang: L,
    sections: [
      { heading: '1. Vendeur', body: [`Les présentes conditions générales de vente régissent l’achat de produits dans cette boutique en ligne. ${sellerIntro(ctx)}`] },
      {
        heading: '2. Commande et conclusion du contrat',
        body: [
          `Jusqu’à l’envoi de la commande, vous pouvez vérifier et corriger toutes les informations du panier. Vous envoyez la commande avec le bouton « ${W.placeOrder} » (en cas de paiement en ligne, « ${W.proceedToPayment} ») ; vous vous engagez ainsi à payer le prix. Le contrat est conclu lorsque nous confirmons l’acceptation de votre commande par e-mail.`,
          `Le contrat peut être conclu dans les langues suivantes : ${langList(ctx)}.`,
        ],
      },
      { heading: '3. Prix et paiement', body: [`Les prix sont définitifs et figurent sur la fiche des produits et dans le panier, avec les frais de livraison. Vous pouvez payer : ${payments(ctx).join(' ; ')}.`] },
      { heading: '4. Livraison', body: [`Nous livrons par : ${shippingMethods(ctx)}. Les prix et délais de livraison estimés s’affichent dans le panier.`] },
      {
        heading: '5. Rétractation et réclamations',
        body: [
          `Si vous êtes consommateur, vous pouvez vous rétracter d’un contrat conclu à distance dans le délai légal (dans l’Union européenne, 14 jours à compter de la réception des produits) sans donner de motif. Envoyez votre rétractation ou réclamation ${b.email ? `à ${b.email}` : 'aux coordonnées de la page Contact'}${addr ? ` ou à ${addr}` : ''}. Vos droits légaux en cas de défaut ne sont pas affectés.`,
        ],
      },
      {
        heading: '6. Droit applicable',
        body: [
          'Le contrat est régi par le droit de l’État où le vendeur est établi ; si vous êtes consommateur, vous conservez la protection que vous assurent les dispositions impératives du droit de l’État de votre résidence habituelle.',
          `Les présentes conditions s’appliquent à compter du ${textsDate(L)}.`,
        ],
      },
    ],
  }
}

function adNetworkSharing(ctx: LegalCtx): string[] {
  if (!ctx.tools.length) return []
  const names = ctx.tools.map((t) => `${toolName(t, L)} (${t.provider})`).join(', ')
  return [
    `Uniquement si vous l’autorisez dans le bandeau cookies, les outils d’analyse et de publicité cités dans notre Politique cookies – ${names} – reçoivent des données sur votre visite : les pages consultées, les produits regardés ou ajoutés au panier, vos commandes et leur montant, ainsi que votre adresse IP, des données sur votre navigateur et les identifiants de leurs cookies. Ils les utilisent pour mesurer nos publicités et notre boutique, et les régies publicitaires aussi pour vous montrer des publicités pertinentes. Pour la collecte et la transmission de ces données, nous sommes responsables conjointement avec le fournisseur ; ce que le fournisseur en fait ensuite relève de sa propre politique de confidentialité, et certains peuvent les transférer hors de l’UE avec les garanties qui y sont décrites. Vous pouvez retirer votre consentement à tout moment dans les Paramètres des cookies sur la page Politique cookies.`,
  ]
}

function privacy(ctx: LegalCtx): LegalPage {
  const b = ctx.b
  const addr = fullAddress(b, L)
  return {
    title: 'Politique de confidentialité',
    lang: L,
    sections: [
      { heading: '1. Responsable du traitement', body: [`Le responsable du traitement de vos données personnelles est ${seller(ctx)}${b.taxId ? `, n° d’identification ${b.taxId}` : ''}${addr ? `, ${addr}` : ''}. Contact : ${contactLine(ctx)}.`] },
      {
        heading: '2. Données traitées',
        body: [
          'Lors d’une commande : nom et prénom, e-mail, téléphone (s’il est indiqué), adresse de livraison, contenu de la commande, mode et état du paiement. Lors de la visite de la boutique : des données techniques comme l’adresse IP et le type de navigateur, et des cookies selon notre Politique cookies. Si vous avez accepté les cookies et êtes arrivé par une publicité, nous enregistrons aussi avec votre commande les marqueurs de cette publicité (paramètres utm_* et identifiant de clic de la régie) afin de savoir quelle publicité l’a apportée.',
        ],
      },
      {
        heading: '3. Finalités et bases légales',
        body: [
          'Traitement de la commande, paiement, livraison et communication liée à la commande – exécution du contrat (art. 6, par. 1, point b) du RGPD). Comptabilité et fiscalité – obligation légale (point c). Prévention de la fraude et défense de nos droits – intérêt légitime (point f). Cookies d’analyse et de marketing et mesure des publicités – votre consentement (point a), que vous pouvez retirer à tout moment.',
          'Les données nécessaires au traitement d’une commande sont requises pour conclure le contrat ; sans elles, nous ne pouvons pas traiter la commande. Nous ne procédons à aucune décision automatisée ni à aucun profilage produisant des effets juridiques.',
        ],
      },
      {
        heading: '4. Destinataires',
        body: [
          'Nous ne transmettons les données qu’à ceux qui en ont besoin pour faire fonctionner la boutique : prestataires de paiement, transporteurs, fournisseur de la plateforme de la boutique et prestataires de messagerie et d’hébergement. Ils agissent sur nos instructions ou selon leurs propres obligations en matière de protection des données. Nous ne vendons pas de données personnelles.',
          ...adNetworkSharing(ctx),
        ],
      },
      {
        heading: '5. Durée de conservation',
        body: ['Nous conservons les données des commandes et les factures pendant la durée exigée par la législation comptable et fiscale (en général 10 ans) et tant que des droits découlant du contrat peuvent être exercés ; les autres données uniquement le temps nécessaire aux finalités ci-dessus, et les données fondées sur le consentement jusqu’à son retrait.'],
      },
      {
        heading: '6. Vos droits',
        body: [
          `Vous disposez d’un droit d’accès à vos données, de rectification, d’effacement, de limitation du traitement et de portabilité, d’un droit d’opposition au traitement fondé sur l’intérêt légitime et du droit de retirer votre consentement à tout moment. Écrivez-nous ${b.email ? `à ${b.email}` : 'aux coordonnées ci-dessus'}. Vous avez également le droit d’introduire une réclamation auprès d’une autorité de contrôle – en République tchèque, l’Office pour la protection des données personnelles (${UOOU.name}), ${UOOU.address}, ${UOOU.web}, ou l’autorité de votre pays de résidence (en France, la CNIL).`,
        ],
      },
      { body: [`La présente politique s’applique à compter du ${textsDate(L)}.`] },
    ],
  }
}

function cookies(ctx: LegalCtx): LegalPage {
  const analytics = ctx.tools.filter((t) => t.category === 'analytics')
  const marketing = ctx.tools.filter((t) => t.category === 'marketing')
  const line = (t: (typeof ctx.tools)[number]) => toolLine(t, L, 'Cookies')
  return {
    title: 'Politique cookies',
    lang: L,
    sections: [
      {
        heading: '1. Qu’est-ce qu’un cookie',
        body: ['Les cookies sont de petits fichiers texte qu’un site enregistre sur votre appareil. Cette boutique les utilise pour fonctionner et, avec votre accord, pour comprendre comment elle est utilisée et mesurer nos publicités.'],
      },
      {
        heading: '2. Cookies utilisés',
        body: [
          'Nécessaires (toujours actifs) : le panier, la commande et votre choix concernant les cookies (conservés dans le stockage local de votre navigateur), le cookie store-lang, qui mémorise pendant 1 an la langue que vous avez vous-même choisie, et les traductions enregistrées de la boutique. Sans eux la boutique ne fonctionne pas : ils ne peuvent donc pas être désactivés.',
          analytics.length
            ? 'Mesure d’audience (facultatifs, uniquement avec votre accord) :'
            : 'Mesure d’audience (facultatifs) : la boutique n’utilise actuellement aucun outil de mesure d’audience. Si elle en utilise un, il sera indiqué ici et utilisé uniquement avec votre accord.',
          ...analytics.map(line),
          'Marketing (facultatifs, uniquement avec votre accord) : le cookie store_attribution mémorise pendant 30 jours le lien publicitaire par lequel vous êtes arrivé, afin d’attribuer la commande à la bonne publicité ; il reste dans cette boutique et n’est pas transmis aux régies publicitaires.',
          ...marketing.map(line),
          ...(marketing.length
            ? ['Ces régies publicitaires reçoivent les pages consultées, les produits regardés ou ajoutés au panier et vos commandes avec leur montant, liés aux identifiants de leurs cookies ; elles peuvent les rapprocher de ce qu’elles savent grâce à votre compte chez elles. Voir notre Politique de confidentialité.']
            : []),
        ],
      },
      {
        heading: '3. Gérer les cookies',
        body: [
          'Rien de facultatif ne fonctionne avant votre réponse au bandeau cookies : vous pouvez tout accepter, garder uniquement les cookies nécessaires ou choisir dans les Paramètres. Vous pouvez modifier ou retirer votre choix à tout moment avec le bouton Paramètres des cookies sur cette page ; les cookies de tout ce que vous désactivez sont supprimés du domaine de cette boutique. Vous pouvez aussi supprimer les cookies dans les réglages de votre navigateur.',
        ],
      },
      { body: [`La présente politique s’applique à compter du ${textsDate(L)}. Pour toute question, écrivez à ${ctx.b.email || 'l’adresse indiquée sur la page Contact'}.`] },
    ],
  }
}

function contact(ctx: LegalCtx): LegalPage {
  const b = ctx.b
  const lines: string[] = []
  if (b.name) lines.push(b.name)
  const addr = fullAddress(b, L)
  if (addr) lines.push(addr)
  if (b.email) lines.push(`E-mail : ${b.email}`)
  if (b.phone) lines.push(`Téléphone : ${b.phone}`)
  if (b.taxId) lines.push(`N° d’identification : ${b.taxId}`)
  if (b.vatId) lines.push(`N° de TVA : ${b.vatId}`)
  return { title: 'Contact', lang: L, sections: [{ body: lines.length ? lines : ['Les coordonnées n’ont pas encore été renseignées.'] }] }
}

export const fr: LegalPack = {
  terms: (ctx) => (ctx.czech ? termsCz(ctx) : termsGeneric(ctx)),
  privacy,
  cookies,
  contact,
}
