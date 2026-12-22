// Trello Hub – regels (fase 1)
// Zuivere functies: geen netwerk, geen DOM. Zo kunnen ze ook in Node getest worden.
// De regels volgen de technische brief en de Sheet "Trello Hub – statusmapping per board".

export const STATUSES = ["To do", "In progress", "Waiting", "Review", "Done"];

const DAY = 864e5;
export const DONE_WINDOW_DAYS = 14; // Done-kolom toont enkel recente kaarten

// "Badge: Waiting" e.a. uit het tabblad Labels: welke Hub-status hoort erbij
// als het Status-veld leeg is. "kan starten" zegt niets over de kolom.
const BADGE_STATUS = {
  "Badge: To do": "To do",
  "Badge: In progress": "In progress",
  "Badge: Waiting": "Waiting",
  "Badge: On hold": "Waiting",
  "Badge: Review": "Review",
  "Badge: Done": "Done",
};

// Landen samenvoegen over boards heen: BEL, BELGIUM en BE zijn hetzelfde.
export function landKey(name) {
  const n = String(name).trim().toUpperCase();
  if (n === "BEL" || n === "BELGIUM") return "BE";
  return n;
}

function chip(name, color) {
  return { text: name, color: color || "none" };
}

/**
 * Zet een ruwe Trello-kaart om naar een Hub-kaart.
 * @param raw  kaart zoals de Trello API ze geeft (met labels, customFieldItems, idMembers)
 * @param ctx  { mapping, meId, creatorId, now, memberNames }
 * @returns Hub-kaart, of null als de kaart buiten scope valt
 */
export function toHubCard(raw, ctx) {
  const { mapping, meId, now } = ctx;
  const board = mapping.boards[raw.idBoard];
  if (!board) return null; // board niet in scope

  const list = mapping.lists[raw.idList] || null;
  const card = {
    id: raw.id,
    name: raw.name,
    url: raw.shortUrl || raw.url || "",
    boardId: raw.idBoard,
    board: board.short,
    boardName: board.name,
    listName: list ? list.name : "",
    hub: "To do",
    source: "standaard", // veld | label | lijst | standaard
    orig: null, // oorspronkelijke status van het board
    unmapped: false,
    badges: [],
    urgent: false,
    lateBriefed: false,
    filters: { land: [], soort: [], week: [] },
    members: raw.idMembers || [],
    creatorId: ctx.creatorId || null,
    role: "mine",
    hidden: false,
    hiddenReason: "",
    due: raw.due ? Date.parse(raw.due) : null,
    dueComplete: !!raw.dueComplete,
    overdue: false,
    dueSoon: false,
    lastActivity: raw.dateLastActivity ? Date.parse(raw.dateLastActivity) : null,
  };

  // 1. Lijst op "Negeren" (sjablonen, archief, automatisatie)
  if (list && list.hub === "Negeren") {
    card.hidden = true;
    card.hiddenReason = "lijst genegeerd";
  }

  // 2. Labels: verbergen, badges, vlaggen, filters
  let labelStatus = null;
  for (const l of raw.labels || []) {
    const m = mapping.labels[l.id];
    const name = (l.name || (m && m.name) || "").trim();
    if (!m) {
      // nieuw label dat nog niet in de mapping staat: tonen als gewone badge
      if (name) card.badges.push(chip(name, l.color));
      continue;
    }
    const e = m.effect;
    if (e === "Verbergen") {
      card.hidden = true;
      card.hiddenReason = "label " + name;
    } else if (e.startsWith("Badge:")) {
      card.badges.push(chip(name, l.color || m.color));
      if (!labelStatus && BADGE_STATUS[e]) labelStatus = BADGE_STATUS[e];
    } else if (e === "Vlag: dringend") {
      card.urgent = true;
    } else if (e === "Vlag: te laat gebriefd") {
      card.lateBriefed = true;
    } else if (e === "Filter: land") {
      card.filters.land.push(landKey(name));
    } else if (e === "Filter: soort werk") {
      card.filters.soort.push(name.toUpperCase());
    } else if (e === "Filter: week") {
      card.filters.week.push(name);
    }
  }

  // 3. Status: Status-veld > statuslabel > lijst > To do
  const item = (raw.customFieldItems || []).find(
    (c) => c.idCustomField === board.statusFieldId
  );
  const optId = item && item.idValue;
  if (optId) {
    const opt = mapping.statusOptions[optId];
    if (opt) {
      card.hub = opt.hub;
      card.orig = chip(opt.text, opt.color);
      card.source = "veld";
    } else {
      card.unmapped = true;
      card.hub = "To do";
      card.orig = chip("Niet gemapt", "red");
      card.source = "veld";
    }
  } else if (labelStatus) {
    card.hub = labelStatus;
    card.source = "label";
  } else if (list && STATUSES.includes(list.hub)) {
    card.hub = list.hub;
    card.source = "lijst";
    card.orig = chip(list.name, "none");
  }

  // 4. Briefer of designer
  if (meId && card.creatorId === meId && card.members.some((m) => m !== meId)) {
    card.role = "briefed";
  }

  // 5. Deadlines
  if (card.due && !card.dueComplete && card.hub !== "Done") {
    card.overdue = card.due < now;
    card.dueSoon = !card.overdue && card.due - now <= 2 * DAY;
  }

  // 6. Done-kolom enkel recent
  if (card.hub === "Done" && card.lastActivity && now - card.lastActivity > DONE_WINDOW_DAYS * DAY) {
    card.hidden = true;
    card.hiddenReason = "Done, ouder dan " + DONE_WINDOW_DAYS + " dagen";
  }

  return card;
}

/** Filters uit de UI toepassen. */
export function applyFilters(cards, f) {
  return cards.filter((c) => {
    if (f.board && c.boardId !== f.board) return false;
    if (f.land && !c.filters.land.includes(f.land)) return false;
    if (f.soort && !c.filters.soort.includes(f.soort)) return false;
    if (f.week && !c.filters.week.includes(f.week)) return false;
    if (f.urgent && !c.urgent) return false;
    if (f.due === "overdue" && !c.overdue) return false;
    if (f.due === "soon" && !(c.overdue || c.dueSoon)) return false;
    if (f.due === "week" && !(c.due && c.due - f.now <= 7 * DAY && !c.dueComplete)) return false;
    if (f.q && !c.name.toLowerCase().includes(f.q.toLowerCase())) return false;
    return true;
  });
}

/** Sorteren binnen een kolom: overdue eerst, dan due date, dan laatste activiteit. */
export function sortCards(cards) {
  return [...cards].sort((a, b) => {
    if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
    if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
    const da = a.due ?? Infinity, db = b.due ?? Infinity;
    if (da !== db) return da - db;
    return (b.lastActivity || 0) - (a.lastActivity || 0);
  });
}

/** Tellers voor de werkdruk. */
export function counts(cards) {
  const open = cards.filter((c) => c.hub !== "Done");
  return {
    open: open.length,
    overdue: open.filter((c) => c.overdue).length,
    soon: open.filter((c) => c.dueSoon).length,
    waiting: open.filter((c) => c.hub === "Waiting").length,
    review: open.filter((c) => c.hub === "Review").length,
    urgent: open.filter((c) => c.urgent).length,
  };
}
