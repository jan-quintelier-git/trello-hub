// Trello Hub – Trello API (enkel lezen)
// Elke gebruiker gebruikt zijn eigen token. Limiet Trello: 100 requests per 10 s per token.

const API = "https://api.trello.com/1";
const WINDOW = 10_000;
const MAX_PER_WINDOW = 80; // marge onder de 100 van Trello

export class AuthError extends Error {}

export class Trello {
  constructor(key, token) {
    this.key = key;
    this.token = token;
    this.stamps = [];
  }

  async slot() {
    for (;;) {
      const now = Date.now();
      this.stamps = this.stamps.filter((t) => now - t < WINDOW);
      if (this.stamps.length < MAX_PER_WINDOW) {
        this.stamps.push(now);
        return;
      }
      await sleep(WINDOW - (now - this.stamps[0]) + 50);
    }
  }

  async get(path, params = {}) {
    const url = new URL(API + path);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    url.searchParams.set("key", this.key);
    url.searchParams.set("token", this.token);
    for (let attempt = 0; attempt < 4; attempt++) {
      await this.slot();
      const res = await fetch(url);
      if (res.ok) return res.json();
      if (res.status === 401) throw new AuthError("Je Trello-login is verlopen.");
      if (res.status === 429) {
        await sleep(2000 * (attempt + 1));
        continue;
      }
      throw new Error(`Trello gaf ${res.status} op ${path}`);
    }
    throw new Error(`Trello blijft 429 geven op ${path}`);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function pool(items, size, fn) {
  const queue = [...items];
  const workers = Array.from({ length: Math.min(size, queue.length) }, async () => {
    while (queue.length) await fn(queue.shift());
  });
  await Promise.all(workers);
}

/**
 * Haalt alles op wat de Hub nodig heeft.
 * cache = { creators: {cardId: memberId|null} } – blijft bewaard in de browser,
 * want de maker van een kaart verandert nooit.
 */
export async function loadHubData(api, mapping, cache, onProgress = () => {}) {
  onProgress("Wie ben je…");
  const me = await api.get("/members/me", {
    fields: "id,fullName,username,initials,avatarUrl",
  });

  onProgress("Je kaarten ophalen…");
  let cards = await api.get("/members/me/cards", {
    filter: "open",
    fields: "name,idBoard,idList,due,dueComplete,idMembers,shortUrl,dateLastActivity,labels",
    customFieldItems: "true",
  });
  cards = cards.filter((c) => mapping.boards[c.idBoard]);
  const boardIds = [...new Set(cards.map((c) => c.idBoard))];

  // Geeft members/me/cards het Status-veld niet mee? Dan per board ophalen.
  if (cards.some((c) => !("customFieldItems" in c))) {
    onProgress("Status-velden ophalen…");
    const byId = {};
    await pool(boardIds, 4, async (b) => {
      const bc = await api.get(`/boards/${b}/cards`, {
        filter: "open",
        fields: "id",
        customFieldItems: "true",
      });
      for (const x of bc) byId[x.id] = x.customFieldItems || [];
    });
    for (const c of cards) c.customFieldItems = byId[c.id] || [];
  }

  // Maker per kaart (één keer, daarna uit de cache)
  const missing = cards.filter((c) => !(c.id in cache.creators));
  if (missing.length) {
    let done = 0;
    await pool(missing, 6, async (c) => {
      try {
        const acts = await api.get(`/cards/${c.id}/actions`, {
          filter: "createCard,copyCard,convertToCardFromCheckItem",
          fields: "idMemberCreator,type,date",
          limit: "10",
        });
        const first = acts[acts.length - 1]; // nieuwste eerst: de oudste is de aanmaak
        cache.creators[c.id] = first ? first.idMemberCreator : null;
      } catch (e) {
        if (e instanceof AuthError) throw e;
        cache.creators[c.id] = null;
      }
      onProgress(`Briefers zoeken… ${++done}/${missing.length}`);
    });
  }

  // Namen van members, voor "Door mij gebriefd"
  onProgress("Namen ophalen…");
  const members = {};
  await pool(boardIds, 4, async (b) => {
    const list = await api.get(`/boards/${b}/members`, { fields: "fullName,initials" });
    for (const m of list) members[m.id] = { name: m.fullName, initials: m.initials };
  });

  return { me, cards, members };
}
