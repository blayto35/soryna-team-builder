"use strict";

let deferredInstallPrompt = null;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
});

/* ------------------------------------------------------------------ */
/* Données                                                             */
/* ------------------------------------------------------------------ */

const ROLES = [
  { id: "top", label: "Top", short: "TOP" },
  { id: "jungle", label: "Jungle", short: "JGL" },
  { id: "mid", label: "Mid", short: "MID" },
  { id: "adc", label: "ADC", short: "ADC" },
  { id: "support", label: "Support", short: "SUP" },
];
const ROLE_IDS = ROLES.map((role) => role.id);
const roleLabel = (id) => ROLES.find((role) => role.id === id)?.label ?? id;

const SIDES = { blue: "Équipe bleue", red: "Équipe rouge" };
const other = (side) => (side === "blue" ? "red" : "blue");

const TRAITS = ["eng", "pick", "poke", "peel", "tf", "split", "front", "dive", "mob", "cc", "wave", "sus", "anti", "burst", "dps", "carry", "util"];
const DATA = window.SORYNA_CHAMPION_DATA;
const PROFILES = window.SORYNA_PROFILES || {};
const DDRAGON_VERSION = `${DATA.patch}.1`;

const normalize = (value) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/gi, "").toLowerCase();
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function inferChampionRole(champion) {
  const ranked = ROLE_IDS
    .filter((role) => champion.pickRates[role] !== null)
    .sort((a, b) => champion.pickRates[b] - champion.pickRates[a]);
  if (ranked.length) return ranked[0];
  if (champion.classes.includes("Marksman")) return "adc";
  if (champion.classes.includes("Support")) return "support";
  if (champion.classes.includes("Mage") || champion.classes.includes("Assassin")) return "mid";
  return "top";
}

function fallbackProfile(classes) {
  const has = (name) => classes.includes(name);
  const traits = [];
  if (has("Tank")) traits.push("front3", "eng2", "cc2");
  if (has("Fighter")) traits.push("dive1", "split1", "sus1");
  if (has("Assassin")) traits.push("burst3", "mob2", "pick1");
  if (has("Mage")) traits.push("poke1", "tf1", "wave1", "rng");
  if (has("Marksman")) traits.push("dps3", "carry2", "rng");
  if (has("Support")) traits.push("peel2", "util1");
  const dmg = has("Mage") && (has("Marksman") || has("Fighter")) ? "MIX" : has("Mage") || (has("Support") && !has("Fighter")) ? "AP" : "AD";
  return `${dmg} 222 ${traits.join(" ")}`;
}

function parseProfile(source) {
  const [dmg, curve, ...rest] = source.trim().split(/\s+/);
  const traits = Object.fromEntries(TRAITS.map((trait) => [trait, 0]));
  let ranged = false;
  rest.forEach((token) => {
    if (token === "rng") { ranged = true; return; }
    const match = token.match(/^([a-z]+)(\d)$/);
    if (match && match[1] in traits) traits[match[1]] = Number(match[2]);
  });
  return { dmg, early: Number(curve[0]), mid: Number(curve[1]), late: Number(curve[2]), ranged, t: traits };
}

const champions = DATA.champions.map((champion) => ({
  ...champion,
  role: inferChampionRole(champion),
  p: parseProfile(PROFILES[champion.id] || fallbackProfile(champion.classes)),
  key: normalize(champion.name),
})).sort((a, b) => a.name.localeCompare(b.name, "fr"));
const championMap = new Map(champions.map((champion) => [champion.id, champion]));
const byId = (id) => championMap.get(id);
const ROLE_MAX = Object.fromEntries(ROLE_IDS.map((role) => [role, Math.max(...champions.map((champion) => champion.pickRates[role] ?? 0))]));
const imageUrl = (champion) => `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VERSION}/img/champion/${champion.id}.png`;
const playsRole = (champion, role) => champion.pickRates[role] !== null || champion.role === role;

/* ------------------------------------------------------------------ */
/* Ordres de draft                                                     */
/* ------------------------------------------------------------------ */

const B = "blue";
const R = "red";
const SEQUENCES = {
  tournament: [
    [B, "ban"], [R, "ban"], [B, "ban"], [R, "ban"], [B, "ban"], [R, "ban"],
    [B, "pick"], [R, "pick"], [R, "pick"], [B, "pick"], [B, "pick"], [R, "pick"],
    [R, "ban"], [B, "ban"], [R, "ban"], [B, "ban"],
    [R, "pick"], [B, "pick"], [B, "pick"], [R, "pick"],
  ],
  ranked: [
    [B, "ban"], [R, "ban"], [B, "ban"], [R, "ban"], [B, "ban"], [R, "ban"], [B, "ban"], [R, "ban"], [B, "ban"], [R, "ban"],
    [B, "pick"], [R, "pick"], [R, "pick"], [B, "pick"], [B, "pick"], [R, "pick"], [R, "pick"], [B, "pick"], [B, "pick"], [R, "pick"],
  ],
};

function phaseLabel(order, index) {
  if (order === "tournament") {
    if (index < 6) return "Phase de bans 1";
    if (index < 12) return "Phase de picks 1";
    if (index < 16) return "Phase de bans 2";
    return "Phase de picks 2";
  }
  return index < 10 ? "Phase de bans" : "Phase de picks";
}

/* ------------------------------------------------------------------ */
/* État                                                                */
/* ------------------------------------------------------------------ */

const STORAGE_KEY = "soryna-draft-v2";
const defaultState = () => ({
  mySide: "blue",
  order: "tournament",
  fearless: false,
  actions: [],
  roleOverrides: { blue: {}, red: {} },
  series: [],
  view: "draft",
  roleFilter: "all",
  sort: "score",
});

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || typeof saved !== "object") return defaultState();
    const state = { ...defaultState(), ...saved };
    if (!SEQUENCES[state.order]) state.order = "tournament";
    if (!SIDES[state.mySide]) state.mySide = "blue";
    state.actions = Array.isArray(state.actions)
      ? state.actions.filter((action) => action && SIDES[action.side] && (action.id === null || championMap.has(action.id))).slice(0, SEQUENCES[state.order].length)
      : [];
    // L'ordre des actions doit correspondre à la séquence.
    const sequence = SEQUENCES[state.order];
    const valid = [];
    for (const action of state.actions) {
      const expected = sequence[valid.length];
      if (!expected || expected[0] !== action.side || expected[1] !== action.type) break;
      valid.push(action);
    }
    state.actions = valid;
    state.roleOverrides = { blue: { ...(saved.roleOverrides?.blue || {}) }, red: { ...(saved.roleOverrides?.red || {}) } };
    state.series = Array.isArray(state.series) ? state.series.filter((game) => game && Array.isArray(game.blue) && Array.isArray(game.red)) : [];
    if (!["draft", "plan"].includes(state.view)) state.view = "draft";
    if (state.roleFilter !== "all" && !ROLE_IDS.includes(state.roleFilter)) state.roleFilter = "all";
    if (!["score", "az"].includes(state.sort)) state.sort = "score";
    return state;
  } catch {
    return defaultState();
  }
}

const state = loadState();
let query = "";

function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* stockage indisponible */ }
}

/* ------------------------------------------------------------------ */
/* Rôles et analyse d'équipe                                           */
/* ------------------------------------------------------------------ */

function roleFit(champion, role) {
  const rate = champion.pickRates[role];
  if (rate !== null) return 10 + rate;
  return champion.role === role ? 8 : 0;
}

function assignRoles(ids, overrides) {
  const fixed = {};
  const used = new Set();
  ids.forEach((id) => {
    const role = overrides[id];
    if (role && ROLE_IDS.includes(role) && !used.has(role)) { fixed[id] = role; used.add(role); }
  });
  const free = ids.filter((id) => !fixed[id]);
  const open = ROLE_IDS.filter((role) => !used.has(role));
  let best = { score: -1, map: {} };
  const search = (index, remaining, score, map) => {
    if (index === free.length) {
      if (score > best.score) best = { score, map: { ...map } };
      return;
    }
    remaining.forEach((role, roleIndex) => {
      map[free[index]] = role;
      search(index + 1, remaining.filter((_, i) => i !== roleIndex), score + roleFit(byId(free[index]), role), map);
    });
  };
  search(0, open, 0, {});
  return { ...fixed, ...best.map };
}

function teamStats(ids, assignment) {
  const list = ids.map(byId).filter(Boolean);
  const t = Object.fromEntries(TRAITS.map((trait) => [trait, 0]));
  let ad = 0;
  let ap = 0;
  let early = 0;
  let mid = 0;
  let late = 0;
  list.forEach((champion) => {
    TRAITS.forEach((trait) => { t[trait] += champion.p.t[trait]; });
    const weight = assignment[champion.id] === "support" || champion.p.t.util >= 2 ? 0.5 : 1;
    if (champion.p.dmg === "AD") ad += weight;
    else if (champion.p.dmg === "AP") ap += weight;
    else { ad += weight / 2; ap += weight / 2; }
    early += champion.p.early;
    mid += champion.p.mid;
    late += champion.p.late;
  });
  const n = list.length;
  return { n, list, t, ad, ap, early: n ? early / n : 0, mid: n ? mid / n : 0, late: n ? late / n : 0, assignment };
}

const topBy = (stats, trait, min = 1) => [...stats.list].filter((c) => c.p.t[trait] >= min).sort((a, b) => b.p.t[trait] - a.p.t[trait])[0];
const carryOf = (stats) => [...stats.list]
  .map((c) => ({ c, v: c.p.t.carry * 2 + c.p.t.dps + c.p.late + (stats.assignment[c.id] === "adc" ? 3 : 0) }))
  .sort((a, b) => b.v - a.v)[0]?.c;
const names = (list) => {
  const items = list.map((c) => c.name);
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} et ${items[items.length - 1]}`;
};

function makeContext() {
  const sequence = SEQUENCES[state.order];
  const bans = { blue: [], red: [] };
  const picks = { blue: [], red: [] };
  state.actions.forEach((action) => { (action.type === "ban" ? bans : picks)[action.side].push(action.id); });
  const step = state.actions.length;
  const current = sequence[step] ? { side: sequence[step][0], type: sequence[step][1] } : null;
  const assignment = { blue: assignRoles(picks.blue, state.roleOverrides.blue), red: assignRoles(picks.red, state.roleOverrides.red) };
  const lineup = { blue: {}, red: {} };
  ["blue", "red"].forEach((side) => Object.entries(assignment[side]).forEach(([id, role]) => { lineup[side][role] = id; }));
  const stats = { blue: teamStats(picks.blue, assignment.blue), red: teamStats(picks.red, assignment.red) };
  const unavailable = new Map();
  if (state.fearless) {
    state.series.forEach((game, index) => [...game.blue, ...game.red].forEach((id) => unavailable.set(id, { kind: "fearless", game: index + 1 })));
  }
  ["blue", "red"].forEach((side) => {
    bans[side].forEach((id) => id && unavailable.set(id, { kind: "ban", side }));
    picks[side].forEach((id) => unavailable.set(id, { kind: "pick", side }));
  });
  return { sequence, bans, picks, step, current, done: !current, assignment, lineup, stats, unavailable, phase: current ? phaseLabel(state.order, step) : "Draft terminée" };
}

const openRoles = (ctx, side) => ROLE_IDS.filter((role) => !ctx.lineup[side][role]);
const remainingPicks = (ctx, side) => ctx.sequence.slice(ctx.step).filter(([s, type]) => s === side && type === "pick").length;

/* ------------------------------------------------------------------ */
/* Moteur de suggestions                                               */
/* ------------------------------------------------------------------ */

function laneMatchup(a, o, role) {
  let score = 0;
  const notes = [];
  const earlyDiff = a.p.early - o.p.early;
  if (earlyDiff > 0) { score += earlyDiff * 3; notes.push({ good: true, text: `${a.name} est plus fort que ${o.name} en début de partie` }); }
  if (earlyDiff < 0) { score += earlyDiff * 3; notes.push({ good: false, text: `${o.name} est plus fort en début de partie` }); }
  if (role === "top" || role === "mid") {
    if (a.p.ranged && !o.p.ranged) { score += 4; notes.push({ good: true, text: `Avantage de portée : ${a.name} peut harceler ${o.name} à chaque last-hit` }); }
    if (!a.p.ranged && o.p.ranged) { score -= 4; notes.push({ good: false, text: `${o.name} a la portée : ne prends que des échanges courts` }); }
  }
  if (role === "jungle") {
    const diveDiff = (a.p.t.dive + a.p.t.pick) - (o.p.t.dive + o.p.t.pick);
    if (diveDiff >= 2) { score += 2; notes.push({ good: true, text: `${a.name} a de meilleurs outils de gank` }); }
    if (diveDiff <= -2) { score -= 2; notes.push({ good: false, text: `${o.name} a de meilleurs outils de gank : ward tes lanes` }); }
  }
  if (a.p.t.anti >= 2 && o.p.t.front >= 2) { score += 3; notes.push({ good: true, text: `${a.name} perce la résistance de ${o.name}` }); }
  if (o.p.t.anti >= 2 && a.p.t.front >= 2) { score -= 3; notes.push({ good: false, text: `${o.name} perce ta résistance` }); }
  if (a.p.t.sus >= 2 && o.p.t.poke >= 2) { score += 2; notes.push({ good: true, text: `Le sustain de ${a.name} annule une partie du poke de ${o.name}` }); }
  if (o.p.t.sus >= 2 && a.p.t.poke >= 2) { score -= 1; notes.push({ good: false, text: `${o.name} se soigne du poke : vise des échanges complets` }); }
  if (a.p.t.mob >= 2 && o.p.t.pick >= 2) { score += 1; notes.push({ good: true, text: `Ta mobilité aide à esquiver les contrôles de ${o.name}` }); }
  if (o.p.t.burst >= 3 && a.p.t.front === 0 && a.p.t.mob <= 1) { score -= 2; notes.push({ good: false, text: `${o.name} peut te tuer en un combo après le niveau 6` }); }
  const lateDiff = a.p.late - o.p.late;
  if (lateDiff >= 1) notes.push({ good: true, text: `${a.name} scale mieux : une lane neutre te suffit` });
  if (lateDiff <= -1) notes.push({ good: false, text: `${o.name} scale mieux : crée ton avance avant ses objets` });
  return { score: clamp(score, -10, 10), notes };
}

function scorePick(champion, role, side, ctx) {
  const ally = ctx.stats[side];
  const enemy = ctx.stats[other(side)];
  const t = champion.p.t;
  const p = champion.p;
  const reasons = [];
  const warns = [];
  let score = 30;
  const add = (value, text, weight = value) => {
    if (!value) return;
    score += value;
    if (!text) return;
    (value > 0 ? reasons : warns).push({ w: Math.abs(weight), text });
  };

  // 1. Méta et adéquation au rôle
  const rate = champion.pickRates[role];
  const meta = rate === null ? (champion.role === role ? 6 : -12) : 22 * Math.sqrt(rate / ROLE_MAX[role]);
  add(meta, rate !== null && meta >= 15 ? `Pick fiable en ${roleLabel(role)} (${rate.toLocaleString("fr")} % de pick)` : null, 2);
  if (rate === null && champion.role !== role) warns.push({ w: 9, text: `Hors rôle en ${roleLabel(role)}` });

  // 2. Besoins de la composition
  if (ally.n >= 1) {
    const urgency = 0.45 + ally.n * 0.2;
    const need = (trait, target, factor, text) => {
      const gain = Math.min(t[trait], Math.max(0, target - ally.t[trait])) * factor * urgency;
      add(gain, text);
    };
    const frontGain = Math.min(t.front, Math.max(0, 4 - ally.t.front)) * 3 * urgency;
    const engGain = Math.min(t.eng, Math.max(0, 3 - ally.t.eng)) * 3 * urgency;
    if (frontGain && engGain) add(frontGain + engGain, "Apporte la frontline et l’engage qui manquent");
    else {
      add(frontGain, "Apporte la frontline qui manque");
      add(engGain, "Apporte l’engage qui manque");
    }
    need("cc", 5, 1.1, "Ajoute des contrôles");
    need("wave", 3, 1.4, "Nettoie les vagues");
    const total = ally.ad + ally.ap;
    if (total >= 1) {
      const adShare = ally.ad / total;
      if (adShare >= 0.65 && p.dmg === "AP") add(8 * urgency, "Équilibre les dégâts (AP)");
      if (adShare <= 0.35 && p.dmg === "AD") add(8 * urgency, "Équilibre les dégâts (AD)");
      if ((adShare >= 0.65 || adShare <= 0.35) && p.dmg === "MIX") add(4, "Dégâts mixtes, difficiles à contrer");
      if (adShare >= 0.7 && p.dmg === "AD" && ally.n >= 2 && role !== "support") add(-6 * urgency, "Composition déjà très AD");
      if (adShare <= 0.3 && p.dmg === "AP" && ally.n >= 2 && role !== "support") add(-6 * urgency, "Composition déjà très AP");
    }
  }

  // 3. Synergies
  if (ally.n >= 1) {
    const engager = topBy(ally, "eng", 2);
    if (engager && t.tf >= 2) add(Math.min(7, t.tf * Math.min(ally.t.eng, 4) * 0.6), `Suit l’engage de ${engager.name}`);
    const fighter = topBy(ally, "tf", 2);
    if (fighter && t.eng >= 2 && ally.t.tf >= 3) add(Math.min(6, t.eng * 1.6), `Lance les combats pour ${fighter.name}`);
    const carry = [...ally.list].filter((c) => c.p.t.carry >= 2).sort((a, b) => b.p.t.carry - a.p.t.carry)[0];
    if (carry && (t.peel + t.util) >= 2) add(Math.min(8, (t.peel + t.util) * 1.5), `Protège ${carry.name}`);
    const protector = topBy(ally, "peel", 2);
    if (t.carry >= 2 && protector) add(6, `Profite de la protection de ${protector.name}`);
    const diver = topBy(ally, "dive", 2);
    if (diver && ally.t.dive >= 3 && t.dive >= 2) add(5, `Plonge avec ${diver.name}`);
    if (ally.t.poke >= 4 && t.poke >= 2) add(5, "Renforce le poke et le siège");
    if (ally.t.pick >= 4 && t.pick >= 2) add(4, "Renforce les prises de cible");
    if (ally.n >= 2) {
      const allyTrend = ally.late - ally.early;
      const trend = p.late - p.early;
      if (Math.abs(allyTrend) >= 0.6 && Math.abs(trend) >= 1) {
        if (Math.sign(allyTrend) === Math.sign(trend)) add(4, allyTrend > 0 ? "Cohérent avec une comp qui scale" : "Cohérent avec une comp de début de partie");
        else add(-4, allyTrend > 0 ? "Courbe early dans une comp qui scale" : "Scale alors que la comp veut jouer tôt");
      }
    }
    const allyAdc = byId(ctx.lineup[side].adc);
    const allySupport = byId(ctx.lineup[side].support);
    if (role === "support" && allyAdc) {
      const a = allyAdc.p;
      if ((a.early >= 3 || a.t.burst >= 2) && t.eng >= 2) add(6, `Lane agressive avec ${allyAdc.name}`);
      if (a.t.carry >= 2 && (t.peel + t.util) >= 3) add(5, `Fait scaler ${allyAdc.name} en sécurité`);
      if (a.t.poke >= 2 && t.poke >= 2) add(5, `Lane de poke avec ${allyAdc.name}`);
    }
    if (role === "adc" && allySupport) {
      const s = allySupport.p;
      if (s.t.eng >= 2 && (p.early >= 3 || t.burst >= 2 || t.tf >= 3)) add(6, `Suit l’engage de ${allySupport.name}`);
      if ((s.t.peel + s.t.util) >= 3 && t.carry >= 2) add(5, `Protégé par ${allySupport.name}`);
      if (s.t.poke >= 2 && t.poke >= 2) add(5, `Lane de poke avec ${allySupport.name}`);
    }
    const jungler = byId(ctx.lineup[side].jungle);
    if (jungler && role !== "jungle" && (jungler.p.t.dive + jungler.p.t.pick) >= 3 && t.cc >= 2) add(3, `Facilite les ganks de ${jungler.name}`);
    if (role === "jungle" && (t.dive + t.pick) >= 3) {
      const setup = ally.list.filter((c) => c.p.t.cc >= 2);
      if (setup.length) add(3, `Ganks faciles avec le contrôle de ${setup[0].name}`);
    }
  }

  // 4. Réponse à la composition adverse
  if (enemy.n >= 1) {
    if (enemy.t.front >= 5 && (t.anti + t.dps) >= 3) add(Math.min(9, t.anti * 3 + t.dps), "Perce la frontline adverse");
    const enemyDiver = [...enemy.list].sort((a, b) => (b.p.t.dive + b.p.t.burst) - (a.p.t.dive + a.p.t.burst))[0];
    if ((enemy.t.dive + enemy.t.burst * 0.5) >= 4 && enemyDiver) add(Math.min(9, t.peel * 2 + t.cc * 0.7 + t.front * 0.8), `Gère la menace de ${enemyDiver.name}`);
    const poker = topBy(enemy, "poke", 2);
    if (enemy.t.poke >= 4 && poker) add(Math.min(8, t.eng * 2 + t.sus + t.dive), `Punit le poke de ${poker.name}`);
    const immobile = enemy.list.filter((c) => (c.p.t.carry >= 2 || c.p.t.dps >= 3 || c.p.t.poke >= 3) && c.p.t.mob <= 1);
    if (immobile.length) add(Math.min(8, (t.pick + t.dive + t.burst * 0.5) * 1.4), `Cible ${names(immobile.slice(0, 2))} (peu mobile${immobile.length > 1 ? "s" : ""})`);
    if (enemy.n >= 2 && enemy.late - enemy.early >= 0.8 && p.early >= 3) add(6, "Punit le scaling adverse");
    if (enemy.n >= 2 && enemy.early - enemy.late >= 0.8 && p.late >= 3 && (t.wave >= 2 || t.front >= 2 || t.mob >= 2)) add(5, "Survit au début de partie adverse puis scale");
    const enemyEngager = topBy(enemy, "eng", 2);
    if (enemy.t.eng >= 5 && enemyEngager && (t.peel >= 2 || t.util >= 2)) add(4, `Désamorce l’engage de ${enemyEngager.name}`);
    if (enemy.t.split >= 4 && (t.wave >= 2 || t.split >= 2)) add(3, "Répond au split-push adverse");
    if (enemy.t.cc >= 8 && t.mob >= 3) add(2, "Mobile face à beaucoup de contrôles");
  }

  // 5. Matchup direct ou pick à l'aveugle
  const opponent = byId(ctx.lineup[other(side)][role]);
  if (opponent) {
    const matchup = laneMatchup(champion, opponent, role);
    if (matchup.score >= 4) add(matchup.score, `Matchup favorable contre ${opponent.name}`);
    else if (matchup.score <= -4) add(matchup.score, `Matchup difficile contre ${opponent.name}`);
    else score += matchup.score;
  } else if (remainingPicks(ctx, other(side)) > 0) {
    const flexRoles = openRoles(ctx, side).filter((r) => (champion.pickRates[r] ?? 0) >= 1);
    if (flexRoles.length >= 2 && ally.n <= 2) add(4, `Pick flexible (${flexRoles.map(roleLabel).join(" / ")}) : masque la composition`);
    if (p.early === 1 && t.front === 0 && t.wave <= 1 && ally.n <= 2) add(-2, "Risqué en blind pick : peut être contré");
  }

  reasons.sort((a, b) => b.w - a.w);
  warns.sort((a, b) => b.w - a.w);
  return { score: clamp(Math.round(score), 1, 99), reasons: reasons.map((r) => r.text), warns: warns.map((w) => w.text) };
}

function evaluateChampion(champion, ctx) {
  const action = ctx.current;
  if (!action) return null;
  const side = action.type === "pick" ? action.side : other(action.side);
  const open = openRoles(ctx, side);
  let roles = state.roleFilter !== "all" ? [state.roleFilter] : open;
  roles = roles.filter((role) => playsRole(champion, role) && (open.includes(role) || action.type === "ban"));
  if (action.type === "ban" && !roles.length) roles = ROLE_IDS.filter((role) => champion.pickRates[role] !== null);
  if (!roles.length) return null;
  let best = null;
  roles.forEach((role) => {
    const result = scorePick(champion, role, side, ctx);
    if (!best || result.score > best.score) best = { ...result, role };
  });
  return best;
}

function evaluateAll(ctx) {
  const results = new Map();
  if (!ctx.current) return results;
  champions.forEach((champion) => {
    if (ctx.unavailable.has(champion.id)) return;
    const result = evaluateChampion(champion, ctx);
    if (result) results.set(champion.id, result);
  });
  return results;
}

/* ------------------------------------------------------------------ */
/* Rendu : draft                                                       */
/* ------------------------------------------------------------------ */

const $ = (selector) => document.querySelector(selector);
const portrait = (champion, className = "") => champion
  ? `<img class="${className}" src="${imageUrl(champion)}" alt="" loading="lazy" draggable="false" />`
  : "";

function renderSettings() {
  document.querySelectorAll("[data-side-choice]").forEach((button) => {
    const active = button.dataset.sideChoice === state.mySide;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  document.querySelectorAll("[data-order-choice]").forEach((button) => {
    const active = button.dataset.orderChoice === state.order;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  $("#fearless-toggle").checked = state.fearless;
  document.querySelectorAll("[data-view]").forEach((button) => {
    const active = button.dataset.view === state.view;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
  });
  $("#view-draft").hidden = state.view !== "draft";
  $("#view-plan").hidden = state.view !== "plan";
}

function renderBans(ctx) {
  ["blue", "red"].forEach((side) => {
    const activeIndex = ctx.current?.type === "ban" && ctx.current.side === side ? ctx.bans[side].length : -1;
    const html = Array.from({ length: 5 }, (_, index) => {
      const filled = index < ctx.bans[side].length;
      const champion = filled ? byId(ctx.bans[side][index]) : null;
      const gap = state.order === "tournament" && index === 3 ? " gap" : "";
      const label = filled ? (champion ? `Ban : ${champion.name}` : "Pas de ban") : `Ban ${index + 1}`;
      return `<span class="ban-slot${filled ? " filled" : ""}${filled && !champion ? " skipped" : ""}${index === activeIndex ? " active" : ""}${gap}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}">${portrait(champion)}</span>`;
    }).join("");
    $(`#bans-${side}`).innerHTML = html;
  });
}

function renderPicks(ctx) {
  ["blue", "red"].forEach((side) => {
    const prefix = side === "blue" ? "B" : "R";
    const activeIndex = ctx.current?.type === "pick" && ctx.current.side === side ? ctx.picks[side].length : -1;
    $(`#team-tag-${side}`).textContent = state.mySide === side ? "Vous" : "Adversaire";
    $(`#team-tag-${side}`).classList.toggle("mine", state.mySide === side);
    $(`#picks-${side}`).innerHTML = Array.from({ length: 5 }, (_, index) => {
      const id = ctx.picks[side][index];
      const champion = id ? byId(id) : null;
      if (!champion) {
        return `<li class="pick-slot empty${index === activeIndex ? " active" : ""}"><span class="pick-order">${prefix}${index + 1}</span><span class="pick-art"></span><span class="pick-body"><span class="pick-name">${index === activeIndex ? "En sélection…" : "—"}</span></span></li>`;
      }
      const role = ctx.assignment[side][id];
      const offRole = champion.pickRates[role] === null && champion.role !== role;
      const opponent = byId(ctx.lineup[other(side)][role]);
      return `<li class="pick-slot filled">
        <span class="pick-order">${prefix}${index + 1}</span>
        <span class="pick-art">${portrait(champion)}</span>
        <span class="pick-body">
          <span class="pick-name">${escapeHtml(champion.name)}</span>
          <span class="pick-meta">
            <select class="role-select" data-role-select data-side="${side}" data-id="${id}" aria-label="Rôle de ${escapeHtml(champion.name)}">${ROLES.map((r) => `<option value="${r.id}"${r.id === role ? " selected" : ""}>${r.label}</option>`).join("")}</select>
            ${offRole ? '<span class="off-role" title="Rôle inhabituel pour ce champion">hors rôle</span>' : ""}
            ${opponent ? `<span class="vs">vs ${escapeHtml(opponent.name)}</span>` : ""}
          </span>
        </span>
      </li>`;
    }).join("");
  });
}

function renderTurn(ctx) {
  const banner = $("#turn-banner");
  if (ctx.done) {
    banner.className = "turn-banner done";
    banner.innerHTML = `<span class="turn-phase">Draft terminée</span><span class="turn-main">Prêt à jouer</span>`;
  } else {
    const { side, type } = ctx.current;
    const index = (type === "ban" ? ctx.bans : ctx.picks)[side].length + 1;
    const mine = side === state.mySide;
    banner.className = `turn-banner ${side}`;
    banner.innerHTML = `<span class="turn-phase">${ctx.phase} · ${ctx.step + 1}/${ctx.sequence.length}</span><span class="turn-main">${type === "ban" ? "Ban" : "Pick"} ${index} — ${mine ? "à vous" : "adversaire"}</span>`;
  }

  const copy = $("#action-copy");
  if (ctx.done) {
    copy.innerHTML = `<strong>Draft terminée.</strong> Le plan de jeu complet est prêt.`;
  } else {
    const { side, type } = ctx.current;
    const mine = side === state.mySide;
    copy.innerHTML = type === "ban"
      ? (mine ? `<strong>Votre ban.</strong> Clique sur un champion pour le bannir.` : `<strong>Ban adverse.</strong> Indique le champion banni par l’adversaire.`)
      : (mine ? `<strong>Votre pick.</strong> Clique sur un champion pour le verrouiller.` : `<strong>Pick adverse.</strong> Indique le champion choisi par l’adversaire.`);
  }
  $("#skip-button").hidden = !(ctx.current?.type === "ban");
  $("#undo-button").disabled = state.actions.length === 0;
}

function renderSuggestions(ctx, results) {
  const container = $("#suggestions");
  if (ctx.done) {
    const fearlessNext = state.fearless ? `<button class="primary-button" type="button" data-action="next-game">Partie suivante (Fearless)</button>` : "";
    container.innerHTML = `<div class="done-card"><div><h3>Draft complète</h3><p>Consulte le plan de jeu : timings, matchups lane par lane, forces, faiblesses et plan de teamfight.</p></div><div class="done-actions"><button class="primary-button" type="button" data-action="open-plan">Voir le plan de jeu</button>${fearlessNext}</div></div>`;
    return;
  }
  const { side, type } = ctx.current;
  const mine = side === state.mySide;
  const title = type === "ban"
    ? (mine ? "Bans conseillés" : "Bans adverses probables")
    : (mine ? "Picks conseillés" : "Picks adverses probables");
  const subtitle = type === "ban"
    ? `Ce que ${mine ? "l’adversaire" : "vous"} voudr${mine ? "ait" : "iez"} jouer à ce stade`
    : mine ? "Selon votre compo, la leur et les matchups" : "Ce qui renforcerait le plus leur draft";
  const top = [...results.entries()].sort((a, b) => b[1].score - a[1].score).slice(0, 5);
  const cards = top.map(([id, result]) => {
    const champion = byId(id);
    const reasons = result.reasons.slice(0, 2).map((reason) => `<li>${escapeHtml(reason)}</li>`).join("");
    const warn = result.warns[0] ? `<li class="warn">${escapeHtml(result.warns[0])}</li>` : "";
    return `<button class="suggestion-card" type="button" data-pick="${id}" aria-label="${type === "ban" ? "Bannir" : "Choisir"} ${escapeHtml(champion.name)}">
      <span class="suggestion-head">${portrait(champion)}<span class="suggestion-title"><span class="suggestion-name">${escapeHtml(champion.name)}</span><span class="suggestion-role">${roleLabel(result.role)}</span></span><span class="score-pill">${result.score}</span></span>
      <ul class="suggestion-reasons">${reasons}${warn}</ul>
    </button>`;
  }).join("");

  let perRole = "";
  if (type === "pick") {
    const open = openRoles(ctx, side);
    if (open.length > 1 && state.roleFilter === "all") {
      const items = open.map((role) => {
        let best = null;
        champions.forEach((champion) => {
          if (ctx.unavailable.has(champion.id) || champion.pickRates[role] === null) return;
          const result = scorePick(champion, role, side, ctx);
          if (!best || result.score > best.result.score) best = { champion, result };
        });
        return best ? `<button class="role-best" type="button" data-pick="${best.champion.id}" data-pick-role="${role}" title="${escapeHtml(`${best.champion.name} en ${roleLabel(role)} · ${best.result.reasons.slice(0, 2).join(" · ")}`)}"><span class="role-best-label">${roleLabel(role)}</span>${portrait(best.champion)}<span class="role-best-name">${escapeHtml(best.champion.name)}</span></button>` : "";
      }).join("");
      perRole = `<div class="role-best-row"><span class="role-best-title">Meilleur par rôle</span>${items}</div>`;
    }
  }

  container.innerHTML = `<div class="suggestions-header"><h3 class="${side}">${title}</h3><span>${subtitle}</span></div><div class="suggestion-list">${cards || '<p class="muted">Aucune suggestion pour ce filtre.</p>'}</div>${perRole}`;
}

function renderFilters() {
  const items = [{ id: "all", label: "Tous" }, ...ROLES];
  $("#role-filters").innerHTML = items.map((role) => `<button class="filter-chip${state.roleFilter === role.id ? " active" : ""}" type="button" data-filter="${role.id}" aria-pressed="${state.roleFilter === role.id}">${role.label}</button>`).join("");
  $("#sort-button").textContent = state.sort === "score" ? "Tri : pertinence" : "Tri : A → Z";
}

let gridOrder = [];

function renderGrid(ctx, results) {
  const q = normalize(query);
  const filtered = champions.filter((champion) => (!q || champion.key.includes(q))
    && (state.roleFilter === "all" || playsRole(champion, state.roleFilter)));
  const rank = (champion) => {
    if (ctx.unavailable.has(champion.id)) return -2;
    const result = results.get(champion.id);
    return result ? result.score : -1;
  };
  const sorted = [...filtered].sort((a, b) => {
    if (q) {
      const aStarts = a.key.startsWith(q) ? 1 : 0;
      const bStarts = b.key.startsWith(q) ? 1 : 0;
      if (aStarts !== bStarts) return bStarts - aStarts;
    }
    if (state.sort === "az" || !ctx.current) {
      const aOut = ctx.unavailable.has(a.id) ? 1 : 0;
      const bOut = ctx.unavailable.has(b.id) ? 1 : 0;
      return aOut - bOut || a.name.localeCompare(b.name, "fr");
    }
    return rank(b) - rank(a) || a.name.localeCompare(b.name, "fr");
  });
  gridOrder = sorted.filter((champion) => !ctx.unavailable.has(champion.id)).map((champion) => champion.id);
  const topIds = new Set([...results.entries()].sort((a, b) => b[1].score - a[1].score).slice(0, 5).map(([id]) => id));
  const actionVerb = ctx.current?.type === "ban" ? "Bannir" : "Choisir";

  $("#champion-grid").innerHTML = sorted.map((champion) => {
    const status = ctx.unavailable.get(champion.id);
    const result = results.get(champion.id);
    let badge = "";
    let cls = "";
    if (status) {
      cls = ` unavailable ${status.kind}${status.side ? ` ${status.side}` : ""}`;
      badge = status.kind === "ban" ? '<span class="card-status">Banni</span>'
        : status.kind === "fearless" ? `<span class="card-status">Fearless G${status.game}</span>`
          : `<span class="card-status">${status.side === state.mySide ? "Allié" : "Ennemi"}</span>`;
    } else if (result && state.sort === "score") {
      badge = `<span class="card-score${topIds.has(champion.id) ? " top" : ""}">${result.score}</span>`;
    }
    const label = status ? `${champion.name}, indisponible` : `${actionVerb} ${champion.name}${result ? `, ${roleLabel(result.role)}, score ${result.score}` : ""}`;
    return `<button class="champion-card${cls}${topIds.has(champion.id) && !status ? " top" : ""}" type="button" data-pick="${champion.id}"${status || !ctx.current ? " disabled" : ""} aria-label="${escapeHtml(label)}" title="${escapeHtml(result ? `${champion.name} · ${roleLabel(result.role)} · ${[...result.reasons.slice(0, 3), ...result.warns.slice(0, 1).map((w) => `⚠ ${w}`)].join(" · ")}` : champion.name)}">
      <span class="card-art">${portrait(champion)}${badge}</span>
      <span class="card-name">${escapeHtml(champion.name)}</span>
    </button>`;
  }).join("");
  $("#empty-state").classList.toggle("hidden", sorted.length > 0);
}

/* ------------------------------------------------------------------ */
/* Analyse de composition                                              */
/* ------------------------------------------------------------------ */

const ARCHETYPES = {
  engage: {
    name: "Engage & teamfight",
    score: (t) => t.eng * 1.5 + t.tf + t.cc * 0.4,
    win: "Forcer des combats à cinq quand vos ultimes sont disponibles, de préférence autour d’un objectif.",
    play: [
      "Regroupez-vous dès la chute de la première tour et jouez à 5 autour des objectifs.",
      "Engagez quand l’adversaire vient d’utiliser un sort clé ou qu’un carry se place mal.",
      "Préparez la vision dans les zones étroites (jungle, entrées de rivière) où votre engage touche plusieurs cibles.",
    ],
    avoid: ["Les escarmouches à 2 contre 3 hors de position.", "Engager à sec sur une frontline pleine vie : visez les carries."],
    terrain: "Couloirs étroits de jungle et entrées d’objectif : vos sorts de zone y touchent plusieurs cibles.",
  },
  pick: {
    name: "Pick & catch",
    score: (t) => t.pick * 1.5 + t.burst * 0.6 + t.mob * 0.4,
    win: "Isoler un adversaire avant chaque objectif, puis jouer l’objectif à 5 contre 4.",
    play: [
      "Posez de la vision profonde dans la jungle adverse et embusquez les chemins de ward.",
      "Disparaissez de la carte avant un objectif : votre menace vient du brouillard de guerre.",
      "Après chaque élimination, convertissez immédiatement : dragon, tour ou Baron.",
    ],
    avoid: ["Les combats frontaux à 5 contre une comp d’engage pleine vie.", "Rester visibles : sans brouillard, vos menaces se lisent facilement."],
    terrain: "Jungle et brouillard de guerre, zones où l’adversaire vient poser ses wards.",
  },
  poke: {
    name: "Poke & siège",
    score: (t) => t.poke * 1.5 + t.wave * 0.6,
    win: "Affaiblir l’adversaire à distance avant chaque objectif ou tour, puis prendre sans combattre ou finir un combat à 5 contre 4 en PV.",
    play: [
      "Arrivez en premier sur l’objectif et punissez ceux qui viennent poser la vision.",
      "Siégez les tours à distance : chaque compétence touchée doit forcer un recall.",
      "Gardez les vagues poussées pour assiéger sans être contournés.",
    ],
    avoid: ["Se faire engager dans la jungle ou en espace réduit.", "Combattre quand vos compétences de poke sont en recharge."],
    terrain: "Espaces ouverts et devant les tours : longues lignes de vue, peu de flancs.",
  },
  protect: {
    name: "Protection du carry",
    score: (t) => (t.peel + t.util) * 1.1 + t.carry * 1.2,
    win: "Faire scaler et protéger le carry principal, puis gagner les combats longs où il frappe en continu.",
    play: [
      "Donnez les ressources (vagues, kills) au carry et jouez autour de ses pics d’objets.",
      "En combat, restez autour du carry : protéger d’abord, attaquer ensuite.",
      "Laissez l’adversaire venir à vous : votre comp gagne les combats de face.",
    ],
    avoid: ["Abandonner le carry pour poursuivre une cible.", "Les combats dispersés ou à 2 joueurs."],
    terrain: "Combats de face devant un objectif ou une tour, avec une ligne de front claire.",
  },
  dive: {
    name: "Dive",
    score: (t) => t.dive * 1.4 + t.mob * 0.5 + t.burst * 0.4,
    win: "Plonger sur la backline adverse en même temps pour tuer les carries avant qu’ils ne frappent.",
    play: [
      "Synchronisez les entrées : tout le monde plonge sur la même cible.",
      "Utilisez les flancs et l’absence de vision adverse pour arriver au contact.",
      "Pressez les tours tôt : les dives sous tour sont votre force en début et milieu de partie.",
    ],
    avoid: ["Plonger un par un.", "Laisser la partie traîner contre une comp de protection qui scale."],
    terrain: "Flancs, tours adverses affaiblies, combats en mouvement.",
  },
  split: {
    name: "Split-push",
    score: (t) => t.split * 1.6,
    win: "Créer une pression latérale constante (1-3-1 ou 1-4) qui force l’adversaire à se diviser.",
    play: [
      "Le splitteur pousse la lane opposée au prochain objectif ; les autres temporisent sans combattre.",
      "Échangez : prenez une tour à chaque fois que l’adversaire prend un objectif.",
      "Gardez la vision de la jungle adverse pour que le splitteur sache quand reculer.",
    ],
    avoid: ["Les combats à 4 contre 5 sans le splitteur.", "Splitter sans vision : tout s’écroule si le splitteur meurt."],
    terrain: "Lanes latérales et jungle adverse.",
  },
};

const ARCHETYPE_EDGES = {
  engage: { poke: "votre engage ferme la distance avant que leur poke ne fasse effet", pick: "à 5 contre 5, leurs catchers n’ont pas le temps d’isoler une cible" },
  poke: { protect: "vous les usez avant le combat et leur carry ne peut pas frapper de loin" },
  protect: { dive: "votre protection neutralise leurs plongeurs et votre carry gagne le combat long", pick: "vos sorts de protection annulent leurs prises de cible" },
  dive: { poke: "leurs carries à distance survivent mal à un dive synchronisé", split: "vous gagnez les combats à 5 contre 4 pendant que leur splitteur est loin" },
  pick: { split: "leur splitteur isolé est une cible idéale pour vos catchs" },
  split: { engage: "en refusant les combats à 5, vous rendez leur engage inutile", protect: "leur comp doit rester groupée autour du carry : la pression latérale les étire" },
};

function identityOf(stats) {
  if (!stats.n) return null;
  const ranked = Object.entries(ARCHETYPES).map(([id, arch]) => ({ id, arch, value: arch.score(stats.t) })).sort((a, b) => b.value - a.value);
  const primary = ranked[0];
  const secondary = ranked[1].value >= primary.value * 0.8 ? ranked[1] : null;
  return { primary: primary.id, secondary: secondary?.id ?? null, name: secondary ? `${primary.arch.name} · ${secondary.arch.name}` : primary.arch.name };
}

const BAR_TRAITS = [
  ["eng", "Engage"], ["front", "Frontline"], ["cc", "Contrôles"], ["peel", "Protection"], ["poke", "Poke"],
  ["pick", "Catch"], ["tf", "Teamfight"], ["dive", "Dive"], ["split", "Split-push"], ["wave", "Waveclear"],
];

function compositionNeeds(stats) {
  if (!stats.n) return [];
  const needs = [];
  if (stats.t.front < 3) needs.push("Frontline");
  if (stats.t.eng < 2) needs.push("Engage");
  if (stats.t.cc < 4) needs.push("Contrôles");
  if (stats.t.wave < 2) needs.push("Waveclear");
  const total = stats.ad + stats.ap;
  if (total >= 1.5 && stats.ad / total >= 0.7) needs.push("Dégâts AP");
  if (total >= 1.5 && stats.ad / total <= 0.3) needs.push("Dégâts AD");
  if (stats.t.carry >= 2 && stats.t.peel + stats.t.util < 2) needs.push("Protection du carry");
  return needs;
}

function strengthsOf(stats) {
  const t = stats.t;
  const list = [];
  if (t.eng >= 5) list.push(["Engage puissant", "Plusieurs outils pour lancer les combats : vous choisissez quand le combat commence."]);
  else if (t.eng >= 3) list.push(["Engage fiable", "Au moins une source d’engage claire pour forcer les combats."]);
  if (t.front >= 5) list.push(["Frontline solide", "Vos tanks absorbent l’entrée adverse et tiennent les objectifs."]);
  if (t.cc >= 8) list.push(["Chaîne de contrôles", "Une cible attrapée ne s’en sort pas : enchaînez les contrôles plutôt que de les superposer."]);
  if (t.peel + t.util >= 5) list.push(["Protection", "Vos carries sont difficiles à atteindre ; les divers adverses ont peu de fenêtres."]);
  if (t.poke >= 5) list.push(["Poke", "Vous gagnez les sièges et les phases de pré-combat autour des objectifs."]);
  if (t.pick >= 5) list.push(["Catch", "Vous punissez tout adversaire qui pose une ward seul ou se montre en side lane."]);
  if (t.tf >= 8) list.push(["Teamfight de zone", "Vos sorts de zone écrasent les combats groupés dans les espaces réduits."]);
  if (t.dive >= 6) list.push(["Dive", "Plusieurs plongeurs : les carries adverses ne sont en sécurité nulle part."]);
  if (t.split >= 5) list.push(["Split-push", "Au moins un duelliste capable de prendre des tours seul."]);
  if (t.wave >= 6) list.push(["Waveclear", "Vous défendez bien les sièges et gagnez la priorité sur les vagues."]);
  if (t.anti >= 3) list.push(["Anti-tank", "Les frontlines adverses fondent sous vos dégâts en pourcentage."]);
  if (t.sus >= 5) list.push(["Sustain", "Vous récupérez entre les combats et tenez les longs sièges."]);
  const total = stats.ad + stats.ap;
  if (total && stats.ad / total > 0.3 && stats.ad / total < 0.7) list.push(["Dégâts mixtes", "L’adversaire ne peut pas investir dans une seule résistance."]);
  if (stats.early >= 2.6) list.push(["Début de partie", "Comp forte avant 15 minutes : chaque escarmouche précoce vous favorise."]);
  if (stats.late >= 2.6) list.push(["Fin de partie", "Comp qui devient injouable en fin de partie si elle reste à flot."]);
  return list;
}

function weaknessesOf(stats) {
  const t = stats.t;
  const list = [];
  if (t.eng < 2) list.push(["Pas d’engage fiable", "Vous ne pouvez pas forcer un combat : jouez autour de la vision, des catchs et des erreurs adverses."]);
  if (t.front < 3) list.push(["Frontline légère", "Personne pour encaisser : évitez les combats de face prolongés et restez derrière vos sorts de zone."]);
  const total = stats.ad + stats.ap;
  if (total >= 1.5 && stats.ad / total >= 0.7) list.push(["Dégâts très AD", "L’adversaire peut empiler l’armure : priorisez la pénétration et focus les cibles sans armure."]);
  if (total >= 1.5 && stats.ad / total <= 0.3) list.push(["Dégâts très AP", "L’adversaire peut empiler la résistance magique : visez les carries plutôt que les tanks."]);
  if (t.wave < 2) list.push(["Waveclear faible", "Les sièges adverses seront difficiles à défendre : ne prenez pas de retard sur les vagues."]);
  if (t.peel + t.util < 2 && t.carry >= 2) list.push(["Carry peu protégé", "Votre carry est vulnérable au dive : il doit se placer très en retrait."]);
  if (t.cc < 4) list.push(["Peu de contrôles", "Difficile d’attraper ou d’arrêter un adversaire mobile."]);
  if (stats.late <= 1.6 && stats.n >= 3) list.push(["Fin de partie faible", "La comp perd de la valeur avec le temps : il faut convertir chaque avance en tour ou objectif."]);
  if (stats.early <= 1.6 && stats.n >= 3) list.push(["Début de partie fragile", "Survivez aux 15 premières minutes : wards défensives, pas de combats inutiles."]);
  return list;
}

function renderLiveAnalysis(ctx) {
  const mine = state.mySide;
  const columns = ["blue", "red"].map((side) => {
    const stats = ctx.stats[side];
    const identity = identityOf(stats);
    const total = stats.ad + stats.ap;
    const adPct = total ? Math.round((stats.ad / total) * 100) : 50;
    const bars = BAR_TRAITS.map(([trait, label]) => {
      const value = stats.t[trait];
      return `<div class="stat-row"><span>${label}</span><span class="stat-track"><span style="width:${clamp(value / 9, 0, 1) * 100}%"></span></span></div>`;
    }).join("");
    const curve = [["Début", stats.early], ["Milieu", stats.mid], ["Fin", stats.late]].map(([label, value]) => `<span class="curve-chip level-${Math.round(value)}">${label}<strong>${stats.n ? "●".repeat(Math.round(value)) + "○".repeat(3 - Math.round(value)) : "—"}</strong></span>`).join("");
    return `<article class="live-team ${side}">
      <header><h3>${SIDES[side]}${side === mine ? " · vous" : ""}</h3><span class="identity-pill">${identity ? identity.name : "Composition à venir"}</span></header>
      <div class="damage-bar" title="Répartition des dégâts"><span class="ad" style="width:${adPct}%">${stats.n ? `AD ${adPct}%` : ""}</span><span class="ap" style="width:${100 - adPct}%">${stats.n ? `AP ${100 - adPct}%` : ""}</span></div>
      <div class="curve-row">${curve}</div>
      <div class="stat-grid">${bars}</div>
    </article>`;
  });

  const myStats = ctx.stats[mine];
  const needs = compositionNeeds(myStats);
  const enemyStats = ctx.stats[other(mine)];
  const threats = enemyStats.n ? strengthsOf(enemyStats).slice(0, 3) : [];
  const center = `<article class="live-center">
    <h3>À retenir</h3>
    <div class="live-block"><span class="live-label">Il manque à votre compo</span>${needs.length ? `<div class="chip-row">${needs.map((need) => `<span class="need-chip">${need}</span>`).join("")}</div>` : `<p class="muted">${myStats.n ? "Rien de critique : composition équilibrée." : "Commence la draft pour voir les besoins."}</p>`}</div>
    <div class="live-block"><span class="live-label">Points forts adverses</span>${threats.length ? `<ul class="threat-list">${threats.map(([title, text]) => `<li><strong>${title}</strong> — ${text}</li>`).join("")}</ul>` : `<p class="muted">En attente des picks adverses.</p>`}</div>
    <button class="ghost-button wide" type="button" data-action="open-plan">Ouvrir le plan de jeu détaillé →</button>
  </article>`;
  $("#live-analysis").innerHTML = columns[0] + center + columns[1];
}

/* ------------------------------------------------------------------ */
/* Plan de jeu détaillé                                                */
/* ------------------------------------------------------------------ */

function spikeText(champion) {
  const { early, mid, late } = champion.p;
  if (early >= 3 && late <= 1) return "niveaux 2-3 et premier objet ; perd de la valeur après 25 min";
  if (early >= 3) return "niveaux 2-3 et premier objet, puis reste solide";
  if (late >= 3 && early <= 1) return "3 objets et plus ; très faible avant 2 objets";
  if (late >= 3) return "2 à 3 objets ; montée en puissance régulière";
  if (mid >= 3) return "niveau 6 et 2 objets : le milieu de partie est son moment";
  return "niveau 6 puis chaque objet complété";
}

function fightRole(champion, stats) {
  const t = champion.p.t;
  const carry = carryOf(stats);
  if (t.front >= 2 && t.eng >= 2) return "Lancer le combat et absorber les dégâts : entre le premier, sur la cible la plus mal placée.";
  if (t.front >= 2) return "Frontline : tiens la ligne devant tes carries et zone les plongeurs adverses.";
  if (t.eng >= 2) return "Engager : garde ton sort d’engage pour une cible prioritaire ou plusieurs adversaires groupés.";
  if (t.peel >= 2 || t.util >= 2) return carry && carry.id !== champion.id ? `Protéger ${carry.name} : reste à côté de lui et garde tes sorts pour les plongeurs.` : "Protéger tes carries et renforcer l’équipe avec tes sorts utilitaires.";
  if (t.split >= 2 && t.dps + t.burst >= 2 && t.tf <= 1) return "Split-push en side ; rejoins (ou téléporte) uniquement pour les gros objectifs.";
  if (t.dive >= 2 || (t.burst >= 2 && t.mob >= 2)) return "Flanquer : attends que les contrôles adverses soient utilisés puis plonge sur leur carry.";
  if (t.poke >= 2) return "Poke avant le combat, puis reste à distance maximale et finis les cibles affaiblies.";
  if (t.carry >= 2 || t.dps >= 2) return "Carry : reste derrière ta frontline, frappe la cible la plus proche et ne t’avance jamais en premier.";
  return "Joue autour de tes contrôles et suis l’engage de ton équipe.";
}

function laneEdge(ctx, mine, theirs, roles) {
  const values = roles.map((role) => {
    const a = byId(ctx.lineup[mine][role]);
    const o = byId(ctx.lineup[theirs][role]);
    if (!a || !o) return null;
    return laneMatchup(a, o, role).score + (role === "support" ? (a.p.t.eng - o.p.t.eng) : 0);
  }).filter((value) => value !== null);
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

const prioLabel = (edge) => edge === null ? { label: "inconnue", cls: "neutral" } : edge >= 2 ? { label: "vous", cls: "good" } : edge <= -2 ? { label: "adversaire", cls: "bad" } : { label: "neutre", cls: "neutral" };

function itemAdvice(enemy) {
  if (!enemy.n) return [];
  const tips = [];
  const total = enemy.ad + enemy.ap;
  if (total && enemy.ad / total >= 0.65) tips.push("Dégâts adverses surtout physiques : les tanks et bruisers priorisent l’armure ; Sabots de ninja recommandés.");
  if (total && enemy.ap / total >= 0.65) tips.push("Dégâts adverses surtout magiques : la résistance magique rapporte plus que l’armure ; Chaussures de mercure intéressantes.");
  if (enemy.t.sus >= 5) tips.push("Beaucoup de soins en face : achetez un objet de Blessures graves tôt (premier ou deuxième objet).");
  if (enemy.t.front >= 6) tips.push("Frontline épaisse : les carries ont besoin de pénétration et d’objets anti-tank.");
  if (enemy.t.burst >= 7) tips.push("Burst élevé : un objet défensif (Sablier, Ange gardien, bouclier) sauve des combats entiers.");
  if (enemy.t.cc >= 8) tips.push("Contrôles en chaîne : la ténacité (Chaussures de mercure) ou un purge (Ceinture de Mercure) pour les carries.");
  if (enemy.t.poke >= 5) tips.push("Poke important : potions, sustain et objets de PV pour tenir les sièges.");
  return tips;
}

function phaseBlocks(ctx, mine, theirs) {
  const A = ctx.stats[mine];
  const E = ctx.stats[theirs];
  const ours = (role) => byId(ctx.lineup[mine][role]);
  const enemyAt = (role) => byId(ctx.lineup[theirs][role]);
  const jungler = ours("jungle");
  const enemyJungler = enemyAt("jungle");
  const prio = { top: laneEdge(ctx, mine, theirs, ["top"]), mid: laneEdge(ctx, mine, theirs, ["mid"]), bot: laneEdge(ctx, mine, theirs, ["adc", "support"]) };
  const identity = identityOf(A);
  const archetype = identity ? ARCHETYPES[identity.primary] : null;
  const earlyDiff = A.early - E.early;
  const lateDiff = A.late - E.late;
  const blocks = [];

  // Niveau 1
  const lvl1 = [];
  const supportEarly = (ours("support")?.p.early ?? 2) + (ours("mid")?.p.early ?? 2);
  const enemySupportEarly = (enemyAt("support")?.p.early ?? 2) + (enemyAt("mid")?.p.early ?? 2);
  if (earlyDiff >= 0.4 && supportEarly >= enemySupportEarly) {
    lvl1.push(`Votre niveau 1 est plus fort : un invade groupé (ou une ward profonde sur le buff adverse) est rentable${enemyJungler ? ` pour suivre le départ de ${enemyJungler.name}` : ""}.`);
  } else if (earlyDiff <= -0.4) {
    lvl1.push("Leur niveau 1 est plus fort : wards défensives sur vos buffs et entrées de jungle, pas de face-check avant 1:30.");
  } else {
    lvl1.push("Niveaux 1 équivalents : ward standard sur les entrées de jungle, aide au leash puis rejoins ta lane à temps.");
  }
  lvl1.push("Le support pose une ward en rivière ou dans la jungle adverse avant 1:30 pour repérer le côté de départ du jungler adverse.");
  blocks.push({ time: "0:00 – 1:30", title: "Niveau 1 & invade", goal: "Sortir du niveau 1 sans perte et récupérer l’info du départ adverse.", actions: lvl1 });

  // Premier clear
  const clear = [];
  const prioLanes = Object.entries(prio).filter(([, edge]) => edge !== null && edge >= 2).map(([lane]) => lane);
  const bestLane = prioLanes.sort((a, b) => prio[b] - prio[a])[0];
  const laneName = { top: "top", mid: "mid", bot: "bot" };
  if (jungler) {
    if (jungler.p.early >= 3) {
      clear.push(`${jungler.name} est fort tôt : cherche un gank niveau 3 ou un contre-jungle dès le premier clear${bestLane ? ` côté ${laneName[bestLane]}, où vous avez la priorité` : ""}.`);
    } else if (jungler.p.early <= 1) {
      clear.push(`${jungler.name} doit farmer : full clear propre, pas de gank forcé ; sois au premier recall avec ton niveau 4.`);
    } else {
      clear.push(`${jungler.name} : clear efficace puis gank ou scuttle selon l’état des vagues.`);
    }
    if (bestLane) clear.push(`Commence côté opposé à ${laneName[bestLane]} pour finir ton clear près de cette lane : gank ou scuttle (3:30) avec la priorité.`);
    else clear.push("Aucune lane n’a clairement la priorité : finis ton clear près de la lane la plus à même de bouger, ou en sécurité près de la scuttle.");
  } else {
    clear.push("Choisis un jungler pour obtenir un pathing précis.");
  }
  if (enemyJungler && enemyJungler.p.early >= 3 && (!jungler || jungler.p.early < 3)) clear.push(`${enemyJungler.name} va chercher l’action tôt : ward la rivière à 2:45, garde les vagues près de ta tour si ta lane est faible.`);
  const gankTargets = ROLE_IDS.filter((role) => role !== "jungle").map((role) => ({ role, a: ours(role), o: enemyAt(role) }))
    .filter(({ a, o }) => a && o && o.p.t.mob <= 1 && (a.p.t.cc >= 1 || (jungler?.p.t.cc ?? 0) >= 2));
  if (gankTargets.length) clear.push(`Cibles de gank idéales : ${gankTargets.map(({ o, role }) => `${o.name} (${roleLabel(role)})`).join(", ")} — peu de mobilité pour s’échapper.`);
  blocks.push({ time: "1:30 – 3:30", title: "Premier clear & scuttle", goal: "Prendre la première avance de jungle et le contrôle de la rivière.", actions: clear });

  // Premiers objectifs
  const objectives = [];
  const botPrio = prio.bot ?? 0;
  const topPrio = prio.top ?? 0;
  const midPrio = prio.mid ?? 0;
  if (botPrio + midPrio >= 2) objectives.push("Priorité bot + mid : jouez le premier dragon (5:00). Le mid se décale dès que la vague est poussée ; le support pose la vision 1 minute avant.");
  else if (botPrio + midPrio <= -2) objectives.push("L’adversaire a la priorité bot/mid : ne contestez pas le premier dragon à l’aveugle. Échangez en prenant les larves ou des plaques top.");
  else objectives.push("Premier dragon (5:00) disputé : ne l’engagez que si votre mid et votre bot ont poussé leur vague en premier.");
  if (topPrio >= 2) objectives.push("Priorité top : les larves du Néant sont pour vous ; le top et le jungler s’y retrouvent, le mid couvre la rivière.");
  else if (topPrio <= -2) objectives.push("Top en difficulté : laissez les larves si besoin et compensez côté dragon. Le top joue la sécurité et attend de l’aide.");
  else objectives.push("Larves du Néant : chaque larve accélère la destruction des tours, prenez-les dès que le top a la priorité.");
  if (earlyDiff >= 0.4) objectives.push("Votre comp est la plus forte tôt : forcez les escarmouches 2v2 et 3v3 autour de la rivière, c’est votre fenêtre.");
  if (earlyDiff <= -0.4) objectives.push("Leur comp est plus forte tôt : refusez les combats équitables, misez sur le farm et la vision défensive.");
  blocks.push({ time: "3:30 – 8:00", title: "Phase de lane & premiers objectifs", goal: "Transformer la priorité de lane en dragon, larves ou plaques.", actions: objectives });

  // Plaques et Héraut
  const mid = [];
  const snowball = ROLE_IDS.map((role) => ({ role, a: ours(role), edge: role === "adc" || role === "support" ? prio.bot : prio[role] }))
    .filter(({ a, edge }) => a && edge !== null && edge !== undefined && edge >= 2)
    .sort((x, y) => (y.a.p.t.carry + y.a.p.early) - (x.a.p.t.carry + x.a.p.early))[0];
  if (snowball) mid.push(`Jouez autour de ${snowball.a.name} : sa lane est favorable, le jungler et le mid y passent pour faire boule de neige.`);
  mid.push("Les plaques tombent à 14:00 : chaque recall adverse est une occasion d’en prendre une ou deux.");
  const roamer = [ours("mid"), ours("support")].filter(Boolean).find((c) => c.p.t.mob >= 2 || c.p.t.pick >= 2 || c.p.t.eng >= 2);
  if (roamer) mid.push(`${roamer.name} peut roam : pousse la vague puis va aider une lane latérale ou le jungler avant l’objectif.`);
  mid.push("Héraut : utilisez-le sur la lane où vous avez la priorité pour prendre la première tour et ouvrir la carte.");
  blocks.push({ time: "8:00 – 14:00", title: "Plaques, roams & Héraut", goal: "Prendre la première tour et ouvrir la carte.", actions: mid });

  // Milieu de partie
  const midgame = [];
  if (archetype) midgame.push(`${archetype.win}`);
  const splitter = [...A.list].filter((c) => c.p.t.split >= 2).sort((a, b) => b.p.t.split - a.p.t.split)[0];
  if (splitter && identity?.primary !== "engage") midgame.push(`${splitter.name} prend la lane latérale opposée à l’objectif suivant ; les quatre autres temporisent jusqu’à ce qu’au moins deux adversaires répondent.`);
  else if (splitter) midgame.push(`${splitter.name} peut garder la pression latérale entre deux objectifs, mais rejoint le groupe 45 secondes avant chaque dragon.`);
  midgame.push("Vision : posez les wards de contrôle 60 à 90 secondes avant chaque dragon et purgez celles de l’adversaire.");
  if (lateDiff >= 0.5) midgame.push("Votre comp scale mieux : pas de combat forcé à 50/50 ; échangez les objectifs et attendez vos pics d’objets.");
  else if (lateDiff <= -0.5) midgame.push("Leur comp scale mieux : c’est maintenant qu’il faut forcer, avant qu’ils n’atteignent 3 objets.");
  blocks.push({ time: "14:00 – 20:00", title: "Milieu de partie", goal: "Regrouper les avantages et contrôler la carte autour des dragons.", actions: midgame });

  // Baron
  const baron = [];
  baron.push("Baron (20:00) : ne le démarrez qu’après une élimination, un avantage numérique ou avec la vision complète de la zone.");
  if (A.t.poke >= 5) baron.push("Votre poke punit l’adversaire qui veut contester : prenez position devant la fosse et usez-le avant le combat.");
  if (A.t.eng >= 5) baron.push("Votre engage transforme leurs tentatives de vision en combats : attendez-les dans les couloirs autour du Baron.");
  if (A.t.dps + A.t.carry >= 8) baron.push("Votre DPS permet un Baron rapide : un « sneak Baron » est possible si le jungler adverse est visible ailleurs.");
  baron.push("Âme du dragon : à 3 dragons d’un côté, chaque dragon suivant vaut un Baron ; préparez la vision deux minutes avant.");
  blocks.push({ time: "20:00 – 30:00", title: "Baron & Âme", goal: "Convertir l’avance en Baron et en âme, ou empêcher l’adversaire de le faire.", actions: baron });

  // Fin de partie
  const late = [];
  if (lateDiff >= 0.5) late.push("La fin de partie vous appartient : défendez à la base si nécessaire, chaque minute vous rend plus forts.");
  else if (lateDiff <= -0.5) late.push("La fin de partie est dangereuse pour vous : jouez l’Ancien, les catchs et finissez dès qu’un combat est gagné.");
  else late.push("Fin de partie équilibrée : le prochain combat gagné décide probablement de la partie, ne prenez aucun risque inutile.");
  late.push("Dragon ancien et Baron : un seul combat perdu peut finir la partie ; ne posez jamais de vision seul.");
  late.push("Après un combat gagné : prenez Baron/Ancien OU poussez directement si 2 inhibiteurs sont ouverts et les respawns longs.");
  blocks.push({ time: "30:00 +", title: "Fin de partie", goal: "Ne plus perdre de combat décisif.", actions: late });
  return { blocks, prio };
}

function laneCard(ctx, mine, theirs, role) {
  const a = byId(ctx.lineup[mine][role]);
  const o = byId(ctx.lineup[theirs][role]);
  const A = ctx.stats[mine];
  const enemyJungler = byId(ctx.lineup[theirs].jungle);
  if (!a) return `<article class="lane-card empty"><header><span class="lane-role">${roleLabel(role)}</span></header><p class="muted">Pas encore de champion sur ce rôle.</p></article>`;
  const matchup = o ? laneMatchup(a, o, role) : null;
  const verdict = !matchup ? { label: "Adversaire inconnu", cls: "neutral" } : matchup.score >= 4 ? { label: "Favorable", cls: "good" } : matchup.score <= -4 ? { label: "Difficile", cls: "bad" } : { label: "Équilibré", cls: "neutral" };
  const t = a.p.t;
  const how = [];
  if (matchup && matchup.score >= 4) how.push("Joue agressif : prends la priorité de vague, punis chaque last-hit et force-le à reculer avant tes rotations.");
  else if (matchup && matchup.score <= -4) how.push("Joue la sécurité : farm près de ta tour si besoin, ne prends que des échanges courts quand ses sorts sont en recharge, et demande l’aide du jungler.");
  else if (matchup) how.push("Matchup serré : joue autour des niveaux clés (2, 3, 6) et des temps de recharge de ses sorts importants.");
  if (role === "jungle") {
    how.push(t.dive + t.pick >= 3 ? "Ganks fréquents : vise les lanes qui ont un contrôle pour suivre et un adversaire sans sort de fuite." : "Pathing optimisé : farm, scuttle et contre-ganks ; gank uniquement quand la vague et le contrôle sont favorables.");
    if (enemyJungler) how.push(enemyJungler.p.early > a.p.early ? `${enemyJungler.name} est plus fort tôt : évite le 1v1, joue en miroir de ses ganks et contre-gank avec ta lane la plus forte.` : `Tu es plus fort que ${enemyJungler.name} tôt : envahis sa jungle quand il se montre sur une lane opposée.`);
    how.push("Prévois tes objectifs : sois sur la zone 45 secondes avant le dragon avec la vague du mid et du bot déjà poussée.");
  } else if (role === "support") {
    how.push("Vision : ward la rivière à 2:45 (scuttle), puis contrôle la zone du dragon 1 minute avant chaque apparition.");
    if (t.eng >= 2) how.push("Cherche les engages au niveau 2 (première vague + 3 sbires de la deuxième) et quand l’ADC adverse s’avance pour un last-hit.");
    if (t.peel + t.util >= 3) how.push("Garde tes sorts défensifs pour l’engage adverse ; ne les utilise pas pour gagner un échange anodin.");
    how.push("Après le premier recall, accompagne le jungler pour poser la vision profonde si la vague bot est poussée.");
  } else if (role === "adc") {
    how.push("Priorise le farm : chaque sbire compte plus que n’importe quel échange douteux.");
    if (t.carry >= 2) how.push("Pics d’objets à respecter : ne force pas avant 2 objets, joue la sécurité et reste derrière ton support.");
    else how.push("Pression de lane : utilise ton avance pour prendre les plaques bot et ouvrir le dragon.");
  } else {
    if (t.poke >= 2) how.push("Harcèle avec tes compétences à distance avant de prendre la vague, pour garder la priorité.");
    if (t.burst >= 3) how.push("Cherche le kill au niveau 6 : combo complet quand l’adversaire passe sous la moitié de ses PV.");
    if (t.wave >= 2) how.push("Nettoie vite tes vagues pour arriver en premier en rivière sur chaque escarmouche.");
    if (t.sus >= 2) how.push("Ton sustain te permet de rester longtemps en lane : fais-le reculer et prive-le d’expérience.");
    if (t.split >= 2) how.push("À partir de 14 min, prends une lane latérale : il faut au moins deux adversaires pour t’arrêter.");
    if (role === "mid" && (t.mob >= 2 || t.pick >= 2)) how.push("Pousse ta vague puis roam vers le bot ou la rivière : ta mobilité te permet de revenir avant la vague suivante.");
    if (role === "top" && t.front >= 2) how.push("Tu es la frontline : garde la téléportation (si prise) pour les combats de dragon et de Héraut.");
  }
  const dangers = [];
  if (o) {
    if (o.p.t.burst >= 3) dangers.push(`Respecte le burst de ${o.name} : reste à plus de la moitié des PV et garde Flash.`);
    if (o.p.t.pick >= 2 || o.p.t.cc >= 2) dangers.push(`Esquive les contrôles de ${o.name} : ne reste pas aligné avec tes sbires.`);
    if (o.p.t.split >= 2) dangers.push(`${o.name} va vouloir splitter : ne le laisse jamais seul en side sans vision.`);
    if (o.p.late >= 3 && a.p.late < 3) dangers.push(`${o.name} devient très fort en fin de partie : fais-le jouer sous sa tour avant ses objets.`);
  }
  if (enemyJungler && role !== "jungle" && enemyJungler.p.t.dive + enemyJungler.p.t.pick >= 3) dangers.push(`Ganks de ${enemyJungler.name} : ward la rivière et suis son pathing (rouge ou bleu de départ).`);
  if (!dangers.length) dangers.push("Pas de menace majeure identifiée : reste attentif aux disparitions du jungler adverse.");
  const notes = matchup ? matchup.notes.map((note) => `<li class="${note.good ? "good" : "bad"}">${escapeHtml(note.text)}</li>`).join("") : "";
  return `<article class="lane-card">
    <header>
      <span class="lane-role">${roleLabel(role)}</span>
      <span class="lane-versus">${portrait(a)}<strong>${escapeHtml(a.name)}</strong><span class="vs-mark">vs</span>${o ? `${portrait(o)}<strong>${escapeHtml(o.name)}</strong>` : '<em class="muted">?</em>'}</span>
      <span class="verdict ${verdict.cls}">${verdict.label}</span>
    </header>
    ${notes ? `<ul class="matchup-notes">${notes}</ul>` : ""}
    <div class="lane-section"><h5>Comment jouer</h5><ul>${how.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul></div>
    <div class="lane-section"><h5>Pic de puissance</h5><p>${escapeHtml(a.name)} : ${spikeText(a)}.${o ? ` ${escapeHtml(o.name)} : ${spikeText(o)}.` : ""}</p></div>
    <div class="lane-section"><h5>Dangers</h5><ul>${dangers.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul></div>
    <div class="lane-section"><h5>En teamfight</h5><p>${escapeHtml(fightRole(a, A))}</p></div>
  </article>`;
}

function renderPlan(ctx) {
  const mine = state.mySide;
  const theirs = other(mine);
  const A = ctx.stats[mine];
  const E = ctx.stats[theirs];
  const container = $("#plan");
  if (!A.n) {
    container.innerHTML = `<div class="plan-empty"><h2>Plan de jeu</h2><p>Le plan se construit au fil de la draft. Choisis au moins un champion pour ton équipe (${SIDES[mine].toLocaleLowerCase("fr")}).</p><button class="primary-button" type="button" data-view="draft">Retour à la draft</button></div>`;
    return;
  }
  const idA = identityOf(A);
  const idE = identityOf(E);
  const archA = ARCHETYPES[idA.primary];
  const provisional = A.n < 5 || E.n < 5;

  // Verdict de style
  let styleVerdict = "Styles sans avantage naturel : la partie se jouera sur l’exécution, la vision et les timings.";
  if (idE) {
    const ourEdge = ARCHETYPE_EDGES[idA.primary]?.[idE.primary];
    const theirEdge = ARCHETYPE_EDGES[idE.primary]?.[idA.primary];
    if (ourEdge) styleVerdict = `Avantage de style : ${ourEdge}.`;
    else if (theirEdge) styleVerdict = `Attention, leur style contre le vôtre : ${theirEdge}. Évitez leur terrain de prédilection (${ARCHETYPES[idE.primary].terrain.toLocaleLowerCase("fr")}).`;
    else if (idA.primary === idE.primary) styleVerdict = "Même style de jeu des deux côtés : la comp la mieux exécutée et la plus en avance gagnera les combats.";
  }

  // Courbe de puissance
  const phases = [["Début", "early", "0–14 min"], ["Milieu", "mid", "14–25 min"], ["Fin", "late", "25 min +"]];
  const curveRows = phases.map(([label, key, time]) => {
    const ours = A[key];
    const theirsValue = E.n ? E[key] : null;
    const diff = theirsValue === null ? 0 : ours - theirsValue;
    const cls = diff >= 0.3 ? "good" : diff <= -0.3 ? "bad" : "neutral";
    return `<div class="curve-line ${cls}"><span class="curve-label">${label}<small>${time}</small></span><span class="curve-bars"><span class="bar mine" style="width:${(ours / 3) * 100}%"></span>${theirsValue === null ? "" : `<span class="bar theirs" style="width:${(theirsValue / 3) * 100}%"></span>`}</span><span class="curve-verdict">${theirsValue === null ? "—" : diff >= 0.3 ? "Avantage vous" : diff <= -0.3 ? "Avantage adverse" : "Équilibré"}</span></div>`;
  }).join("");
  const diffs = phases.map(([label, key]) => ({ label, diff: E.n ? A[key] - E[key] : 0 }));
  const bestWindow = [...diffs].sort((a, b) => b.diff - a.diff)[0];
  const windowText = !E.n ? "Ajoute les picks adverses pour comparer les courbes de puissance."
    : bestWindow.diff >= 0.3
      ? `Votre fenêtre de victoire : <strong>${bestWindow.label.toLocaleLowerCase("fr")} de partie</strong>. ${bestWindow.label === "Début" ? "Jouez agressif, prenez tours et dragons avant que leurs objets n’arrivent." : bestWindow.label === "Milieu" ? "Forcez les objectifs entre 14 et 25 minutes, quand vos pics d’objets tombent." : "Survivez au début et jouez la sécurité : la partie vous appartient après 25 minutes."}`
      : "Aucune fenêtre nettement favorable : jouez sur les erreurs adverses et les objectifs bien préparés.";

  const strengths = strengthsOf(A);
  const weaknesses = weaknessesOf(A);
  const enemyStrengths = E.n ? strengthsOf(E) : [];
  const enemyWeaknesses = E.n ? weaknessesOf(E) : [];
  const { blocks, prio } = phaseBlocks(ctx, mine, theirs);
  const items = itemAdvice(E);

  // Teamfight
  const engagers = A.list.filter((c) => c.p.t.eng >= 2);
  const ourCarry = carryOf(A);
  const enemyTargets = [...E.list].map((c) => ({ c, v: c.p.t.carry * 2 + c.p.t.dps + c.p.t.burst + c.p.late - c.p.t.front * 2 - c.p.t.mob * 0.5 })).sort((a, b) => b.v - a.v).slice(0, 2).map((x) => x.c);
  const enemyEngagers = E.list.filter((c) => c.p.t.eng >= 2 || c.p.t.dive >= 3);
  const fightSteps = [
    `Avant le combat : vision sur la zone, ${A.t.poke >= 4 ? "poke pour affaiblir l’adversaire, " : ""}attendez que les sorts clés adverses soient visibles.`,
    engagers.length ? `Engage : ${names(engagers)} lance${engagers.length > 1 ? "nt" : ""} le combat — idéalement sur ${enemyTargets[0] ? enemyTargets[0].name : "le carry adverse"} ou sur plusieurs adversaires groupés.` : "Pas d’engage : laissez l’adversaire entrer, contre-engagez sur le premier qui s’avance ou cherchez un catch isolé.",
    ourCarry ? `${ourCarry.name} est votre carry principal : ${A.t.peel + A.t.util >= 3 ? "vos supports restent à ses côtés." : "il doit se placer très en retrait, personne ne peut vraiment le protéger."}` : "",
    enemyTargets.length ? `Cibles prioritaires : ${names(enemyTargets)}.` : "",
    enemyEngagers.length ? `À surveiller : ${names(enemyEngagers.slice(0, 3))} — gardez Flash et vos sorts de protection pour leurs entrées.` : "",
    `Terrain idéal : ${archA.terrain}`,
  ].filter(Boolean);

  // Clés de la victoire
  const keys = [
    archA.win,
    bestWindow && E.n && bestWindow.diff >= 0.3 ? `Exploitez votre fenêtre de ${bestWindow.label.toLocaleLowerCase("fr")} de partie.` : "Ne forcez pas sans avantage de vision ou de nombres.",
    weaknesses[0] ? `Compensez votre faiblesse : ${weaknesses[0][0].toLocaleLowerCase("fr")}. ${weaknesses[0][1]}` : "Restez disciplinés : votre compo n’a pas de faiblesse majeure.",
    enemyWeaknesses[0] ? `Exploitez leur faiblesse : ${enemyWeaknesses[0][0].toLocaleLowerCase("fr")}.` : null,
    ourCarry ? `Gardez ${ourCarry.name} en vie et nourri : c’est lui qui gagne les combats.` : null,
  ].filter(Boolean);

  const listItems = (list) => list.map(([title, text]) => `<li><strong>${title}</strong><span>${text}</span></li>`).join("");
  const prioChips = [["Top", prio.top], ["Mid", prio.mid], ["Bot", prio.bot]].map(([label, edge]) => {
    const value = prioLabel(edge);
    return `<span class="prio-chip ${value.cls}">${label} : ${value.label}</span>`;
  }).join("");

  container.innerHTML = `
    <section class="plan-hero ${mine}">
      <div>
        <p class="eyebrow">PLAN DE JEU${provisional ? " · PROVISOIRE" : ""}</p>
        <h1>${idA.name}${idE ? ` <span class="vs-mark">vs</span> ${idE.name}` : ""}</h1>
        <p class="hero-copy">${archA.win}</p>
        <p class="hero-verdict">${styleVerdict}</p>
      </div>
      <div class="hero-teams">
        <div class="hero-team ${mine}">${A.list.map((c) => portrait(c)).join("")}</div>
        <div class="hero-team ${theirs}">${E.list.map((c) => portrait(c)).join("")}</div>
      </div>
    </section>

    <nav class="plan-nav" aria-label="Sections du plan">
      <a href="#plan-keys">Clés</a><a href="#plan-curve">Puissance</a><a href="#plan-sw">Forces & faiblesses</a><a href="#plan-timeline">Timings</a><a href="#plan-lanes">Lanes</a><a href="#plan-fight">Teamfights</a><a href="#plan-items">Objets</a>
    </nav>

    <section class="plan-section" id="plan-keys">
      <h2>Les clés de la victoire</h2>
      <ol class="keys-list">${keys.map((key) => `<li>${key}</li>`).join("")}</ol>
    </section>

    <section class="plan-section" id="plan-curve">
      <h2>Courbe de puissance</h2>
      <div class="curve-legend"><span class="legend mine">Vous</span><span class="legend theirs">Adversaire</span></div>
      <div class="curve-chart">${curveRows}</div>
      <p class="callout">${windowText}</p>
      <div class="prio-row"><span class="muted">Priorité de lane estimée :</span>${prioChips}</div>
    </section>

    <section class="plan-section two-col" id="plan-sw">
      <div><h2>Vos forces</h2><ul class="sw-list good">${strengths.length ? listItems(strengths) : "<li><span>Aucune force dominante pour l’instant.</span></li>"}</ul>
      <h2>Vos faiblesses</h2><ul class="sw-list bad">${weaknesses.length ? listItems(weaknesses) : "<li><span>Aucune faiblesse majeure détectée.</span></li>"}</ul></div>
      <div><h2>Menaces adverses</h2><ul class="sw-list bad">${enemyStrengths.length ? listItems(enemyStrengths) : "<li><span>En attente des picks adverses.</span></li>"}</ul>
      <h2>Failles à exploiter</h2><ul class="sw-list good">${enemyWeaknesses.length ? listItems(enemyWeaknesses) : "<li><span>Aucune faille évidente.</span></li>"}</ul></div>
    </section>

    <section class="plan-section two-col">
      <div><h2>Comment jouer votre comp</h2><ul class="bullet-list">${archA.play.map((item) => `<li>${item}</li>`).join("")}</ul></div>
      <div><h2>À éviter</h2><ul class="bullet-list warn">${archA.avoid.map((item) => `<li>${item}</li>`).join("")}</ul></div>
    </section>

    <section class="plan-section" id="plan-timeline">
      <h2>Timings & déroulé de la partie</h2>
      <ol class="timeline">${blocks.map((block) => `<li class="timeline-item"><div class="timeline-time">${block.time}</div><div class="timeline-body"><h3>${block.title}</h3><p class="timeline-goal">${block.goal}</p><ul>${block.actions.map((action) => `<li>${escapeHtml(action)}</li>`).join("")}</ul></div></li>`).join("")}</ol>
      <p class="footnote">Horaires indicatifs (dragon 5:00, plaques jusqu’à 14:00, Baron 20:00) : vérifie les éventuels changements du patch ${DATA.patch}.</p>
    </section>

    <section class="plan-section" id="plan-lanes">
      <h2>Plan lane par lane</h2>
      <div class="lane-grid">${ROLE_IDS.map((role) => laneCard(ctx, mine, theirs, role)).join("")}</div>
    </section>

    <section class="plan-section" id="plan-fight">
      <h2>Plan de teamfight</h2>
      <ol class="fight-steps">${fightSteps.map((step) => `<li>${escapeHtml(step)}</li>`).join("")}</ol>
    </section>

    <section class="plan-section" id="plan-items">
      <h2>Adaptations d’objets</h2>
      ${items.length ? `<ul class="bullet-list">${items.map((item) => `<li>${item}</li>`).join("")}</ul>` : '<p class="muted">Ajoute les picks adverses pour obtenir des conseils d’objets.</p>'}
    </section>

    <p class="footnote">Analyse heuristique fondée sur les profils des champions et les taux de pick (${escapeHtml(DATA.source)}, patch ${DATA.patch}). Ce n’est pas une statistique de victoire : adapte-la aux runes, aux objets et au niveau des joueurs.</p>`;
}

/* ------------------------------------------------------------------ */
/* Série Fearless                                                      */
/* ------------------------------------------------------------------ */

function renderFearless(ctx) {
  const bar = $("#fearless-bar");
  bar.hidden = !state.fearless;
  if (!state.fearless) return;
  const locked = state.series.flatMap((game, index) => [...game.blue, ...game.red].map((id) => ({ id, game: index + 1 })));
  const chips = locked.map(({ id, game }) => {
    const champion = byId(id);
    return champion ? `<span class="fearless-chip" title="${escapeHtml(champion.name)} · joué en partie ${game}">${portrait(champion)}</span>` : "";
  }).join("");
  bar.innerHTML = `<div class="fearless-info"><strong>Série Fearless · Partie ${state.series.length + 1}</strong><span>${locked.length ? `${locked.length} champions déjà joués sont indisponibles pour les deux équipes.` : "Les champions joués dans cette partie seront bloqués pour la suite de la série."}</span></div>
    <div class="fearless-chips">${chips}</div>
    <div class="fearless-actions"><button class="primary-button small" type="button" data-action="next-game"${ctx.done ? "" : " disabled title=\"Termine la draft pour passer à la partie suivante\""}>Partie suivante</button><button class="ghost-button small" type="button" data-action="reset-series"${state.series.length ? "" : " disabled"}>Nouvelle série</button></div>`;
}

/* ------------------------------------------------------------------ */
/* Rendu global                                                        */
/* ------------------------------------------------------------------ */

let lastCtx = null;

function render() {
  const ctx = makeContext();
  lastCtx = ctx;
  const results = evaluateAll(ctx);
  renderSettings();
  renderFearless(ctx);
  renderBans(ctx);
  renderPicks(ctx);
  renderTurn(ctx);
  if (state.view === "draft") {
    renderSuggestions(ctx, results);
    renderFilters();
    renderGrid(ctx, results);
    renderLiveAnalysis(ctx);
  } else {
    renderPlan(ctx);
  }
  $("#plan-dot").hidden = !ctx.done;
  saveState();
}

function renderGridOnly() {
  const ctx = lastCtx || makeContext();
  renderGrid(ctx, evaluateAll(ctx));
}

/* ------------------------------------------------------------------ */
/* Actions                                                             */
/* ------------------------------------------------------------------ */

let toastTimer = null;
function toast(message) {
  const element = $("#toast");
  element.textContent = message;
  element.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { element.hidden = true; }, 2400);
}

function clearSearch() {
  query = "";
  $("#champion-search").value = "";
}

function lockIn(id, forcedRole) {
  const ctx = makeContext();
  if (!ctx.current) return;
  const champion = byId(id);
  if (!champion) return;
  if (ctx.unavailable.has(id)) {
    toast(`${champion.name} n’est pas disponible.`);
    return;
  }
  const { side, type } = ctx.current;
  state.actions.push({ side, type, id });
  if (type === "pick") {
    const role = forcedRole || (state.roleFilter !== "all" ? state.roleFilter : null);
    if (role && openRoles(ctx, side).includes(role)) state.roleOverrides[side][id] = role;
  }
  state.roleFilter = "all";
  clearSearch();
  render();
  if (makeContext().done) toast("Draft terminée : le plan de jeu est prêt.");
}

function skipBan() {
  const ctx = makeContext();
  if (ctx.current?.type !== "ban") return;
  state.actions.push({ side: ctx.current.side, type: "ban", id: null });
  render();
}

function undo() {
  const action = state.actions.pop();
  if (!action) return;
  if (action.type === "pick" && action.id) delete state.roleOverrides[action.side][action.id];
  render();
}

function resetDraft() {
  state.actions = [];
  state.roleOverrides = { blue: {}, red: {} };
  state.roleFilter = "all";
  state.view = "draft";
  clearSearch();
  render();
}

function changeRole(side, id, role) {
  const ctx = makeContext();
  const previous = ctx.assignment[side][id];
  if (!previous || previous === role) return;
  const occupant = ctx.lineup[side][role];
  const overrides = state.roleOverrides[side];
  // Fige la répartition actuelle puis échange les deux champions.
  Object.entries(ctx.assignment[side]).forEach(([championId, championRole]) => { overrides[championId] = championRole; });
  overrides[id] = role;
  if (occupant) overrides[occupant] = previous;
  render();
}

function nextGame() {
  const ctx = makeContext();
  if (!ctx.done) return;
  state.series.push({ blue: [...ctx.picks.blue], red: [...ctx.picks.red] });
  state.actions = [];
  state.roleOverrides = { blue: {}, red: {} };
  state.view = "draft";
  clearSearch();
  render();
  toast(`Partie ${state.series.length + 1} : ${state.series.length * 10} champions bloqués par le Fearless.`);
}

function setView(view) {
  state.view = view;
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/* ------------------------------------------------------------------ */
/* Événements                                                          */
/* ------------------------------------------------------------------ */

document.addEventListener("click", (event) => {
  const pick = event.target.closest("[data-pick]");
  if (pick && !pick.disabled) { lockIn(pick.dataset.pick, pick.dataset.pickRole); return; }
  const action = event.target.closest("[data-action]");
  if (action && !action.disabled) {
    if (action.dataset.action === "open-plan") setView("plan");
    if (action.dataset.action === "next-game") nextGame();
    if (action.dataset.action === "reset-series" && confirm("Réinitialiser la série Fearless ? Les champions bloqués redeviendront disponibles.")) { state.series = []; render(); }
    return;
  }
  const view = event.target.closest("[data-view]");
  if (view) { setView(view.dataset.view); return; }
  const filter = event.target.closest("[data-filter]");
  if (filter) { state.roleFilter = filter.dataset.filter; render(); return; }
  const side = event.target.closest("[data-side-choice]");
  if (side) { state.mySide = side.dataset.sideChoice; render(); return; }
  const order = event.target.closest("[data-order-choice]");
  if (order && order.dataset.orderChoice !== state.order) {
    if (state.actions.length && !confirm("Changer l’ordre de draft efface la draft en cours. Continuer ?")) return;
    state.order = order.dataset.orderChoice;
    resetDraft();
  }
});

document.addEventListener("change", (event) => {
  const select = event.target.closest("[data-role-select]");
  if (select) changeRole(select.dataset.side, select.dataset.id, select.value);
});

$("#fearless-toggle").addEventListener("change", (event) => {
  state.fearless = event.target.checked;
  render();
  if (state.fearless) toast("Fearless activé : les champions joués seront bloqués pour les parties suivantes.");
});
$("#skip-button").addEventListener("click", skipBan);
$("#undo-button").addEventListener("click", undo);
$("#sort-button").addEventListener("click", () => { state.sort = state.sort === "score" ? "az" : "score"; render(); });
$("#reset-button").addEventListener("click", () => {
  if (state.actions.length && !confirm("Effacer la draft en cours ?")) return;
  resetDraft();
});

const search = $("#champion-search");
search.addEventListener("input", () => { query = search.value.trim(); renderGridOnly(); });
search.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    if (gridOrder[0]) lockIn(gridOrder[0]);
  }
  if (event.key === "Escape") { clearSearch(); renderGridOnly(); search.blur(); }
});

document.addEventListener("keydown", (event) => {
  const tag = document.activeElement?.tagName;
  const typing = tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA";
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z" && !typing) {
    event.preventDefault();
    undo();
    return;
  }
  if (typing || event.ctrlKey || event.metaKey || event.altKey || state.view !== "draft") return;
  if (event.key.length === 1 && /[\p{L}\d]/u.test(event.key)) search.focus();
  if (event.key === "/") { event.preventDefault(); search.focus(); }
});

// Portrait indisponible : on affiche l'initiale à la place.
document.addEventListener("error", (event) => {
  const image = event.target;
  if (image instanceof HTMLImageElement) image.classList.add("img-broken");
}, true);

const themeToggle = $("#theme-toggle");
const themeColor = document.querySelector('meta[name="theme-color"]');
function applyTheme(theme) {
  const isDark = theme === "dark";
  document.documentElement.dataset.theme = theme;
  themeToggle.setAttribute("aria-label", isDark ? "Passer au thème clair" : "Passer au thème sombre");
  themeColor.content = isDark ? "#0b0b10" : "#f3f2ee";
}
applyTheme(localStorage.getItem("soryna-theme") === "light" ? "light" : "dark");
themeToggle.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  localStorage.setItem("soryna-theme", next);
  applyTheme(next);
});

$("#data-source").textContent = `Données : ${DATA.source} · patch ${DATA.patch}`;
render();

/* ------------------------------------------------------------------ */
/* Installation                                                        */
/* ------------------------------------------------------------------ */

const installButton = $("#install-button");
const installStatus = $("#install-status");
const isInstalled = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
const isElectron = window.location.protocol === "file:" && window.navigator.userAgent.includes("Electron");
const isWindows = /Windows/i.test(window.navigator.userAgent) || /^Win/i.test(window.navigator.platform);

function showInstallStatus(message) {
  installStatus.textContent = message;
  installStatus.hidden = false;
  setTimeout(() => { installStatus.hidden = true; }, 6000);
}

if (isInstalled || isElectron) {
  installButton.hidden = true;
} else {
  if ("serviceWorker" in navigator && window.isSecureContext && window.location.protocol !== "file:") {
    navigator.serviceWorker.register("./service-worker.js").catch((error) => {
      console.error("Impossible d’activer le cache hors ligne :", error);
    });
  }

  installButton.addEventListener("click", async (event) => {
    if (!deferredInstallPrompt && isWindows) return;
    if (!window.isSecureContext || window.location.protocol === "file:") {
      event.preventDefault();
      showInstallStatus("Pour installer Soryna sur le bureau, ouvre le site avec une adresse HTTPS.");
      return;
    }
    if (!deferredInstallPrompt) {
      event.preventDefault();
      const userAgent = window.navigator.userAgent;
      if (/Firefox\//i.test(userAgent) && !/Android/i.test(userAgent)) showInstallStatus("Firefox ne permet pas l’installation directe des PWA. L’installateur proposé est pour Windows.");
      else if (/iPhone|iPad|iPod/i.test(userAgent)) showInstallStatus("Dans Safari, touche Partager puis « Sur l’écran d’accueil ».");
      else if (/Safari\//i.test(userAgent) && !/Chrome|Chromium|Edg\//i.test(userAgent)) showInstallStatus("Dans Safari sur Mac, choisis Fichier puis « Ajouter au Dock ».");
      else showInstallStatus("L’installation directe n’est pas disponible dans ce navigateur. Essaie Chrome ou Edge.");
      return;
    }
    event.preventDefault();
    const installPrompt = deferredInstallPrompt;
    deferredInstallPrompt = null;
    try {
      await installPrompt.prompt();
      const { outcome } = await installPrompt.userChoice;
      showInstallStatus(outcome === "accepted" ? "Installation acceptée." : "Installation annulée.");
    } catch (error) {
      console.error("Impossible de démarrer l’installation :", error);
      showInstallStatus("Impossible de démarrer l’installation directe. Recharge la page et réessaie.");
    }
  });

  window.addEventListener("appinstalled", () => { installButton.hidden = true; });
}
