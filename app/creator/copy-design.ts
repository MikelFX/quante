// Content Creator — the words of the design editor and the design library, in Czech and English (same
// keys, tested). Prices are never typed here: they come from lib/creator (graphicQuote, listings).
import type { QuanteLang } from '@/lib/quante-lang'

const cs = {
  tabs: { text: 'Písmo a text', logo: 'Logo', graphics: 'Grafika', style: 'Styl' },
  name: 'Název designu', namePh: 'Např. „Naše kavárna“', newName: 'Můj design', defaultStyle: 'Čisté záběry v přirozeném světle, klidné pozadí a barvy designu.',
  save: 'Uložit design', saving: 'Ukládám…', back: 'Zpět na designy', unsaved: 'Máte neuložené změny. Opravdu odejít?', saved: 'Design je uložený.',
  preview: 'Živý náhled', previewAlt: 'Náhled designu na ukázkovém příspěvku', previewNote: 'Přesně takhle se písmo, logo a grafika vloží do hotového videa i fotky.',
  play: 'Přehrát', pause: 'Zastavit', format: 'Formát', reel: 'Video 9:16', post: 'Fotka 4:5', backdrop: 'Pozadí náhledu', ownBackdrop: 'Vlastní fotka nebo video', trial: 'Zkušební nadpis',
  sample: { headline: 'Nová kolekce je tady', second: 'Každý kus je jiný', sub: 'Teď i v e-shopu', badge: 'Novinka', cta: 'Prohlédnout kolekci', tile: 'Nadpis' },
  on: 'Zapnuto', off: 'Vypnuto', color: 'Barva', textColor: 'Barva písma', backColor: 'Barva podkladu', size: 'Velikost', place: 'Umístění', none: 'Bez',
  // text
  headingFont: 'Písmo nadpisů', bodyFont: 'Písmo menších textů', ownFonts: 'Vaše písma', library: 'Knihovna písem', uploadFont: 'Nahrát vlastní písmo', fontHint: 'TTF nebo OTF do 5 MB',
  missing: 'V tomhle písmu chybí znaky:', missingNote: 'Místo nich se použije jiné písmo. Pro češtinu raději vyberte písmo s diakritikou.',
  look: 'Styl nadpisu', looks: { plain: 'Čistý', shadow: 'Stín', outline: 'Obrys', box: 'Blok', lines: 'Řádky', torn: 'Trhaný papír', ribbon: 'Stuha', brush: 'Štětec', own: 'Vlastní podklad' },
  sizes: { S: 'Malý', M: 'Střední', L: 'Velký' }, places: { top: 'Nahoře', middle: 'Uprostřed', bottom: 'Dole' }, align: 'Zarovnání', aligns: { left: 'Vlevo', center: 'Na střed' }, upper: 'Velká písmena',
  motion: 'Jak se text objeví', motions: { none: 'Hned', fade: 'Prolnutí', rise: 'Vyjede', pop: 'Vyskočí', words: 'Po slovech' }, motionNote: 'Pohyb je vidět ve videu. Na fotce text stojí.',
  // logo
  still: 'Statické logo', stillHint: 'PNG, JPG, WebP nebo SVG do 10 MB', moving: 'Pohyblivé logo', movingHint: 'GIF, WebM, MP4, MOV nebo animované PNG do 30 MB, prvních 6 sekund ve smyčce',
  upload: 'Nahrát', cutOut: 'Odstranit jednobarevné pozadí', rights: 'Soubory jsou moje nebo mám svolení je používat.', rightsFirst: 'Nejdřív potvrďte, že soubory smíte používat.',
  inVideo: 'Ve videu ukázat', showStill: 'Statické', showMotion: 'Pohyblivé', photoNote: 'Na fotce je vždy statické logo.',
  corners: { tl: 'Vlevo nahoře', tc: 'Nahoře uprostřed', tr: 'Vpravo nahoře', bl: 'Vlevo dole', bc: 'Dole uprostřed', br: 'Vpravo dole' },
  when: 'Kdy ho ukázat', whens: { always: 'Celou dobu', start: 'Na začátku', end: 'Na konci' }, plate: 'Podklad pod logem', plates: { none: 'Bez', light: 'Světlý', dark: 'Tmavý' },
  noLogo: 'Zatím bez loga. Nahrajte ho a hned ho uvidíte v náhledu.',
  // graphics
  gTitle: 'Co chcete nakreslit nebo nahrát?', gAll: 'Celé UI', gAllNote: 'Postavička, rámeček, podklad nadpisu, štítek, tlačítko a závěr najednou, v jednom stylu.',
  slots: { character: 'Postavička', frame: 'Rámeček', headline: 'Podklad nadpisu', badge: 'Štítek', button: 'Tlačítko', end: 'Závěr videa' },
  slotNote: {
    character: 'Váš maskot stojí v rohu jako samolepka, nebo ho AI vloží přímo do záběru.', frame: 'Ozdoba kolem celého obrazu.', headline: 'Tvar pod nadpisem, na kterém stojí text.',
    badge: 'Malý štítek v rohu, třeba Novinka.', button: 'Tvar pod výzvou k akci.', end: 'Poslední dvě sekundy videa s logem a výzvou.',
  },
  builtIn: 'Hotové varianty', mine: 'Moje grafika', uploadOwn: 'Nahrát vlastní', ownHint: 'PNG, JPG nebo WebP do 10 MB. Průhledné pozadí zůstane průhledné.',
  frames: { none: 'Bez', line: 'Linka', double: 'Dvojitá linka', corners: 'Rohy', polaroid: 'Polaroid', film: 'Film', stamp: 'Známka', own: 'Vlastní' },
  badges: { none: 'Bez', circle: 'Kruh', seal: 'Pečeť', tag: 'Visačka', own: 'Vlastní' }, buttons: { none: 'Jen text', pill: 'Oblé', box: 'Hranaté', line: 'Obrys', own: 'Vlastní' }, ends: { none: 'Bez závěru', color: 'Barva', own: 'Vlastní' },
  mode: 'Jak postavičku použít', modes: { sticker: 'Samolepka přes obraz', scene: 'Přímo v záběru' }, sceneNote: 'Postavičku vloží do scény AI až při tvorbě, v náhledu proto není vidět.', side: 'Strana', sides: { left: 'Vlevo', right: 'Vpravo' },
  draw: 'Nakreslit s AI', idea: 'Jak má vypadat?', ideaPh: { character: 'Např. „veselé kávové zrnko s čelenkou“', frame: 'Např. „ručně kreslené lístky a kávová zrna“', headline: 'Např. „papírová cedulka přilepená páskou“', badge: 'Např. „vosková pečeť se zrnkem“', button: 'Např. „dřevěná cedulka“', end: 'Např. „krémový papír s kresbou po okrajích“', all: 'Např. „veselá kavárna, ruční kresba tuší, teplé barvy“' },
  drawGo: 'Nakreslit', drawing: 'Kreslím…', drawingNote: 'Trvá to obvykle do dvou minut. Stránku nechte otevřenou, grafika se sama vloží do náhledu.', keepStyle: 'Držet styl grafiky, kterou už v designu mám', drawFailed: 'Tuhle grafiku se nepovedlo nakreslit. Kredity za ni jsme vrátili.',
  drawRules: 'Bez cizích značek, známých postav a skutečných lidí. Texty se do grafiky nekreslí, vkládá je design.', aiMade: 'Kresleno AI',
  // style
  words: 'Styl slovy', wordsHint: 'Podle těchhle slov AI natáčí: světlo, prostředí, pohyb kamery, nálada.', colors: 'Barvy značky', refs: 'Referenční obrázky a klipy', refsHint: 'Až 6 vlastních souborů, podle kterých má AI poznat váš styl.', addRef: 'Přidat', advanced: 'Popisek, zákazy a další',
  // assets
  del: 'Smazat', delAsset: 'Smazat tenhle soubor? Designy, které ho používají, ho ztratí.', reading: 'Čtu soubor…', uploading: 'Nahrávám…', use: 'Použít', used: 'Použito',
  // offering
  offer: 'Nabídnout v knihovně', offered: 'V knihovně', oTitle: 'Nabídnout v knihovně', oLead: 'Ostatní uvidí název, popis, barvy, písma z knihovny a grafiku. Vaše logo, nahrané písmo a referenční soubory zůstanou jen vám.',
  oAuthor: 'Jméno autora', oAuthorPh: 'Jak se pod design podepíšete', oPrice: 'Cena', oTypes: { free: 'Zdarma', one_time: 'Jednorázově', per_use: 'Za každé použití' },
  oTypeNote: { free: 'Design si může vzít kdokoliv.', one_time: 'Kupující zaplatí jednou a používá ho, jak chce.', per_use: 'Kupující zaplatí s každým videem nebo fotkou.' },
  oCredits: 'Cena v kreditech', oYou: 'Vy dostanete', oFee: 'AssetraDigital si nechá', oPayout: 'Kredity vám přijdou {days} dní po každém prodeji a hned je můžete použít.',
  oTerms: 'Design je můj, nekopíruje cizí značku, postavu ani autora a souhlasím s pravidly knihovny.', oRules: 'Pravidla: kupující smí design používat na vlastní tvorbu, nesmí ho prodávat dál ani vydávat za svůj. Design, který porušuje cizí práva, z knihovny odstraníme.',
  oSend: 'Poslat ke schválení', oUpdate: 'Poslat změny ke schválení', oWithdraw: 'Stáhnout z knihovny', oWithdrawSure: 'Stáhnout design z knihovny? Kdo ho už má, může ho dál používat.',
  oStatus: { pending: 'Čeká na schválení', approved: 'Veřejný v knihovně', rejected: 'Vráceno k úpravě', removed: 'Odstraněno z knihovny', withdrawn: 'Staženo z knihovny' }, oWaiting: 'Změny čekají na schválení, v knihovně je zatím původní podoba.',
  oStats: 'Čísla', oGets: 'Získalo', oUses: 'Použití', oEarned: 'Připsané kredity', oOnWay: 'Na cestě', oNote: 'Důvod',
  // library
  lTitle: 'Knihovna designů', lLead: 'Hotové styly od ostatních tvůrců i od nás. Vyberte si design, uvidíte ho naživo, a pak ho použijte na vlastní video nebo fotku.',
  search: 'Hledat design', all: 'Vše', onlyFree: 'Jen zdarma', sort: 'Řadit', sorts: { uses: 'Nejpoužívanější', rating: 'Nejlépe hodnocené', price: 'Nejlevnější', new: 'Nejnovější' }, more: 'Načíst další',
  lEmpty: 'Od tvůrců tu zatím nic není. Buďte první, kdo sem dá svůj design.', lNothing: 'Tomuhle výběru nic neodpovídá.', lOffer: 'Přidat svůj design', fromAssetra: 'Od AssetraDigital', byPeople: 'Od tvůrců', by: 'Autor',
  free: 'Zdarma', perUse: 'za použití', once: 'jednorázově', getFree: 'Získat zdarma', buy: 'Koupit za {c}', add: 'Přidat k mým designům', addNote: 'Přidání je zdarma. Ke každému videu nebo fotce se připočte {c} pro autora.', have: 'Máte ho', yours: 'Váš design', useNow: 'Použít při tvorbě', makeOwn: 'Upravit jako svůj',
  details: 'Podrobnosti', hiddenStyle: 'Slovní popis stylu uvidíte po získání designu.', close: 'Zavřít', signInGet: 'Přihlásit se a získat', rate: 'Ohodnotit', rateNote: 'Hodnotit může jen ten, kdo s designem něco vytvořil.', ratings: 'hodnocení', usesN: 'použití', stars: '{n} z 5',
  report: 'Nahlásit', reportWhy: 'Co je špatně?', reasons: { copyright: 'Porušuje cizí práva nebo značku', person: 'Ukazuje skutečnou osobu bez souhlasu', offensive: 'Nevhodný obsah', other: 'Něco jiného' }, reportNote: 'Popište to (nepovinné)', reportSend: 'Odeslat nahlášení', reported: 'Děkujeme, podíváme se na to.',
  licence: 'Design smíte používat na vlastní tvorbu. Nesmíte ho prodávat dál ani vydávat za svůj.',
  moreActions: 'Další možnosti',
  presets: {
    'preset-clean-product': ['Čistý produkt', 'Produkt sám na měkkém studiovém pozadí, klidné pohyby kamery.'], 'preset-warm-editorial': ['Teplý magazín', 'Teplé denní světlo, jemné zrno a titulky jako v časopise.'],
    'preset-bold-promo': ['Výrazná akce', 'Rychlé střihy, silné barevné plochy a jeden velký nadpis.'], 'preset-fresh-lifestyle': ['Svěží ze života', 'Skutečné chvíle venku i doma, přirozené barvy a přátelský tón.'],
    'preset-tech-minimal': ['Technický minimalismus', 'Tmavá scéna, přesné pohyby, svítící hrany a čisté písmo.'],
  } as Record<string, [string, string]>,
  errors: {
    type: 'Tenhle typ souboru sem nejde.', size: 'Soubor je moc velký.', full: 'Máte uložených příliš mnoho souborů. Některé smažte.', quota: 'Dnes už jste nahráli hodně souborů. Zkuste to zítra.', not_ready: 'Tahle část se právě zapíná. Zkuste to prosím později.',
    rate_limited: 'Moc rychle za sebou. Zkuste to za chvíli.', read: 'Soubor nejde přečíst.', missing: 'Soubor nedorazil. Zkuste ho nahrát znovu.', font: 'Písmo nejde přečíst. Použijte soubor TTF nebo OTF.', still: 'Tenhle soubor se nehýbe. Nahrajte ho jako statické logo.', empty: 'V souboru nic není vidět.', rights: 'Potvrďte, že soubory smíte používat.', shop_closed: 'E-shop nás na svou stránku nepustil. Barvy, písmo a logo doplňte ručně.', shop_missing: 'Na téhle adrese jsme e-shop nenašli. Zkontrolujte ji.',
    shop_gone: 'Tenhle e-shop už ve Studiu není.', shop_full: 'E-shop už má mezi fotkami plno. Některé smažte v přehledu e-shopů.', shop_home: 'Do úvodní stránky tohohle e-shopu to neumíme vložit sami. Vyberte „Jen mezi fotky e-shopu“ a na místo to dejte ve Studiu.', shop_theme: 'Vzhled tohohle e-shopu takhle změnit nejde. Napište to do chatu ve Studiu.', shop_font: 'Písmo se do e-shopu nepodařilo přenést. Zkuste to znovu.', shop_changed: 'E-shop se mezitím změnil. Zkuste to znovu.', shop_ai: 'AI to nedokončila tak, aby e-shop fungoval. Nic se nezměnilo a kredity jsme vrátili.',
    insufficient_credits: 'Nemáte dost kreditů.', billing_hold: 'Váš účet je pozastavený.', purchase_needed: 'Placené designy jdou koupit, až když máte za sebou nákup kreditů.', idea: 'Napište, co chcete.', pick: 'Nejdřív vyberte prvek na plátně.', crowded: 'V návrhu už je nejvíc prvků, kolik se vejde. Něco odeberte.', refused: 'Tohle tady udělat nejde. Kredity jsme vrátili, zkuste to napsat jinak.', author: 'Napište jméno autora.', copy: 'Kopii cizího designu nabídnout nejde.', removed: 'Tenhle design byl z knihovny odstraněn a nemůže se vrátit.',
    terms: 'Potvrďte, že je design váš.', not_used: 'Nejdřív s designem něco vytvořte.', own: 'Tenhle design je váš.', not_found: 'Design už tu není.', sign_in: 'Nejdřív se přihlaste.', fields: 'Vyplňte název a popište styl aspoň deseti znaky.', other: 'Něco se nepovedlo. Zkuste to znovu.',
  },
}

const en: typeof cs = {
  tabs: { text: 'Font and text', logo: 'Logo', graphics: 'Graphics', style: 'Style' },
  name: 'Design name', namePh: 'E.g. “Our café”', newName: 'My design', defaultStyle: 'Clean shots in natural light, a calm background and the colours of the design.',
  save: 'Save design', saving: 'Saving…', back: 'Back to designs', unsaved: 'You have unsaved changes. Leave anyway?', saved: 'The design is saved.',
  preview: 'Live preview', previewAlt: 'The design on a sample post', previewNote: 'This is exactly how the font, logo and graphics go into the finished video or photo.',
  play: 'Play', pause: 'Pause', format: 'Format', reel: 'Video 9:16', post: 'Photo 4:5', backdrop: 'Preview background', ownBackdrop: 'Your photo or video', trial: 'Trial headline',
  sample: { headline: 'The new collection is here', second: 'No two are the same', sub: 'Now in the shop', badge: 'New', cta: 'See the collection', tile: 'Title' },
  on: 'On', off: 'Off', color: 'Colour', textColor: 'Text colour', backColor: 'Backing colour', size: 'Size', place: 'Position', none: 'None',
  headingFont: 'Headline font', bodyFont: 'Font of smaller texts', ownFonts: 'Your fonts', library: 'Font library', uploadFont: 'Upload your own font', fontHint: 'TTF or OTF up to 5 MB',
  missing: 'This font has no characters for:', missingNote: 'Another font is used for those. For languages with accents pick a font that has them.',
  look: 'Headline style', looks: { plain: 'Plain', shadow: 'Shadow', outline: 'Outline', box: 'Block', lines: 'Lines', torn: 'Torn paper', ribbon: 'Ribbon', brush: 'Brush', own: 'Your own backing' },
  sizes: { S: 'Small', M: 'Medium', L: 'Large' }, places: { top: 'Top', middle: 'Middle', bottom: 'Bottom' }, align: 'Alignment', aligns: { left: 'Left', center: 'Centre' }, upper: 'Capital letters',
  motion: 'How the text appears', motions: { none: 'At once', fade: 'Fade', rise: 'Rise', pop: 'Pop', words: 'Word by word' }, motionNote: 'Movement shows in videos. On a photo the text stands still.',
  still: 'Still logo', stillHint: 'PNG, JPG, WebP or SVG up to 10 MB', moving: 'Moving logo', movingHint: 'GIF, WebM, MP4, MOV or animated PNG up to 30 MB, the first 6 seconds in a loop',
  upload: 'Upload', cutOut: 'Remove a plain background', rights: 'These files are mine or I may use them.', rightsFirst: 'First confirm that you may use the files.',
  inVideo: 'Show in videos', showStill: 'Still', showMotion: 'Moving', photoNote: 'Photos always carry the still logo.',
  corners: { tl: 'Top left', tc: 'Top centre', tr: 'Top right', bl: 'Bottom left', bc: 'Bottom centre', br: 'Bottom right' },
  when: 'When to show it', whens: { always: 'All the time', start: 'At the start', end: 'At the end' }, plate: 'Plate under the logo', plates: { none: 'None', light: 'Light', dark: 'Dark' },
  noLogo: 'No logo yet. Upload it and see it in the preview right away.',
  gTitle: 'What do you want to draw or upload?', gAll: 'The whole UI', gAllNote: 'Character, frame, headline backing, badge, button and closing screen at once, in one style.',
  slots: { character: 'Character', frame: 'Frame', headline: 'Headline backing', badge: 'Badge', button: 'Button', end: 'End of the video' },
  slotNote: {
    character: 'Your mascot stands in a corner as a sticker, or AI puts it right into the shot.', frame: 'A decoration around the whole picture.', headline: 'The shape the headline stands on.',
    badge: 'A small badge in the corner, such as New.', button: 'The shape under the call to action.', end: 'The last two seconds of a video with your logo and call to action.',
  },
  builtIn: 'Ready-made', mine: 'My graphics', uploadOwn: 'Upload your own', ownHint: 'PNG, JPG or WebP up to 10 MB. A transparent background stays transparent.',
  frames: { none: 'None', line: 'Line', double: 'Double line', corners: 'Corners', polaroid: 'Polaroid', film: 'Film', stamp: 'Stamp', own: 'Your own' },
  badges: { none: 'None', circle: 'Circle', seal: 'Seal', tag: 'Tag', own: 'Your own' }, buttons: { none: 'Text only', pill: 'Round', box: 'Square', line: 'Outline', own: 'Your own' }, ends: { none: 'No ending', color: 'Colour', own: 'Your own' },
  mode: 'How to use the character', modes: { sticker: 'A sticker over the picture', scene: 'Right in the shot' }, sceneNote: 'AI puts the character into the scene when you create, so the preview does not show it.', side: 'Side', sides: { left: 'Left', right: 'Right' },
  draw: 'Draw with AI', idea: 'What should it look like?', ideaPh: { character: 'E.g. “a cheerful coffee leaf with a headband”', frame: 'E.g. “hand-drawn leaves and coffee beans”', headline: 'E.g. “a paper label held by tape”', badge: 'E.g. “a wax seal with a bean”', button: 'E.g. “a small wooden sign”', end: 'E.g. “cream paper with drawings along the edges”', all: 'E.g. “a cheerful café, ink drawing, warm colours”' },
  drawGo: 'Draw', drawing: 'Drawing…', drawingNote: 'It usually takes under two minutes. Keep this page open; the graphic goes into the preview by itself.', keepStyle: 'Keep the style of the graphics already in this design', drawFailed: 'This graphic could not be drawn. Its credits were returned.',
  drawRules: 'No other brands, known characters or real people. Words are not drawn into the graphics; the design adds them.', aiMade: 'Drawn by AI',
  words: 'Style in words', wordsHint: 'AI films by these words: light, setting, camera movement, mood.', colors: 'Brand colours', refs: 'Reference pictures and clips', refsHint: 'Up to 6 files of your own that show AI your style.', addRef: 'Add', advanced: 'Caption, bans and more',
  del: 'Delete', delAsset: 'Delete this file? Designs that use it will lose it.', reading: 'Reading the file…', uploading: 'Uploading…', use: 'Use', used: 'Used',
  offer: 'Offer in the library', offered: 'In the library', oTitle: 'Offer in the library', oLead: 'Others will see the name, description, colours, library fonts and graphics. Your logo, uploaded font and reference files stay with you.',
  oAuthor: 'Author name', oAuthorPh: 'How you sign the design', oPrice: 'Price', oTypes: { free: 'Free', one_time: 'One-time', per_use: 'Per use' },
  oTypeNote: { free: 'Anybody can take the design.', one_time: 'The buyer pays once and uses it as often as they like.', per_use: 'The buyer pays with every video or photo.' },
  oCredits: 'Price in credits', oYou: 'You get', oFee: 'AssetraDigital keeps', oPayout: 'Credits arrive {days} days after each sale and you can use them right away.',
  oTerms: 'The design is mine, it does not copy another brand, character or author, and I agree with the library’s rules.', oRules: 'Rules: the buyer may use the design for their own work, may not resell it or pass it off as theirs. We remove designs that break somebody’s rights.',
  oSend: 'Send for approval', oUpdate: 'Send the changes for approval', oWithdraw: 'Take out of the library', oWithdrawSure: 'Take the design out of the library? People who have it can keep using it.',
  oStatus: { pending: 'Waiting for approval', approved: 'Public in the library', rejected: 'Returned for changes', removed: 'Removed from the library', withdrawn: 'Taken out of the library' }, oWaiting: 'Your changes wait for approval; the library shows the earlier look until then.',
  oStats: 'Numbers', oGets: 'Taken by', oUses: 'Uses', oEarned: 'Credits received', oOnWay: 'On the way', oNote: 'Reason',
  lTitle: 'Design library', lLead: 'Ready looks from other creators and from us. Pick a design, see it live, and use it on your own video or photo.',
  search: 'Search designs', all: 'All', onlyFree: 'Free only', sort: 'Sort', sorts: { uses: 'Most used', rating: 'Best rated', price: 'Cheapest', new: 'Newest' }, more: 'Load more',
  lEmpty: 'Nothing from creators yet. Be the first to put a design here.', lNothing: 'Nothing matches this choice.', lOffer: 'Add your design', fromAssetra: 'By AssetraDigital', byPeople: 'By creators', by: 'By',
  free: 'Free', perUse: 'per use', once: 'one-time', getFree: 'Get it free', buy: 'Buy for {c}', add: 'Add to my designs', addNote: 'Adding is free. The author gets {c} on top of every video or photo.', have: 'You have it', yours: 'Your design', useNow: 'Use when creating', makeOwn: 'Edit as my own',
  details: 'Details', hiddenStyle: 'You will see the style in words once you have the design.', close: 'Close', signInGet: 'Sign in to get it', rate: 'Rate', rateNote: 'Only people who made something with the design can rate it.', ratings: 'ratings', usesN: 'uses', stars: '{n} of 5',
  report: 'Report', reportWhy: 'What is wrong?', reasons: { copyright: 'It breaks somebody’s rights or brand', person: 'It shows a real person without consent', offensive: 'Unsuitable content', other: 'Something else' }, reportNote: 'Describe it (optional)', reportSend: 'Send the report', reported: 'Thank you, we will look into it.',
  licence: 'You may use the design for your own work. You may not resell it or pass it off as yours.',
  moreActions: 'More options',
  presets: {
    'preset-clean-product': ['Clean product', 'Product alone on a soft studio background, slow camera moves.'], 'preset-warm-editorial': ['Warm editorial', 'Magazine look: warm daylight, film grain, serif titles.'],
    'preset-bold-promo': ['Bold promo', 'Fast cuts, strong colour blocks, one big headline.'], 'preset-fresh-lifestyle': ['Fresh lifestyle', 'Real-life moments outdoors, natural colours, friendly voice.'],
    'preset-tech-minimal': ['Tech minimal', 'Dark, precise, glowing edges, clean typography.'],
  },
  errors: {
    type: 'This file type cannot be used here.', size: 'The file is too big.', full: 'You keep too many files. Delete some first.', quota: 'You uploaded a lot today. Try again tomorrow.', not_ready: 'This part is being switched on. Please try again later.',
    rate_limited: 'Too fast. Try again in a moment.', read: 'The file cannot be read.', missing: 'The file did not arrive. Upload it again.', font: 'The font cannot be read. Use a TTF or OTF file.', still: 'This file does not move. Upload it as a still logo.', empty: 'There is nothing to see in the file.', rights: 'Confirm that you may use the files.', shop_closed: 'The shop did not let us read its page. Fill in the colours, fonts and logo by hand.', shop_missing: 'We found no shop at this address. Check it.',
    shop_gone: 'This shop is no longer in Studio.', shop_full: 'The shop has no room for more photos. Delete some in your list of shops.', shop_home: 'We cannot place it on the home page of this shop ourselves. Pick “Only among the shop’s photos” and place it in Studio.', shop_theme: 'The look of this shop cannot be changed this way. Ask for it in the chat in Studio.', shop_font: 'The font did not make it into the shop. Please try again.', shop_changed: 'The shop changed in the meantime. Please try again.', shop_ai: 'AI did not finish it in a way that keeps the shop working. Nothing changed and your credits are back.',
    insufficient_credits: 'Not enough credits.', billing_hold: 'Your account is on hold.', purchase_needed: 'Paid designs can be bought once you have bought credits.', idea: 'Write what you want.', pick: 'First pick an element on the canvas.', crowded: 'The design already holds as many elements as fit. Take something away.', refused: 'This cannot be made here. Your credits are back; try to put it differently.', author: 'Write the author name.', copy: 'A copy of somebody else’s design cannot be offered.', removed: 'This design was removed from the library and cannot come back.',
    terms: 'Confirm that the design is yours.', not_used: 'Make something with the design first.', own: 'This design is yours.', not_found: 'The design is no longer here.', sign_in: 'Sign in first.', fields: 'Fill in a name and describe the style in at least ten characters.', other: 'Something went wrong. Please try again.',
  },
}

export const DESIGN_COPY = { cs, en }
export type DesignCopy = typeof cs
export const designCopy = (l: QuanteLang): DesignCopy => DESIGN_COPY[l]
/** The words for an error code of the design and library routes. */
export const errorText = (d: DesignCopy, code?: string) => d.errors[code as keyof DesignCopy['errors']] ?? d.errors.other
/** Name and description of one of our presets in the page's language. */
export const presetWords = (d: DesignCopy, x: { id: string; name: string; description: string }) => d.presets[x.id] ?? [x.name, x.description]
/** Fills the `{n}` places of a sentence. */
export const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (m, k) => String(v[k] ?? m))
