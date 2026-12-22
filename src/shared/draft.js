// Moteur de draft : champions, ordre officiel des picks et bans, séries Bo1/Bo3/Bo5, fearless,
// attribution des rôles. Aucune dépendance à l'interface : utilisé par l'appli et par les tests.
(function (root) {
  const RAW = typeof module !== 'undefined' && module.exports ? require('./champions') : root.SD_RAW;
  const META = typeof module !== 'undefined' && module.exports ? require('./meta') : root.SD_META;

  const ROLES = ['top', 'jungle', 'mid', 'adc', 'support'];
  const ROLE_LABEL = { top: 'Top', jungle: 'Jungle', mid: 'Mid', adc: 'ADC', support: 'Support' };
  const SIDE_LABEL = { blue: 'Bleu', red: 'Rouge' };
  const other = (side) => (side === 'blue' ? 'red' : 'blue');

  // ───────── Champions ─────────
  const words = (s) => String(s || '').split(/[\s·]+/).filter(Boolean);
  const setOf = (s) => new Set(words(s));
  const BLIND = setOf(META.blindSafe);
  const COUNTER_ONLY = setOf(META.counterOnly);

  function parseTiers(text) {
    const out = {};
    const parts = String(text).split('·').map((x) => x.trim()).filter(Boolean);
    for (const p of parts) {
      const m = p.match(/^([A-Za-z]+)\s+(\d+)$/);
      if (m) out[m[1]] = Number(m[2]);
    }
    return out;
  }
  const TIERS = Object.fromEntries(ROLES.map((r) => [r, parseTiers(META.tiers[r])]));

  function parseProfile(p) {
    const [dmg, curve, ...rest] = words(p);
    const traits = {};
    let ranged = false;
    for (const t of rest) {
      if (t === 'rng') ranged = true;
      else {
        const m = t.match(/^([a-z]+)(\d)$/);
        if (m) traits[m[1]] = Number(m[2]);
      }
    }
    return { dmg, curve: String(curve).split('').map(Number), traits, ranged };
  }

  const CHAMPS = {};
  for (const [id, name, classes, rates, profile] of RAW) {
    const solo = Object.fromEntries(ROLES.map((r, i) => [r, rates[i] || 0]));
    const pr = parseProfile(profile);
    const prio = {};
    for (const r of ROLES) {
      const pro = TIERS[r][id];
      // Hors liste pro : estimation depuis la Solo/Duo, plafonnée pour rester derrière les picks pro.
      const fromSolo = solo[r] >= 0.5 ? Math.min(44, 16 + solo[r] * 3) : 0;
      prio[r] = pro != null ? pro : Math.round(fromSolo);
    }
    CHAMPS[id] = {
      id, name, classes: classes.split('/'), solo, prio, ...pr,
      blind: BLIND.has(id), counterOnly: COUNTER_ONLY.has(id),
      tip: (META.tips && META.tips[id]) || '',
    };
  }
  const LIST = Object.values(CHAMPS).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const champ = (id) => CHAMPS[id] || null;
  const trait = (c, t) => (c && c.traits[t]) || 0;
  const bestRole = (c) => ROLES.reduce((b, r) => (c.prio[r] > c.prio[b] ? r : b), ROLES[0]);
  const proRoles = (c, min = 60) => ROLES.filter((r) => c.prio[r] >= min);
  const topPrio = (c) => Math.max(...ROLES.map((r) => c.prio[r]));

  // Synergies et contres
  const PAIRS = new Map();
  for (const w of words(META.pairs)) {
    const [a, b] = w.split('+');
    if (!a || !b) continue;
    PAIRS.set(`${a}+${b}`, true);
    PAIRS.set(`${b}+${a}`, true);
  }
  const pairs = (a, b) => PAIRS.has(`${a}+${b}`);
  const COUNTERS = {};
  for (const line of String(META.counters).split('\n')) {
    const m = line.trim().match(/^([A-Za-z]+)>(.+)$/);
    if (!m) continue;
    COUNTERS[m[1]] = new Set(words(m[2]));
  }
  /** true si a est connu pour être fort contre b. */
  const counters = (a, b) => !!(COUNTERS[a] && COUNTERS[a].has(b));

  // ───────── Ordre officiel de la draft (tournoi) ─────────
  // Bans 1 : B R B R B R · Picks 1 : B R R B B R · Bans 2 : R B R B · Picks 2 : R B B R
  const ORDER = [
    ['blue', 'ban', 1], ['red', 'ban', 1], ['blue', 'ban', 1], ['red', 'ban', 1], ['blue', 'ban', 1], ['red', 'ban', 1],
    ['blue', 'pick', 1], ['red', 'pick', 1], ['red', 'pick', 1], ['blue', 'pick', 1], ['blue', 'pick', 1], ['red', 'pick', 1],
    ['red', 'ban', 2], ['blue', 'ban', 2], ['red', 'ban', 2], ['blue', 'ban', 2],
    ['red', 'pick', 2], ['blue', 'pick', 2], ['blue', 'pick', 2], ['red', 'pick', 2],
  ].map(([side, type, phase], i, all) => {
    const n = all.slice(0, i + 1).filter((s) => s[0] === side && s[1] === type).length;
    const label = `${type === 'ban' ? 'Ban' : 'Pick'} ${n} ${SIDE_LABEL[side]}`;
    return { i, side, type, phase, n, label, code: `${side === 'blue' ? 'B' : 'R'}${n}` };
  });

  // ───────── Série ─────────
  const WINS_NEEDED = { 1: 1, 3: 2, 5: 3 };

  function newGame(side) {
    return { mySide: side, step: 0, bans: { blue: [], red: [] }, picks: { blue: [], red: [] }, roles: { blue: {}, red: {} }, history: [], winner: null };
  }

  function createSeries(opts = {}) {
    const bo = [1, 3, 5].includes(Number(opts.bo)) ? Number(opts.bo) : 1;
    return {
      bo,
      fearless: bo > 1 && !!opts.fearless,
      ai: opts.ai !== false,
      names: { me: opts.myName || 'Mon équipe', them: opts.theirName || 'Adversaire' },
      games: [newGame(opts.side === 'red' ? 'red' : 'blue')],
    };
  }

  const currentGame = (series) => series.games[series.games.length - 1];
  const stepOf = (game) => ORDER[game.step] || null;
  const isDone = (game) => game.step >= ORDER.length;

  function score(series) {
    let me = 0;
    let them = 0;
    for (const g of series.games) {
      if (g.winner === 'me') me++;
      else if (g.winner === 'them') them++;
    }
    return { me, them };
  }
  function seriesOver(series) {
    const s = score(series);
    const need = WINS_NEEDED[series.bo];
    return s.me >= need || s.them >= need;
  }

  /** Champions joués dans les parties précédentes de la série (bloqués pour les deux équipes en fearless). */
  function fearlessLocked(series) {
    const out = new Map();
    if (!series.fearless) return out;
    series.games.slice(0, -1).forEach((g, gi) => {
      for (const side of ['blue', 'red']) for (const id of g.picks[side]) if (id) out.set(id, gi + 1);
    });
    return out;
  }

  /** Raison pour laquelle un champion n'est pas disponible, ou null. */
  function unavailableReason(series, game, id) {
    for (const side of ['blue', 'red']) {
      if (game.bans[side].includes(id)) return 'Banni';
      if (game.picks[side].includes(id)) return 'Choisi';
    }
    const lock = fearlessLocked(series).get(id);
    if (lock) return `Fearless (partie ${lock})`;
    return null;
  }
  const available = (series, game) => LIST.filter((c) => !unavailableReason(series, game, c.id));

  function act(series, id) {
    const game = currentGame(series);
    const step = stepOf(game);
    if (!step) throw new Error('La draft est terminée.');
    if (id !== null) {
      if (!CHAMPS[id]) throw new Error(`Champion inconnu : ${id}`);
      const why = unavailableReason(series, game, id);
      if (why) throw new Error(`${CHAMPS[id].name} n'est pas disponible (${why.toLowerCase()}).`);
    } else if (step.type === 'pick') throw new Error('Un pick ne peut pas être passé.');
    (step.type === 'ban' ? game.bans : game.picks)[step.side].push(id);
    game.history.push(step.i);
    game.step++;
    return step;
  }

  function undo(series) {
    const game = currentGame(series);
    if (!game.step) return null;
    game.step--;
    const step = ORDER[game.step];
    const arr = (step.type === 'ban' ? game.bans : game.picks)[step.side];
    const id = arr.pop();
    if (step.type === 'pick') delete game.roles[step.side][id];
    game.history.pop();
    return { step, id };
  }

  /** Ferme la partie en cours et en ouvre une nouvelle (le perdant choisit son côté en pro). */
  function nextGame(series, winner, side) {
    const game = currentGame(series);
    if (!isDone(game)) throw new Error("La draft n'est pas terminée.");
    game.winner = winner === 'me' || winner === 'them' ? winner : null;
    if (seriesOver(series) || series.games.length >= series.bo) return null;
    const g = newGame(side === 'red' ? 'red' : 'blue');
    series.games.push(g);
    return g;
  }

  // ───────── Attribution des rôles ─────────
  function permutations(arr, k) {
    if (k === 0) return [[]];
    const out = [];
    arr.forEach((x, i) => {
      for (const rest of permutations([...arr.slice(0, i), ...arr.slice(i + 1)], k - 1)) out.push([x, ...rest]);
    });
    return out;
  }
  const fit = (c, r) => {
    const p = c.prio[r];
    return p >= 60 ? p : p >= 30 ? p - 15 : p > 0 ? p - 40 : -80;
  };

  /**
   * Meilleure répartition des champions sur les rôles (somme des priorités pro).
   * fixed : { champId: rôle } imposés par l'utilisateur.
   * Renvoie { byChamp: {id: rôle}, byRole: {rôle: id}, open: [rôles libres], total }.
   */
  function assignRoles(ids, fixed = {}) {
    const list = ids.filter((id) => id && CHAMPS[id]);
    const locked = {};
    const usedRoles = new Set();
    for (const id of list) {
      const r = fixed[id];
      if (r && ROLES.includes(r) && !usedRoles.has(r)) {
        locked[id] = r;
        usedRoles.add(r);
      }
    }
    const free = list.filter((id) => !locked[id]);
    const freeRoles = ROLES.filter((r) => !usedRoles.has(r));
    let best = null;
    for (const perm of permutations(freeRoles, free.length)) {
      let total = 0;
      perm.forEach((r, i) => (total += fit(CHAMPS[free[i]], r)));
      if (!best || total > best.total) best = { perm, total };
    }
    const byChamp = { ...locked };
    if (best) best.perm.forEach((r, i) => (byChamp[free[i]] = r));
    const byRole = {};
    for (const [id, r] of Object.entries(byChamp)) byRole[r] = id;
    let total = best ? best.total : 0;
    for (const [id, r] of Object.entries(locked)) total += fit(CHAMPS[id], r);
    return { byChamp, byRole, open: ROLES.filter((r) => !byRole[r]), total };
  }

  const teamRoles = (game, side) => assignRoles(game.picks[side], game.roles[side]);

  function setRole(game, side, id, role) {
    const cur = teamRoles(game, side);
    const fixed = { ...game.roles[side] };
    const holder = cur.byRole[role];
    const prev = cur.byChamp[id];
    fixed[id] = role;
    // On échange avec le champion qui occupait ce rôle.
    if (holder && holder !== id && prev) fixed[holder] = prev;
    game.roles[side] = fixed;
  }

  /** Nombre de picks restant à une équipe après l'étape courante (incluse). */
  function picksLeft(game, side, fromStep = game.step) {
    return ORDER.slice(fromStep).filter((s) => s.side === side && s.type === 'pick').length;
  }

  // ───────── Hasard reproductible (IA) ─────────
  function rng(seed) {
    let s = seed >>> 0 || 1;
    return () => {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return ((s >>> 0) % 100000) / 100000;
    };
  }

  const D = {
    ROLES, ROLE_LABEL, SIDE_LABEL, ORDER, WINS_NEEDED, META, CHAMPS, LIST,
    other, champ, trait, bestRole, proRoles, topPrio, pairs, counters,
    createSeries, newGame, currentGame, stepOf, isDone, score, seriesOver, fearlessLocked,
    unavailableReason, available, act, undo, nextGame, assignRoles, teamRoles, setRole, picksLeft, rng,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = D;
  else root.SD = D;
})(this);
