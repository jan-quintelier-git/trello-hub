// Tests van de Hub-regels. Uitvoeren met: node test.mjs
import fs from "node:fs";
import assert from "node:assert/strict";
import { toHubCard, applyFilters, counts } from "./rules.js";
import { demoData } from "./demo.js";

const mapping = JSON.parse(fs.readFileSync(new URL("./mapping.json", import.meta.url), "utf8"));
const now = Date.parse("2026-12-18T12:00:00Z");
const d = demoData(mapping, now);
const cards = d.cards.map((r) => toHubCard(r, { mapping, meId: d.me.id, creatorId: d.creators[r.id], now }));
const byName = (n) => cards.find((c) => c.name === n);

let ok = 0;
const t = (name, fn) => { fn(); ok++; console.log("ok -", name); };

t("Status-veld bepaalt de kolom", () => assert.equal(byName("TikTok visuals nieuwjaar").hub, "In progress"));
t("Oorspronkelijke status blijft zichtbaar", () => assert.equal(byName("TikTok visuals nieuwjaar").orig.text, "Implementing Feedback"));
t("Waiting for feedback op BE gaat naar Review", () => assert.equal(byName("CRM-mail loyalty januari").hub, "Review"));
t("Leeg Status-veld: statuslabel beslist", () => {
  const c = byName("Digital window maart");
  assert.equal(c.hub, "Waiting");
  assert.equal(c.source, "label");
});
t("Leeg Status-veld zonder label: lijst beslist", () => {
  const c = byName("Cleanup categoriepagina's");
  assert.equal(c.hub, "Review");
  assert.equal(c.source, "lijst");
});
t("Label Cancelled verbergt de kaart", () => assert.equal(byName("Resizes oude campagne").hidden, true));
t("Eigen kaart met andere members = Door mij gebriefd", () => assert.equal(byName("Insider game visuals").role, "briefed"));
t("Eigen kaart zonder andere members = eigen taak", () => assert.equal(byName("Cleanup merkpagina's").role, "mine"));
t("Te laat wordt herkend", () => assert.equal(byName("Recap visuals week 51").overdue, true));
t("Label PRIO zet de vlag Dringend", () => assert.equal(byName("Product visual update haarverzorging").urgent, true));
t("BEL en BE zijn hetzelfde land", () => assert.ok(byName("Landing page Valentijn").filters.land.includes("BE")));
t("Board buiten scope valt weg", () => assert.equal(toHubCard({ id: "x", idBoard: "nope" }, { mapping, now }), null));
t("Onbekende statusoptie wordt gemeld", () => {
  const b = Object.keys(mapping.boards)[0];
  const c = toHubCard(
    { id: "x", name: "x", idBoard: b, customFieldItems: [{ idCustomField: mapping.boards[b].statusFieldId, idValue: "onbekend" }] },
    { mapping, now }
  );
  assert.equal(c.unmapped, true);
  assert.equal(c.hub, "To do");
});
t("Filter op land", () => {
  const mine = cards.filter((c) => !c.hidden && c.role === "mine");
  assert.ok(applyFilters(mine, { land: "LUX", now }).every((c) => c.filters.land.includes("LUX")));
});
t("Tellers", () => {
  const k = counts(cards.filter((c) => !c.hidden && c.role === "mine"));
  assert.equal(k.overdue, 2);
});

console.log(`\n${ok} tests geslaagd`);
