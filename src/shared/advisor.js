// Conseiller de draft : note chaque champion disponible pour l'étape en cours (pick ou ban),
// comme le ferait un staff pro, et explique pourquoi.
(function (root) {
  const D = typeof module !== 'undefined' && module.exports ? require('./draft') : root.SD;
  const { ROLES, ROLE_LABEL, champ, trait, pairs, counters } = D;

  const TRAITS = ['eng', 'pick', 'poke', 'peel', 'tf', 'split', 'front', 'dive', 'mob', 'cc', 'wave', 'sus', 'anti', 'burst', 'dps', 'carry', 'util'];

  /** Profil cumulé d'une équipe. */
  function profile(ids) {
    const cs = ids.map(champ).filter(Boolean);
    const t = Object.fromEntries(TRAITS.map((k) => [k, 0]));
    let ad = 0;
    let ap = 0;
    let ranged = 0;
    const curve = [0, 0, 0];
    for (const c of cs) {
      for (const k of TRAITS) t[k] += trait(c, k);
      if (c.dmg === 'AD') ad++;
      else if (c.dmg === 'AP') ap++;
      else {
        ad += 0.5;
        ap += 0.5;
      }
      if (c.ranged) ranged++;
      c.curve.forEach((v, i) => (curve[i] += v));
    }
    const n = cs.length || 1;
    return { n: cs.length, t, ad, ap, ranged, curve: curve.map((v) => v / n), champs: cs };
  }

  // Archétypes de composition : ce que l'équipe cherche à faire.
  const ARCH = {
    engage: { label: 'Engage et teamfight', f: (p) => p.t.eng * 1.2 + p.t.tf + p.t.cc * 0.5 + p.t.front * 0.4 },
    pick: { label: 'Prise de cible', f: (p) => p.t.pick * 1.3 + p.t.burst * 0.7 + p.t.mob * 0.4 },
    poke: { label: 'Poke et siège', f: (p) => p.t.poke * 1.4 + p.t.wave * 0.6 + p.ranged * 0.5 },
    protect: { label: 'Protéger le carry', f: (p) => p.t.peel * 1.2 + p.t.util * 0.8 + Math.max(0, ...p.champs.map((c) => trait(c, 'carry') + trait(c, 'dps'))) * 0.8 },
    dive: { label: 'Plongée', f: (p) => p.t.dive * 1.3 + p.t.mob * 0.5 + p.t.burst * 0.4 },
    split: { label: 'Split-push', f: (p) => p.t.split * 1.5 + p.t.wave * 0.3 + p.t.mob * 0.2 },
  };
  // Moyennes observées sur 400 compositions simulées : chaque archétype est comparé à sa propre moyenne.
  const NORM = { engage: 17, protect: 5.5, dive: 6.5, pick: 6.5, poke: 5, split: 3 };
  // Un archétype n'est retenu que si l'équipe en a vraiment les outils.
  const NEEDS = { engage: (p) => p.t.eng >= 4, pick: (p) => p.t.pick >= 4, poke: (p) => p.t.poke >= 4, protect: (p) => p.t.peel >= 3, dive: (p) => p.t.dive >= 4, split: (p) => p.t.split >= 3 };
  function archetypes(p) {
    return Object.entries(ARCH)
      .map(([id, a]) => {
        const score = a.f(p);
        const fits = p.n < 5 || NEEDS[id](p);
        return { id, label: a.label, score, ratio: (score / NORM[id]) * (fits ? 1 : 0.6) };
      })
      .sort((a, b) => b.ratio - a.ratio);
  }

  const name = (id) => (champ(id) ? champ(id).name : id);
  const list = (ids) => ids.map(name).join(', ');

  // ───────── Contexte d'une étape ─────────
  function context(series, game, side, stepIndex = game.step) {
    const enemy = D.other(side);
    const allies = game.picks[side];
    const enemies = game.picks[enemy];
    const step = D.ORDER[stepIndex];
    const pickNo = allies.length + 1;
    return {
      series, game, side, enemy, step, allies, enemies, pickNo,
      enemyLeft: D.picksLeft(game, enemy, stepIndex + 1),
      myRoles: D.assignRoles(allies, game.roles[side]),
      theirRoles: D.assignRoles(enemies, game.roles[enemy]),
      mine: profile(allies),
      theirs: profile(enemies),
      remainingGames: series.bo - series.games.length,
    };
  }

  // ───────── Pick ─────────
  function scorePick(ctx, c) {
    const R = [];
    const add = (w, txt) => {
      if (w) R.push({ w, txt });
      return w;
    };
    const asg = D.assignRoles([...ctx.allies, c.id], ctx.game.roles[ctx.side]);
    const role = asg.byChamp[c.id];
    const base = role ? c.prio[role] : 0;
    if (!role || base < 25) return null;
    // Le pick ne doit pas déplacer un allié vers un rôle où il est mauvais.
    if (asg.total < ctx.myRoles.total + base - 40) return null;

    let s = base * 0.75;
    if (base >= 90) R.push({ w: 9, txt: `Priorité pro absolue en ${ROLE_LABEL[role]}` });
    else if (base >= 80) R.push({ w: 7, txt: `Priorité haute en pro (${ROLE_LABEL[role]})` });
    else if (base >= 70) R.push({ w: 4, txt: `Pick solide en pro (${ROLE_LABEL[role]})` });

    // Flex : un pick qui peut aller sur plusieurs rôles libres cache le plan.
    const flexRoles = ctx.myRoles.open.filter((r) => c.prio[r] >= 60);
    if (ctx.pickNo <= 3 && flexRoles.length >= 2) {
      s += add(3 * (flexRoles.length - 1), `Flex ${flexRoles.map((r) => ROLE_LABEL[r]).join(' / ')} : l'adversaire ne sait pas où il va`);
    }

    // Lane : aveugle ou contre.
    const laner = ctx.theirRoles.byRole[role];
    const solo = role === 'top' || role === 'mid';
    if (!laner) {
      if (ctx.enemyLeft > 0) {
        if (c.counterOnly) s += add(-10, 'Se fait contrer s\'il est révélé tôt : à garder pour la fin');
        else if (c.blind && ctx.pickNo <= 3) s += add(3, 'Sûr à prendre à l\'aveugle');
        else if (solo && !c.blind) s += add(-3, 'Exposé au contre en lane');
      }
    } else {
      const L = champ(laner);
      if (counters(c.id, laner)) s += add(11, `Contre ${L.name} en lane`);
      if (counters(laner, c.id)) s += add(-12, `Se fait contrer par ${L.name}`);
      const early = (c.curve[0] - L.curve[0]) * 2;
      if (early >= 2) s += add(early, `Plus fort que ${L.name} en début de partie`);
      if (solo && c.ranged && !L.ranged) s += add(2, `Avantage de portée sur ${L.name}`);
      if (c.counterOnly && !counters(laner, c.id)) s += add(4, 'Counterpick : son pick ne peut plus être puni');
    }
    let vs = 0;
    for (const e of ctx.enemies) {
      if (e === laner) continue;
      if (counters(c.id, e) && vs < 8) vs += add(4, `Fort contre ${name(e)}`);
      if (counters(e, c.id)) s += add(-5, `Craint ${name(e)}`);
    }
    s += vs;

    // Synergies pro avec les alliés.
    let syn = 0;
    for (const a of ctx.allies) if (pairs(c.id, a) && syn < 14) syn += add(8, `Synergie pro avec ${name(a)}`);
    s += syn;

    // Besoins de la composition.
    const m = ctx.mine;
    if (ctx.allies.length >= 2) {
      if (c.dmg === 'AP' && m.ap < 1) s += add(6, 'Apporte les dégâts magiques qui manquent');
      if (c.dmg === 'AD' && m.ad < 1) s += add(6, 'Apporte les dégâts physiques qui manquent');
      const same = c.dmg === 'AD' ? m.ad + 1 : c.dmg === 'AP' ? m.ap + 1 : 0;
      if (same >= 4) s += add(-8, `Trop de dégâts ${c.dmg === 'AD' ? 'physiques' : 'magiques'} : facile à contrer par l'armure`);
    }
    if (trait(c, 'front') >= 2 && m.t.front < 2 && ctx.pickNo >= 2) s += add(ctx.pickNo >= 4 ? 9 : 5, 'Apporte la frontline qui manque');
    if (ctx.pickNo === 5 && m.t.front + trait(c, 'front') < 2) s += add(-6, 'Laisse l\'équipe sans frontline');
    if (trait(c, 'eng') >= 2 && m.t.eng < 3 && ctx.pickNo >= 2) s += add(4, 'Apporte l\'engage qui manque');
    if (ctx.pickNo === 5 && m.t.eng + trait(c, 'eng') < 2) s += add(-4, 'Laisse l\'équipe sans engage');
    const carry = m.champs.find((x) => trait(x, 'carry') >= 3);
    if (carry && trait(c, 'peel') >= 2) s += add(4, `Protège ${carry.name}`);
    if (ctx.allies.length >= 2) {
      const before = archetypes(m)[0];
      const after = archetypes(profile([...ctx.allies, c.id])).find((a) => a.id === before.id);
      const gain = after.score - before.score;
      if (gain >= 3) s += add(Math.min(5, Math.round(gain)), `Renforce le plan « ${before.label.toLowerCase()} »`);
    }

    // Réponse à la composition adverse.
    const t = ctx.theirs;
    if (t.n >= 2) {
      if (trait(c, 'peel') >= 2 && t.t.dive + t.t.eng >= 6) s += add(4, 'Protège contre leur plongée');
      if (trait(c, 'anti') >= 2 && t.t.front >= 5) s += add(4, 'Anti-tank contre leur frontline');
      if (trait(c, 'eng') >= 2 && t.t.poke >= 5) s += add(3, 'Engage pour punir leur poke');
      if (trait(c, 'poke') >= 2 && t.t.eng < 3) s += add(3, 'Poke sans craindre l\'engage adverse');
    }

    // Privation : un pick que l'adversaire aurait pris.
    if (ctx.pickNo <= 3 && ctx.enemyLeft > 0) {
      const deny = Math.max(0, ...ctx.theirRoles.open.filter((r) => r !== role).map((r) => c.prio[r]));
      if (deny >= 85) s += add(3, 'Le prendre en prive aussi l\'adversaire');
    }

    if (ctx.series.fearless && ctx.remainingGames > 0) R.push({ w: 0, txt: 'Fearless : ne sera plus disponible dans la série', info: true });

    R.sort((a, b) => Math.abs(b.w) - Math.abs(a.w));
    return { id: c.id, role, score: s, reasons: R };
  }

  // ───────── Ban ─────────
  function scoreBan(ctx, c, keep) {
    const R = [];
    const add = (w, txt) => {
      if (w) R.push({ w, txt });
      return w;
    };
    const open = ctx.theirRoles.open;
    if (!open.length) return null;
    const role = open.reduce((b, r) => (c.prio[r] > c.prio[b] ? r : b), open[0]);
    const val = c.prio[role];
    if (val < 30) return null;
    let s = val * 0.8;
    if (ctx.step.phase === 2) {
      if (val >= 70) R.push({ w: 8, txt: `Leur ${ROLE_LABEL[role]} n'est pas encore choisi` });
    } else if (val >= 90) R.push({ w: 9, txt: `Priorité pro absolue (${ROLE_LABEL[role]})` });
    else if (val >= 80) R.push({ w: 6, txt: `Priorité haute en pro (${ROLE_LABEL[role]})` });

    if (ctx.step.phase === 1) {
      const flex = D.proRoles(c, 70).length;
      if (flex >= 2) s += add(3, 'Flex : difficile à anticiper');
    }
    // Ce qui menace tes picks.
    for (const m of ctx.allies) {
      if (!counters(c.id, m)) continue;
      const myRole = ctx.myRoles.byChamp[m];
      const lane = open.includes(myRole) && c.prio[myRole] >= 40;
      s += add(lane ? 12 : 5, lane ? `Contre ton ${name(m)} en lane` : `Fort contre ton ${name(m)}`);
    }
    // Ce qui complète leur composition.
    for (const e of ctx.enemies) if (pairs(c.id, e)) s += add(8, `Synergie pro avec leur ${name(e)}`);
    if (keep.has(c.id)) s -= 40;
    R.sort((a, b) => Math.abs(b.w) - Math.abs(a.w));
    return { id: c.id, role, score: s, reasons: R };
  }

  /**
   * Classement des champions pour l'étape en cours.
   * Renvoie [{ id, role, score, pct, reasons }] du meilleur au moins bon.
   */
  function suggest(series, game, n = 8) {
    const step = D.stepOf(game);
    if (!step) return [];
    const ctx = context(series, game, step.side);
    const pool = D.available(series, game);
    let out;
    if (step.type === 'pick') out = pool.map((c) => scorePick(ctx, c));
    else {
      // On ne bannit pas ce qu'on compte prendre juste après.
      const keep = new Set();
      const nextMine = D.ORDER.slice(game.step + 1).find((s) => s.type === 'pick');
      if (nextMine && nextMine.side === step.side) {
        const pctx = { ...ctx, pickNo: ctx.allies.length + 1 };
        const best = pool.map((c) => scorePick(pctx, c)).filter(Boolean).sort((a, b) => b.score - a.score)[0];
        if (best) keep.add(best.id);
      }
      out = pool.map((c) => scoreBan(ctx, c, keep));
    }
    out = out.filter(Boolean).sort((a, b) => b.score - a.score);
    const top = out.length ? out[0].score : 1;
    return out.slice(0, n).map((x) => ({ ...x, pct: Math.max(5, Math.round((x.score / top) * 100)) }));
  }

  /** Choix de l'IA : parmi les meilleures options, avec un peu de variété (reproductible). */
  function aiChoice(series, game, rand = Math.random) {
    const opts = suggest(series, game, 5);
    if (!opts.length) {
      const step = D.stepOf(game);
      if (step && step.type === 'ban') return null;
      return D.available(series, game)[0].id;
    }
    const best = opts[0].score;
    const w = opts.map((o) => Math.exp((o.score - best) / 3));
    let r = rand() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < opts.length; i++) {
      r -= w[i];
      if (r <= 0) return opts[i].id;
    }
    return opts[0].id;
  }

  /** Conseil général de l'étape, façon coach pro. */
  function stepAdvice(series, game) {
    const step = D.stepOf(game);
    if (!step) return '';
    const ctx = context(series, game, step.side);
    const open = ctx.theirRoles.open.map((r) => ROLE_LABEL[r]).join(', ');
    const fear = series.fearless && series.games.length > 1 ? ' En fearless, les champions des parties précédentes sont bloqués : les priorités se décalent.' : '';
    if (step.type === 'ban' && step.phase === 1) {
      if (step.side === 'red' && step.n === 1) return `Rouge bannit en premier ce que Bleu prendrait en first pick : les champions les plus forts et les plus flexibles.${fear}`;
      if (step.side === 'blue' && step.n <= 2) return `Phase de bans 1 : retire les priorités absolues. Bleu garde son first pick pour le meilleur champion restant.${fear}`;
      return `Dernier ban de la phase 1 : retire ce qui reste de plus fort, ou ce qui casserait ton plan.${fear}`;
    }
    if (step.type === 'ban') {
      return `Bans de phase 2 : vise les rôles que l'adversaire n'a pas encore choisis (${open || 'aucun'}), en priorité ce qui contre tes picks ou complète sa composition.`;
    }
    const code = step.code;
    if (code === 'B1') return 'First pick : prends le champion le plus fort et le plus flexible. En pro, la jungle, le support et le mid partent souvent en premier, rarement le top.';
    if (code === 'R1') return 'Double pick rouge : prends deux priorités, ou une priorité et le contre du pick bleu. Garde le top pour la fin si possible.';
    if (code === 'R2') return 'Second pick du double rouge : complète le premier (synergie pro) ou retire à Bleu son meilleur pick restant.';
    if (code === 'B2') return 'Double pick bleu : sécurise ce qui reste de plus fort et commence à former ton plan de jeu (engage, poke, protection).';
    if (code === 'B3') return 'Fin du double pick bleu : complète la synergie (duo bot, jungle et mid). Garde les lanes solo pour plus tard si tu le peux.';
    if (code === 'R3') return 'Dernier pick de la phase 1 : sécurise un pick sûr à l\'aveugle ou ce qui manque à ta composition.';
    if (code === 'R4') return 'Pick 4 rouge : réponds aux picks bleus et prépare ton dernier pick en contre.';
    if (code === 'B4') return 'Double pick final bleu : comble les manques (frontline, engage, dégâts magiques ou physiques) et contre ce que tu peux.';
    if (code === 'B5') return 'Dernier pick bleu : couvre le dernier rôle. Rouge va contrer ce pick : choisis-en un sûr.';
    if (code === 'R5') return 'Dernier pick : le contre parfait. En pro, c\'est souvent le top ou le mid qui part ici, face à un adversaire déjà révélé.';
    return '';
  }

  const A = { suggest, aiChoice, stepAdvice, profile, archetypes, context, scorePick, ARCH, TRAITS, list };
  if (typeof module !== 'undefined' && module.exports) module.exports = A;
  else root.SDA = A;
})(this);
