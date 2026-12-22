// Trello Hub – app (fase 1, enkel lezen)
import { CONFIG } from "./config.js";
import { STATUSES, toHubCard, applyFilters, sortCards, counts, DONE_WINDOW_DAYS } from "./rules.js";
import { Trello, AuthError, loadHubData } from "./trello.js";
import { demoData } from "./demo.js";

const $ = (id) => document.getElementById(id);
const DAY = 864e5;

// ---------- opslag in de browser (mag ontbreken) ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem("hub." + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("hub." + k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem("hub." + k); } catch {} },
};

const params = new URLSearchParams(location.search);
const DEMO = !CONFIG.TRELLO_API_KEY || params.has("demo");

const state = {
  mapping: null,
  me: null,
  cards: [], // Hub-kaarten
  members: {},
  tab: store.get("tab", "mine"),
  f: Object.assign({ board: "", land: "", soort: "", week: "", due: "", urgent: false, q: "" }, store.get("filters", {})),
  group: store.get("group", false),
  loading: false,
  updated: null,
};

// ---------- helpers ----------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Trello-labelkleuren (2023-palet)
const TC = {
  green: "#4bce97", green_dark: "#1f845a", green_light: "#baf3db",
  yellow: "#f5cd47", yellow_dark: "#946f00", yellow_light: "#f8e6a0",
  orange: "#fea362", orange_dark: "#c25100", orange_light: "#fedec8",
  red: "#f87168", red_dark: "#c9372c", red_light: "#ffd5d2",
  purple: "#9f8fef", purple_dark: "#6e5dc6", purple_light: "#dfd8fd",
  blue: "#579dff", blue_dark: "#0c66e4", blue_light: "#cce0ff",
  sky: "#6cc3e0", sky_dark: "#227d9b", sky_light: "#c6edfb",
  lime: "#94c748", lime_dark: "#5b7f24", lime_light: "#d3f1a7",
  pink: "#e774bb", pink_dark: "#ae4787", pink_light: "#fdd0ec",
  black: "#8590a2", black_dark: "#626f86", black_light: "#dcdfe4",
  none: "#dcdfe4",
};
const colorStyle = (c) => {
  const hex = TC[c] || TC.none;
  const dark = /_dark$/.test(c || "");
  return { style: `background:${hex}`, cls: dark ? " dk" : "" };
};
// Eigen kleur per board (chip op de kaart)
const BOARD_COLORS = ["#0c66e4", "#1f845a", "#c25100", "#6e5dc6", "#ae4787", "#227d9b", "#5b7f24", "#c9372c", "#626f86"];
const boardColor = (id) => {
  const ids = Object.keys(state.mapping.boards);
  return BOARD_COLORS[ids.indexOf(id) % BOARD_COLORS.length];
};

const fmtDate = (t) => new Date(t).toLocaleDateString("nl-BE", { day: "numeric", month: "short" });
function relDue(c) {
  const now = Date.now();
  const days = Math.round((startOfDay(c.due) - startOfDay(now)) / DAY);
  if (c.overdue) return days === 0 ? "vandaag te laat" : `${-days} d te laat`;
  if (days === 0) return "vandaag";
  if (days === 1) return "morgen";
  return fmtDate(c.due);
}
function startOfDay(t) { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }

// ---------- rendering ----------
function cardHtml(c) {
  const o = c.orig ? colorStyle(c.orig.color) : null;
  const srcTitle = c.source === "label" ? "Status uit een label (Status-veld is leeg)" : c.source === "lijst" ? "Status uit de lijst (Status-veld is leeg)" : "Status op het board";
  const badges = c.badges.map((b) => { const s = colorStyle(b.color); return `<span class="badge${s.cls}" style="${s.style}">${esc(b.text)}</span>`; }).join("");
  let due = "";
  if (c.due) {
    const cls = c.dueComplete || c.hub === "Done" ? "ok" : c.overdue ? "over" : c.dueSoon ? "soon" : "";
    due = `<span class="due ${cls}" title="Due ${esc(new Date(c.due).toLocaleString("nl-BE"))}"><svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5V8l2.5 1.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>${esc(relDue(c))}</span>`;
  }
  const others = state.tab === "briefed" ? c.members.filter((m) => m !== state.me.id) : [];
  const avs = others.length
    ? `<span class="avs" title="${esc(others.map((m) => state.members[m]?.name || "Onbekend").join(", "))}">${others.map((m) => `<span class="av sm">${esc(state.members[m]?.initials || "?")}</span>`).join("")}</span>`
    : "";
  return `<a class="card" href="${esc(c.url)}" target="_blank" rel="noopener">
    <div class="row"><span class="bchip" style="background:${boardColor(c.boardId)}">${esc(c.board)}</span>${
      o ? `<span class="pill${o.cls}${c.source !== "veld" ? " src" : ""}" style="${o.style}" title="${esc(srcTitle)}">${esc(c.orig.text)}</span>` : c.source === "label" ? `<span class="pill src" style="background:${TC.none}" title="${esc(srcTitle)}">via label</span>` : ""
    }</div>
    <div class="ttl">${esc(c.name)}</div>
    ${badges ? `<div class="row">${badges}</div>` : ""}
    ${due || c.urgent || c.lateBriefed || c.unmapped || avs ? `<div class="foot">${due}${c.urgent ? '<span class="flag">Dringend</span>' : ""}${c.lateBriefed ? '<span class="flag late">Te laat gebriefd</span>' : ""}${c.unmapped ? '<span class="warn">Status niet gemapt</span>' : ""}${avs}</div>` : ""}
  </a>`;
}

function colHtml(status, list, head = true) {
  const sorted = sortCards(list);
  return `<div class="col" role="list" aria-label="${esc(status)}">
    ${head ? `<div class="colhead">${esc(status)}${status === "Done" ? ` <small>laatste ${DONE_WINDOW_DAYS} d</small>` : ""}<span class="count">${list.length}</span></div>` : ""}
    ${sorted.length ? sorted.map(cardHtml).join("") : `<div class="empty">Geen kaarten</div>`}
  </div>`;
}

function visibleCards() {
  return state.cards.filter((c) => !c.hidden && c.role === state.tab);
}

function render() {
  if (!state.mapping) return;
  const tabCards = visibleCards();
  const cards = applyFilters(tabCards, { ...state.f, now: Date.now() });

  // tabs
  for (const t of ["mine", "briefed"]) {
    $("tab-" + t).setAttribute("aria-selected", String(state.tab === t));
    const n = state.cards.filter((c) => !c.hidden && c.role === t && c.hub !== "Done").length;
    $("n-" + t).textContent = n ? String(n) : "";
  }

  // tellers
  const k = counts(cards);
  $("stats").innerHTML = [
    `<span class="stat"><strong>${k.open}</strong> open</span>`,
    `<span class="stat${k.overdue ? " hot" : ""}"><strong>${k.overdue}</strong> te laat</span>`,
    `<span class="stat"><strong>${k.soon}</strong> binnen 48 u</span>`,
    `<span class="stat"><strong>${k.waiting}</strong> waiting</span>`,
    `<span class="stat"><strong>${k.review}</strong> in review</span>`,
  ].join("");

  // balk met te late kaarten
  const hot = sortCards(cards.filter((c) => c.overdue || c.dueSoon));
  $("alert").innerHTML = hot.length
    ? `<div class="alert"><h2>Te laat of binnen 48 uur <span>${hot.length}</span></h2><div class="strip">${hot
        .map((c) => `<a class="mini${c.overdue ? " over" : ""}" href="${esc(c.url)}" target="_blank" rel="noopener"><strong>${esc(c.name)}</strong><small>${esc(c.board)} · ${esc(c.hub)} · </small><small class="when">${esc(relDue(c))}</small></a>`)
        .join("")}</div></div>`
    : "";

  // board
  const by = (list, s) => list.filter((c) => c.hub === s);
  let html = "";
  if (state.group) {
    const boardIds = Object.keys(state.mapping.boards).filter((b) => cards.some((c) => c.boardId === b));
    for (const b of boardIds) {
      const bc = cards.filter((c) => c.boardId === b);
      html += `<section class="lane"><h3><span class="bchip" style="background:${boardColor(b)}">${esc(state.mapping.boards[b].short)}</span>${esc(state.mapping.boards[b].name)} <span class="count" style="background:#ffffff29;color:#fff">${bc.length}</span></h3>
        <div class="cols">${STATUSES.map((s) => colHtml(s, by(bc, s))).join("")}</div></section>`;
    }
    if (!boardIds.length) html += `<p class="note">Geen kaarten met deze filters.</p>`;
  } else {
    html = `<div class="cols">${STATUSES.map((s) => colHtml(s, by(cards, s))).join("")}</div>`;
  }
  $("board").innerHTML = html;

  const hidden = tabCards.length - cards.length;
  $("note").textContent =
    (hidden ? `${hidden} kaart${hidden === 1 ? "" : "en"} verborgen door filters. ` : "") +
    (state.tab === "briefed" ? "Kaarten die jij aanmaakte en aan anderen toewees. " : "") +
    "Klik op een kaart om ze in Trello te openen.";
}

function fillFilters() {
  const tabCards = visibleCards();
  const uniq = (arr) => [...new Set(arr)].sort((a, b) => a.localeCompare(b, "nl"));
  const opts = (el, label, values, cur, text = (v) => v) => {
    el.innerHTML = `<option value="">${label}</option>` + values.map((v) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(text(v))}</option>`).join("");
    if (cur && !values.includes(cur)) el.value = "";
  };
  const boards = Object.keys(state.mapping.boards).filter((b) => tabCards.some((c) => c.boardId === b));
  opts($("f-board"), "Alle boards", boards, state.f.board, (b) => state.mapping.boards[b].short);
  opts($("f-land"), "Alle landen", uniq(tabCards.flatMap((c) => c.filters.land)), state.f.land);
  opts($("f-soort"), "Alle soorten werk", uniq(tabCards.flatMap((c) => c.filters.soort)), state.f.soort, (v) => v.charAt(0) + v.slice(1).toLowerCase());
  opts($("f-week"), "Alle weken", uniq(tabCards.flatMap((c) => c.filters.week)), state.f.week);
  $("f-due").value = state.f.due;
  $("f-urgent").checked = !!state.f.urgent;
  $("f-q").value = state.f.q;
  $("f-group").checked = !!state.group;
}

function setBanner(text, err = false) {
  $("banner").innerHTML = text ? `<div class="banner${err ? " err" : ""}">${esc(text)}</div>` : "";
}

// ---------- data ----------
function build(data, creators) {
  const now = Date.now();
  state.me = data.me;
  state.members = data.members;
  state.cards = data.cards
    .map((raw) => toHubCard(raw, { mapping: state.mapping, meId: data.me.id, creatorId: creators[raw.id], now }))
    .filter(Boolean);
  state.updated = now;
  $("me").innerHTML = `<span class="av">${esc(data.me.initials || data.me.fullName?.[0] || "?")}</span><span>${esc(data.me.fullName)}</span>`;
}

async function load() {
  if (state.loading) return;
  state.loading = true;
  $("refresh").disabled = true;
  try {
    if (DEMO) {
      const d = demoData(state.mapping);
      build(d, d.creators);
      setBanner(
        CONFIG.TRELLO_API_KEY
          ? "Demomodus: dit zijn verzonnen voorbeeldkaarten. Haal ?demo uit de URL om je eigen kaarten te zien."
          : "Demomodus: dit zijn verzonnen voorbeeldkaarten op jullie echte boards, statussen en labels. Zet de API-key in config.js om je eigen kaarten te zien."
      );
    } else {
      const token = store.get("token", null);
      if (!token) { showLogin(); return; }
      const cache = { creators: store.get("creators", {}) };
      const api = new Trello(CONFIG.TRELLO_API_KEY, token);
      const data = await loadHubData(api, state.mapping, cache, (m) => ($("state").textContent = m));
      store.set("creators", cache.creators);
      build(data, cache.creators);
      setBanner("");
      $("logout").hidden = false;
    }
    fillFilters();
    render();
    $("state").textContent = "Bijgewerkt om " + new Date(state.updated).toLocaleTimeString("nl-BE", { hour: "2-digit", minute: "2-digit" });
  } catch (e) {
    if (e instanceof AuthError) {
      store.del("token");
      showLogin();
      setBanner(e.message + " Log opnieuw in.", true);
    } else {
      console.error(e);
      setBanner("Ophalen mislukt: " + e.message + ". Probeer opnieuw met Vernieuwen.", true);
    }
    $("state").textContent = "";
  } finally {
    state.loading = false;
    $("refresh").disabled = false;
  }
}

// ---------- login ----------
function showLogin() { $("login").hidden = false; }

function authUrl() {
  const u = new URL("https://trello.com/1/authorize");
  u.searchParams.set("key", CONFIG.TRELLO_API_KEY);
  u.searchParams.set("name", CONFIG.APP_NAME);
  u.searchParams.set("scope", "read");
  u.searchParams.set("expiration", CONFIG.TOKEN_EXPIRATION);
  u.searchParams.set("response_type", "token");
  u.searchParams.set("callback_method", "fragment");
  u.searchParams.set("return_url", new URL("auth.html", location.href).href);
  return u.href;
}

function acceptToken(token) {
  if (!token) return;
  store.set("token", token);
  $("login").hidden = true;
  load();
}

$("login-btn").addEventListener("click", () => {
  // Een popup werkt ook binnen de Power-Up (iframe in Trello)
  const w = window.open(authUrl(), "trello-auth", "width=600,height=720");
  if (!w) location.href = authUrl();
});
addEventListener("message", (e) => {
  if (e.origin === location.origin && e.data && e.data.type === "hub-token") acceptToken(e.data.token);
});
addEventListener("storage", (e) => {
  if (e.key === "hub.token" && e.newValue && !$("login").hidden) acceptToken(JSON.parse(e.newValue));
});
$("logout").addEventListener("click", () => {
  store.del("token");
  location.reload();
});

// ---------- bediening ----------
function saveFilters() { store.set("filters", state.f); render(); }
for (const [id, key] of [["f-board", "board"], ["f-land", "land"], ["f-soort", "soort"], ["f-week", "week"], ["f-due", "due"]]) {
  $(id).addEventListener("change", (e) => { state.f[key] = e.target.value; saveFilters(); });
}
$("f-urgent").addEventListener("change", (e) => { state.f.urgent = e.target.checked; saveFilters(); });
$("f-q").addEventListener("input", (e) => { state.f.q = e.target.value; saveFilters(); });
$("f-group").addEventListener("change", (e) => { state.group = e.target.checked; store.set("group", state.group); render(); });
$("f-clear").addEventListener("click", () => {
  state.f = { board: "", land: "", soort: "", week: "", due: "", urgent: false, q: "" };
  fillFilters();
  saveFilters();
});
for (const t of ["mine", "briefed"]) {
  $("tab-" + t).addEventListener("click", () => { state.tab = t; store.set("tab", t); fillFilters(); render(); });
}
$("refresh").addEventListener("click", load);

// ---------- start ----------
(async () => {
  try {
    const res = await fetch("mapping.json");
    state.mapping = await res.json();
  } catch {
    setBanner("mapping.json kon niet geladen worden.", true);
    return;
  }
  await load();
  setInterval(() => { if (!document.hidden) load(); }, CONFIG.REFRESH_MINUTES * 60 * 1000);
})();
