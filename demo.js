// Trello Hub – demomodus
// Voorbeeldkaarten met de echte boards, statussen en labels uit mapping.json,
// zodat je de Hub kunt bekijken zonder Trello-login. De kaarten zelf zijn verzonnen.

const DAY = 864e5;

export function demoData(mapping, now = Date.now()) {
  const boardId = (short) =>
    Object.keys(mapping.boards).find((id) => mapping.boards[id].short === short);
  const opt = (short, text) => {
    const b = boardId(short);
    const id = Object.keys(mapping.statusOptions).find(
      (k) => mapping.statusOptions[k].board === b && mapping.statusOptions[k].text === text
    );
    if (!id) throw new Error(`Demo: status ${text} niet gevonden op ${short}`);
    return id;
  };
  const lab = (short, name) => {
    const b = boardId(short);
    const id = Object.keys(mapping.labels).find(
      (k) => mapping.labels[k].board === b && mapping.labels[k].name === name
    );
    if (!id) throw new Error(`Demo: label ${name} niet gevonden op ${short}`);
    return { id, name, color: mapping.labels[id].color };
  };
  const list = (short, name) => {
    const b = boardId(short);
    const id = Object.keys(mapping.lists).find(
      (k) => mapping.lists[k].board === b && mapping.lists[k].name === name && mapping.lists[k].hub !== "Negeren"
    );
    if (!id) throw new Error(`Demo: lijst ${name} niet gevonden op ${short}`);
    return id;
  };

  const me = { id: "demo-me", fullName: "Jan (demo)", initials: "J" };
  const members = {
    "demo-me": { name: "Jan (demo)", initials: "J" },
    "demo-chloe": { name: "Chloé", initials: "C" },
    "demo-fazilet": { name: "Fazilet", initials: "F" },
    "demo-mamuna": { name: "Mamuna", initials: "M" },
    "demo-elisa": { name: "Elisa", initials: "E" },
    "demo-tine": { name: "Tine", initials: "T" },
  };

  let n = 0;
  const cards = [];
  const creators = {};
  const add = (short, listName, name, o = {}) => {
    const id = "demo-card-" + ++n;
    const b = boardId(short);
    const st = o.status ? [{ idCustomField: mapping.boards[b].statusFieldId, idValue: opt(short, o.status) }] : [];
    cards.push({
      id,
      name,
      idBoard: b,
      idList: list(short, listName),
      due: o.due != null ? new Date(now + o.due * DAY).toISOString() : null,
      dueComplete: !!o.dueComplete,
      idMembers: o.members || ["demo-me"],
      shortUrl: "https://trello.com",
      dateLastActivity: new Date(now - (o.ago ?? 1) * DAY).toISOString(),
      labels: (o.labels || []).map((l) => lab(short, l)),
      customFieldItems: st,
    });
    creators[id] = o.creator || "demo-tine";
  };

  add("NL Online", "CAMPAGNE - BANNERS X-3", "Homepage banner kerstpromo", { status: "To do", labels: ["NL", "IMPORTANT"], due: -1 });
  add("NL Online", "NEWSLETTERS", "Newsletter week 52", { status: "In review", labels: ["NL"], due: 1 });
  add("NL Online", "CONTENT PAGES + SHOP + TIKTOK + NIEUW | X-3", "TikTok visuals nieuwjaar", { status: "Implementing Feedback", labels: ["NL"], due: 4 });
  add("NL Online", "CAMPAGNES - PROMOS X-3", "Promopagina solden", { status: "Waiting on input", labels: ["NL", "MMK(s) MISSING"], due: 3 });
  add("BE Online", "BIG PROMOTIONS deadline x-4", "Product visual update haarverzorging", { status: "In progress", labels: ["BE", "PRIO"], due: 2 });
  add("BE Online", "CONTENT PAGES deadline x-3", "Landing page Valentijn", { status: "To do", labels: ["Landing Page", "BEL", "MMK AVAILABLE / BRIEFING DELIVERED"], due: 6 });
  add("BE Online", "CRM deadline x-2", "CRM-mail loyalty januari", { status: "Waiting for feedback", labels: ["BE"], due: 1 });
  add("BE Online", "DIGITAL WINDOWS deadline x-2", "Digital window maart", { labels: ["WAITING ON INPUT", "BE"], due: 9 });
  add("BE Online", "GOB PROMOTIONS deadline x-4", "Bannerset GOB december", { status: "Done", labels: ["BE"], ago: 2 });
  add("BE Online", "INSIDER GAME BIG deadline x-6", "Insider game visuals", { status: "In progress", creator: "demo-me", members: ["demo-me", "demo-chloe"], due: 5 });
  add("LUX Online", "RECAP deadline x-1", "Recap visuals week 51", { status: "To do", labels: ["LUX"], due: -2 });
  add("LUX Online", "SHOPS deadline x-4", "Shopbanner Luxembourg-ville", { status: "Waiting on content/input", labels: ["LUX", "WAITING ON MMK"], due: 7 });
  add("NL POS", "WT1 😊", "POS-display", { status: "Awaiting input", labels: ["MP wk 5-8"], due: 8 });
  add("NL POS", "WT2 🤗", "Wobbler met subthema", { status: "In review", labels: ["incl. subthema", "W1-4"], due: 2 });
  add("NL Print", "WT 1 😊", "Folder week 3", { status: "In progress", labels: ["Folder", "NL"], due: 3 });
  add("NL Print", "To Do 🌸", "Etalagesticker nieuwe winkel", { status: "To do", labels: ["Etalagesticker", "Nieuwe winkel"], due: 10 });
  add("NL Print", "To Do 🌸", "Affiche refit Utrecht", { status: "To do", labels: ["Refit", "NL"], creator: "demo-me", members: ["demo-me", "demo-fazilet"], due: 12 });
  add("BELUX Print", "MARKETINGBOOK", "Marketingbook Q1", { status: "Briefing complete", labels: ["BEL", "PRINT"], due: 14 });
  add("BELUX Print", "DIRECT MAILINGS / CRM", "Direct mailing februari", { status: "Feedback ready", labels: ["DM", "DUE"], due: 1 });
  add("Resizes", "RESIZES REALLY URGENT!", "Resizes kerstcampagne", { status: "Waiting for info", labels: ["NEW", "NL"], due: 0.3 });
  add("Resizes", "RESIZES UPLOAD LATER", "Resizes oude campagne", { status: "To do", labels: ["CANCELLED"] });
  add("Brandpages", "BRANDPAGES X-3", "Brandpage haircare merk", { status: "In review", labels: ["BENELUX"], due: 3 });
  add("Cleanup", "Done door designers", "Cleanup categoriepagina's", { labels: ["NL"], due: 5 });
  add("Cleanup", "To do designers", "Cleanup merkpagina's", { status: "To do", labels: ["BE"], creator: "demo-me" });

  return { me, cards, members, creators };
}
