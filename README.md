# Trello Hub – fase 1

Een persoonlijke Kanban met alle Trello-kaarten waaraan je bent toegewezen, over de 9 designer-boards heen.
De Hub leest enkel: hij wijzigt niets in Trello.

- Kolommen: **To do · In progress · Waiting · Review · Done**
- Tabbladen: **Mijn taken** en **Door mij gebriefd**
- Balk met kaarten die te laat zijn of binnen 48 uur vervallen
- Filters op board, land, soort werk, week, deadline, dringend en zoekterm
- "Groeperen per board": elk board als swimlane

Zonder API-key draait de Hub in **demomodus** met verzonnen kaarten op de echte boards, statussen en labels.

## Bestanden

| Bestand | Wat |
| --- | --- |
| `index.html` | de pagina en de stijl |
| `app.js` | de app: login, ophalen, tekenen, filters |
| `rules.js` | de regels: welke kaart, welke kolom, briefer of designer (geen netwerk, testbaar in Node) |
| `trello.js` | de Trello-API-calls, met een limiet van 80 requests per 10 seconden |
| `mapping.json` | statussen, lijsten en labels per board, uit de Sheet "Trello Hub – statusmapping per board" |
| `config.js` | API-key en instellingen |
| `demo.js` | voorbeeldkaarten voor de demomodus |
| `auth.html` | Trello stuurt je na het inloggen hierheen |
| `powerup/` | de connector van de eigen Power-Up (knop "Mijn Hub") |
| `test.mjs` | tests van de regels: `node test.mjs` |

Er is geen build-stap: het zijn gewone bestanden die je zo op een webserver zet.

## Opzetten

1. **Hosten.** Zet de map op een HTTPS-adres, bv. GitHub Pages, Netlify of een interne server.
   Statische hosting volstaat. Voorbeeld hieronder: `https://hub.voorbeeld.be/`.
2. **Power-Up registreren** (Workspace-admin nodig): ga naar <https://trello.com/power-ups/admin>, kies de Workspace en maak een nieuwe Power-Up.
   - *Iframe connector URL*: `https://hub.voorbeeld.be/powerup/index.html`
   - Zet bij *Capabilities* enkel **Board buttons** aan.
3. **API-key aanmaken**: open de Power-Up, tab *API Key*, en maak een key.
   - Voeg bij *Allowed origins* het adres van de Hub toe: `https://hub.voorbeeld.be`.
     Zonder dit weigert Trello de terugkeer naar `auth.html`.
4. **Key invullen**: zet de key in `config.js` bij `TRELLO_API_KEY` en publiceer opnieuw.
   De key is niet geheim: elke gebruiker logt in met zijn eigen Trello-account en krijgt zijn eigen token.
5. **Power-Up aanzetten** op de 9 boards: *Power-Ups* → *Custom* → Trello Hub. Op het board verschijnt de knop **Mijn Hub**.

Binnen Trello (via de knop) logt elke gebruiker één keer apart in. De Hub draait daar in een iframe, en de browser houdt die opslag gescheiden van de gewone tab.

## Regels

De regels staan in `rules.js` en volgen de technische brief.

**Welke kaarten:** open kaarten waar je member van bent, op een van de 9 boards, niet in een lijst op "Negeren", zonder label "Cancelled".
Done-kaarten tonen enkel als er de laatste 14 dagen iets aan gebeurde.

**Kolom:** het Status-veld (op optie-ID) → anders een statuslabel → anders de lijst (als die een status heeft) → anders To do.
Een optie die niet in `mapping.json` staat, komt in To do met "Status niet gemapt".

**Briefer of designer:** de Hub zoekt wie de kaart aanmaakte (`createCard`, `copyCard`, `convertToCardFromCheckItem`).
Maakte jij de kaart en staan er anderen op, dan staat ze bij "Door mij gebriefd". De maker wordt in de browser bewaard, want die verandert nooit.

## Mapping aanpassen

Komt er in Trello een nieuwe statusoptie, lijst of label bij, voeg die dan toe in `mapping.json` (op ID). Of pas de Sheet aan en laat `mapping.json` opnieuw genereren.

## Nog te testen met echte data

- Geeft `GET /1/members/me/cards` het Status-veld mee met `customFieldItems=true`? Zo niet, dan haalt `trello.js` het per board op (dat zit er al in).
- Kaarten die een Butler-automatisatie aanmaakt of die van een ander board verplaatst zijn: klopt de gevonden briefer?

## Niet in fase 1

Terugschrijven naar Trello, een zijpaneel met kaartdetails, recent activity, en live updates via webhooks.
