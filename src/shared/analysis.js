// Analyse d'une draft terminée : identité de la composition, forces et faiblesses, lanes,
// temps forts, plan de jeu par phase, teamfight, menaces adverses et objets à adapter.
(function (root) {
  const node = typeof module !== 'undefined' && module.exports;
  const D = node ? require('./draft') : root.SD;
  const A = node ? require('./advisor') : root.SDA;
  const { ROLES, ROLE_LABEL, champ, trait, pairs, counters } = D;

  const nm = (c) => (c ? c.name : '?');
  const join = (arr) => (arr.length <= 1 ? arr.join('') : `${arr.slice(0, -1).join(', ')} et ${arr[arr.length - 1]}`);
  const byTrait = (cs, k, min = 2) => cs.filter((c) => trait(c, k) >= min).sort((a, b) => trait(b, k) - trait(a, k));
  const PHASES = ['début de partie (0–14 min)', 'milieu de partie (14–25 min)', 'fin de partie (25 min et plus)'];
  const PHASES_DET = ['le début de partie (0–14 min)', 'le milieu de partie (14–25 min)', 'la fin de partie (25 min et plus)'];
  const PHASE_SHORT = ['Début', 'Milieu', 'Fin'];

  // Ce que chaque archétype veut faire, et comment le casser quand c'est l'adversaire.
  const PLAN = {
    engage: {
      win: 'gagner les combats à 5 autour des objectifs : un engage propre, tout le monde suit.',
      mid: 'Regroupe-toi tôt autour de chaque dragon, d\'Atakhan et du Baron. Place la vision avant le spawn, puis force le combat dès que ton engage est disponible.',
      fight: 'Attends que ton engage principal entre, puis enchaîne tes contrôles sur la même cible. Ne commence jamais un combat sans ton engage.',
      avoid: 'Évite les longues phases de siège et les combats dispersés : ta composition perd de sa force quand l\'équipe n\'est pas groupée.',
      counter: 'Ne te regroupe pas en ligne dans les couloirs, garde ton désengage et tes Flash pour son engage, et dispute les objectifs à l\'avance avec la vision pour qu\'il ne puisse pas choisir le terrain.',
    },
    pick: {
      win: 'attraper un joueur isolé avant chaque objectif, puis le jouer à 5 contre 4.',
      mid: 'Contrôle la vision dans la jungle adverse et attends les rotations. Un kill = un objectif : enchaîne tout de suite.',
      fight: 'Ne force pas les combats de face. Cherche la cible qui avance seule dans le brouillard, puis profite du surnombre.',
      avoid: 'Évite les combats de face contre une composition plus solide : tu n\'as pas les outils pour gagner un 5 contre 5 long.',
      counter: 'Avance à 5 avec la vision, ne pars pas seul en side lane après 20 minutes et garde les sorts de mobilité pour les contrôles adverses.',
    },
    poke: {
      win: 'affaiblir l\'adversaire avant chaque objectif et prendre les tours en siège, sans combat.',
      mid: 'Mets la pression sur les vagues, poke sous les tours et avant chaque objectif. Le combat ne s\'engage que quand ils sont à moitié vie.',
      fight: 'Garde tes distances et touche tes sorts. Si l\'adversaire engage, recule ensemble et poke à nouveau.',
      avoid: 'Ne te fais pas surprendre dans la jungle : ta composition n\'aime pas les combats au contact.',
      counter: 'Engage vite ou contourne par la jungle, ne commence pas un siège à moitié vie et achète des objets de régénération.',
    },
    protect: {
      win: 'faire grossir ton carry et l\'aider à frapper le plus longtemps possible.',
      them: 'faire grossir leur carry et le protéger pour qu\'il frappe le plus longtemps possible.',
      mid: 'Donne les ressources à ton carry (vagues, kills, buffs) et joue autour de ses objets. Tes objectifs se prennent quand il est en vie et au complet.',
      fight: 'Ta frontline tient la position, tes soutiens restent collés au carry. Il frappe ce qui est devant lui, jamais au-delà de sa portée.',
      avoid: 'Évite de laisser le carry seul ou en side lane : sans lui, ta composition n\'a pas de dégâts.',
      counter: 'Coupe le carry de ses protecteurs : plonge-le quand leurs boucliers et leurs contrôles sont utilisés, ou tue-le avant ses 3 objets.',
    },
    dive: {
      win: 'plonger la backline adverse et tuer ses carrys avant qu\'ils ne frappent.',
      mid: 'Force les combats quand ton équipe a ses ultimes. Plonge avec plusieurs joueurs à la fois, jamais seul.',
      fight: 'Entrez ensemble sur la même cible (leur carry), après la première vague de contrôles adverses.',
      avoid: 'Évite de plonger contre une équipe groupée avec beaucoup de peel ou de contrôles disponibles.',
      counter: 'Groupe-toi autour de tes carrys, garde les sorts de peel pour la plongée et place des wards en profondeur pour la voir venir.',
    },
    split: {
      win: 'mettre la pression sur les side lanes pour obliger l\'adversaire à se diviser, puis prendre les objectifs de l\'autre côté.',
      mid: 'Ton split-pusher tient une side lane, le reste de l\'équipe joue à 4 sur l\'autre côté. Ne force pas les combats à 5.',
      fight: 'Combat seulement quand le split-pusher a attiré 2 joueurs, ou quand il peut téléporter dans le combat.',
      avoid: 'Évite les combats à 5 contre 5 de face sans ton split-pusher.',
      counter: 'Mets un joueur capable de tenir le split-pusher en 1 contre 1 et force les objectifs à 4 contre 4 de l\'autre côté de la carte.',
    },
  };

  // Rôles d'un champion dans la composition.
  function jobOf(c, role, team, carries) {
    const jobs = [];
    if (trait(c, 'eng') >= 3 || (trait(c, 'eng') >= 2 && byTrait(team, 'eng')[0] === c)) jobs.push('engage');
    if (carries.includes(c)) jobs.push('carry');
    if (trait(c, 'peel') >= 2 && (role === 'support' || trait(c, 'peel') >= 3)) jobs.push('peel');
    if (trait(c, 'split') >= 3) jobs.push('split');
    if (trait(c, 'pick') >= 3) jobs.push('pick');
    if (trait(c, 'poke') >= 3) jobs.push('poke');
    if (trait(c, 'front') >= 3 && !jobs.includes('engage')) jobs.push('front');
    if (trait(c, 'tf') >= 3 && !jobs.includes('engage')) jobs.push('zone');
    if (trait(c, 'dive') >= 2 && jobs.length < 2 && !jobs.includes('engage')) jobs.push('dive');
    if (role === 'jungle' && c.curve[0] >= 3) jobs.push('tempo');
    if (!jobs.length) jobs.push(trait(c, 'cc') >= 2 ? 'control' : 'dmg');
    return jobs;
  }
  const ROLE_JOB = {
    top: 'En lane, gère ta vague pour ne pas te faire plonger. Garde ta Téléportation pour rejoindre les combats autour des dragons.',
    jungle: 'Ton chemin de jungle suit les lanes qui ont la priorité. Annonce les timers des objectifs et place la vision 1 minute avant.',
    mid: 'Pousse ta vague avant de bouger : la priorité mid permet à ton jungler et à ton support de jouer partout.',
    adc: 'Ta survie passe avant tes dégâts : frappe ce qui est à portée et garde ton sort de déplacement pour l\'engage adverse.',
    support: 'Vision avant chaque objectif, et roam vers le mid quand la vague bot est poussée.',
  };
  const JOB_LABEL = {
    engage: 'Engage', carry: 'Carry', peel: 'Protection', split: 'Split-push', pick: 'Prise de cible',
    poke: 'Poke', front: 'Frontline', dive: 'Plongée', control: 'Contrôle', dmg: 'Dégâts', zone: 'Combat de zone', tempo: 'Pression tôt',
  };

  function team(game, side) {
    const asg = D.teamRoles(game, side);
    const ids = ROLES.map((r) => asg.byRole[r]).filter(Boolean);
    const cs = ids.map(champ);
    const prof = A.profile(ids);
    const arch = A.archetypes(prof);
    const carries = cs
      .map((c) => ({ c, v: trait(c, 'carry') * 1.5 + trait(c, 'dps') + trait(c, 'burst') * 0.6 + (asg.byChamp[c.id] === 'adc' ? 1.5 : 0) + (asg.byChamp[c.id] === 'mid' ? 0.8 : 0) }))
      .sort((a, b) => b.v - a.v)
      .slice(0, 2)
      .map((x) => x.c);
    const players = ROLES.map((r) => {
      const c = champ(asg.byRole[r]);
      return c ? { role: r, c, jobs: jobOf(c, r, cs, carries) } : null;
    }).filter(Boolean);
    return { side, asg, cs, prof, arch, carries, players };
  }

  // ───────── Lanes ─────────
  function lane(role, me, them) {
    const a = champ(me.asg.byRole[role]);
    const b = champ(them.asg.byRole[role]);
    if (!a || !b) return null;
    let v = 0;
    const why = [];
    if (counters(a.id, b.id)) {
      v += 3;
      why.push(`${a.name} est connu pour bien jouer contre ${b.name}`);
    }
    if (counters(b.id, a.id)) {
      v -= 3;
      why.push(`${b.name} est connu pour bien jouer contre ${a.name}`);
    }
    const early = a.curve[0] - b.curve[0];
    if (early) {
      v += early * 1.5;
      why.push(early > 0 ? `${a.name} est plus fort tôt` : `${b.name} est plus fort tôt`);
    }
    if ((role === 'top' || role === 'mid') && a.ranged !== b.ranged) {
      v += a.ranged ? 1 : -1;
      why.push(a.ranged ? `${a.name} a l'avantage de la portée` : `${b.name} a l'avantage de la portée`);
    }
    const late = a.curve[2] - b.curve[2];
    const verdict = v >= 1.5 ? 'win' : v <= -1.5 ? 'lose' : 'even';
    let text;
    if (verdict === 'win') text = `Lane favorable : joue agressif, prends la priorité de vague et aide ton jungler à envahir de ce côté.`;
    else if (verdict === 'lose') text = `Lane difficile : farm sous ta tour, ne prends pas de trades longs, demande de la vision et un gank de ton jungler. L'objectif est de sortir de la lane sans trop de retard.`;
    else text = `Lane équilibrée : joue pour tes pics de puissance et la position de la vague, et sois le premier à bouger quand ton jungler arrive.`;
    if (late >= 1) text += ` ${a.name} scale mieux : chaque minute qui passe joue pour toi.`;
    if (late <= -1) text += ` ${b.name} scale mieux : il faut créer l'écart avant 20 minutes.`;
    return { role, a, b, v, verdict, why, text };
  }

  function botLane(me, them) {
    const a = [champ(me.asg.byRole.adc), champ(me.asg.byRole.support)];
    const b = [champ(them.asg.byRole.adc), champ(them.asg.byRole.support)];
    if (a.some((x) => !x) || b.some((x) => !x)) return null;
    let v = 0;
    const why = [];
    for (const x of a) for (const y of b) {
      if (counters(x.id, y.id)) {
        v += 2;
        why.push(`${x.name} est fort contre ${y.name}`);
      }
      if (counters(y.id, x.id)) {
        v -= 2;
        why.push(`${y.name} est fort contre ${x.name}`);
      }
    }
    if (pairs(a[0].id, a[1].id)) {
      v += 1;
      why.push(`${a[0].name} et ${a[1].name} forment un duo pro classique`);
    }
    if (pairs(b[0].id, b[1].id)) {
      v -= 1;
      why.push(`${b[0].name} et ${b[1].name} forment un duo pro classique`);
    }
    const early = a[0].curve[0] + a[1].curve[0] - b[0].curve[0] - b[1].curve[0];
    if (early) {
      v += early;
      why.push(early > 0 ? 'ton duo est plus fort au niveau 2 et 3' : 'leur duo est plus fort au niveau 2 et 3');
    }
    const engA = trait(a[1], 'eng') + trait(a[0], 'eng');
    const verdict = v >= 1.5 ? 'win' : v <= -1.5 ? 'lose' : 'even';
    let text;
    if (verdict === 'win') text = `Lane favorable : cherche le niveau 2 en premier${engA >= 3 ? ' et engage dès qu\'il tombe' : ''}, pousse la vague et donne la priorité au premier dragon.`;
    else if (verdict === 'lose') text = 'Lane difficile : laisse la vague venir à toi, ne te fais pas prendre au niveau 2, et joue pour les objets. Ton jungler doit couvrir le premier dragon ou jouer de l\'autre côté.';
    else text = 'Lane équilibrée : le premier à atteindre le niveau 2 avec la vague prend l\'avantage. Joue avec ton jungler sur le premier dragon.';
    return { role: 'bot', a, b, v, verdict, why, text };
  }

  // ───────── Forces et faiblesses ─────────
  function assess(me, them, lanes) {
    const S = [];
    const W = [];
    const p = me.prof;
    const t = p.t;
    const q = them.prof;
    const apShare = p.ap / Math.max(1, p.ad + p.ap);
    if (apShare < 0.2) W.push('Dégâts presque tous physiques : l\'adversaire peut s\'équiper en armure et réduire tes dégâts.');
    else if (apShare > 0.8) W.push('Dégâts presque tous magiques : l\'adversaire peut s\'équiper en résistance magique.');
    else S.push('Dégâts bien répartis entre physiques et magiques : difficile de s\'équiper contre toi.');
    if (t.front >= 6) S.push(`Frontline solide (${join(byTrait(me.cs, 'front').map(nm))}) : tu peux tenir la position dans les combats.`);
    else if (t.front < 3) W.push('Peu de frontline : tes carrys sont exposés dès le début des combats.');
    if (t.eng >= 6) S.push(`Beaucoup d'engage (${join(byTrait(me.cs, 'eng').map(nm))}) : c'est toi qui choisis quand le combat commence.`);
    else if (t.eng < 3) W.push('Peu d\'engage : tu dois attendre l\'erreur adverse ou jouer sur le poke et le siège.');
    if (t.cc >= 9) S.push('Énormément de contrôles : chaque engage peut immobiliser plusieurs cibles.');
    else if (t.cc < 4) W.push('Peu de contrôles : difficile d\'attraper ou d\'arrêter une cible.');
    if (t.peel >= 5) S.push('Beaucoup de protection : tes carrys sont difficiles à plonger.');
    else if (me.carries.some((c) => trait(c, 'carry') >= 3) && t.peel < 3) W.push(`Peu de protection pour ${join(me.carries.filter((c) => trait(c, 'carry') >= 3).map(nm))} : il faudra se placer très prudemment.`);
    if (t.wave >= 7) S.push('Excellent wave clear : tu défends facilement les tours et tu tiens les sièges.');
    else if (t.wave < 3) W.push('Wave clear faible : difficile de défendre les tours contre un siège.');
    if (t.poke >= 6) S.push('Beaucoup de poke : tu peux affaiblir l\'adversaire avant chaque objectif.');
    if (t.pick >= 7) S.push('Beaucoup de prise de cible : chaque joueur isolé est une occasion.');
    if (t.mob >= 9) S.push('Composition très mobile : rotations rapides et combats choisis.');
    if (t.split >= 5) S.push(`Bon split-push (${join(byTrait(me.cs, 'split', 3).map(nm)) || 'side lanes'}) : tu peux étirer la carte.`);
    if (t.sus >= 6) S.push('Beaucoup de soins et de survie : tu gagnes les longs combats si l\'adversaire n\'achète pas d\'anti-soin.');
    if (q.t.front >= 6 && t.anti < 2) W.push('Peu d\'outils contre les tanks face à une frontline solide : achète de la pénétration tôt.');
    if (q.t.dive + q.t.eng >= 10 && t.peel < 3) W.push('Leur engage et leur plongée sont forts, et tu as peu de quoi les arrêter.');
    if (q.t.poke >= 6 && t.eng < 4 && t.sus < 4) W.push('Leur poke te gênera : sans engage ni soins, chaque siège te coûte de la vie.');
    if (t.dive >= 6) S.push(`Beaucoup de plongée (${join(byTrait(me.cs, 'dive').map(nm))}) : tu peux atteindre leur backline.`);
    const duo = [];
    me.cs.forEach((a, i) => me.cs.slice(i + 1).forEach((b) => pairs(a.id, b.id) && duo.push(`${a.name} + ${b.name}`)));
    if (duo.length) S.push(`Synergie vue en pro : ${join(duo)}.`);
    const LN = { top: 'top', mid: 'mid', bot: 'bot lane' };
    const won = lanes.filter((l) => l.verdict === 'win').map((l) => LN[l.role]);
    const lost = lanes.filter((l) => l.verdict === 'lose').map((l) => LN[l.role]);
    if (won.length) S.push(`${won.length > 1 ? 'Lanes favorables' : 'Lane favorable'} : ${join(won)}. C'est de là que viendra ton avance.`);
    if (lost.length) W.push(`${lost.length > 1 ? 'Lanes difficiles' : 'Lane difficile'} : ${join(lost)}. Ton jungler devra y passer du temps.`);
    const late = p.curve[2] - q.curve[2];
    const early = p.curve[0] - q.curve[0];
    if (early >= 0.35) S.push('Plus forte en début de partie que l\'adversaire.');
    if (late >= 0.35) S.push('Meilleure fin de partie que l\'adversaire.');
    if (late <= -0.35) W.push('L\'adversaire scale mieux : chaque minute de plus joue contre toi.');
    if (early <= -0.35) W.push('Plus faible tôt : il faut survivre aux 15 premières minutes.');
    return { strengths: S, weaknesses: W };
  }

  // ───────── Objets à adapter ─────────
  const HARD_CC = new Set(['Skarner', 'Malzahar', 'Mordekaiser', 'Warwick', 'Lissandra', 'Vi', 'Urgot', 'Nautilus', 'Leona', 'Rell', 'TwistedFate']);
  const SHIELDS = new Set(['Lulu', 'Karma', 'Milio', 'Renata', 'Seraphine', 'Janna', 'Sona', 'Taric', 'Yuumi', 'Ivern']);
  function items(me, them) {
    const out = [];
    const q = them.prof;
    const apShare = q.ap / Math.max(1, q.ad + q.ap);
    if (q.t.sus >= 5) out.push(`Anti-soin tôt (Rappel mortel, Morellonomicon, Cotte épineuse) : ${join(byTrait(them.cs, 'sus').map(nm))} se soigne beaucoup.`);
    if (apShare >= 0.6) out.push('Leur équipe frappe surtout en magique : de la résistance magique tôt sur ta frontline (Force de la nature, Voile de la banshee).');
    else if (apShare <= 0.4) out.push('Leur équipe frappe surtout en physique : de l\'armure sur ta frontline (Présage de Randuin contre les coups critiques, Cœur gelé contre la vitesse d\'attaque).');
    const burst = byTrait(them.cs, 'burst', 3);
    if (burst.length) out.push(`${join(burst.map(nm))} peut tuer un carry en une rotation : Sablier de Zhonya pour les mages, Ange gardien ou Danse de la mort pour les carrys physiques.`);
    const cc = them.cs.filter((c) => HARD_CC.has(c.id));
    if (cc.length && me.carries.length) out.push(`Contrôles lourds en face (${join(cc.map(nm))}) : une Ceinture de Mercure ou un Cimeterre mercuriel sur ${nm(me.carries[0])} peut sauver les combats.`);
    if (q.t.front >= 6) out.push('Frontline adverse solide : pénétration d\'armure (Salutations de Dominik) et Tourment de Liandry ou Flamme noire pour les mages.');
    const sh = them.cs.filter((c) => SHIELDS.has(c.id));
    if (sh.length) out.push(`${join(sh.map(nm))} protège avec des boucliers : le Croc du serpent les réduit.`);
    return out;
  }

  // ───────── Menaces ─────────
  function threats(me, them) {
    return them.cs
      .map((c) => ({ c, v: trait(c, 'carry') * 2 + trait(c, 'burst') * 1.3 + trait(c, 'dps') + trait(c, 'eng') + trait(c, 'pick') + c.prio[them.asg.byChamp[c.id]] / 40 }))
      .sort((a, b) => b.v - a.v)
      .slice(0, 3)
      .map(({ c }) => {
        const n = c.name;
        const HOW = [
          ['eng', `${n} est leur engage : repère-le avant chaque objectif, ne te regroupe pas en ligne et garde tes sorts de déplacement pour son entrée.`],
          ['carry', `${n} est leur carry : il gagne les longs combats. Plonge-le, ou punis-le avant ses 3 objets.`],
          ['burst', `${n} peut tuer un carry en une rotation : reste près de ta frontline et garde un sort défensif pour lui.`],
          ['pick', `${n} cherche les cibles isolées : avance groupé dans le brouillard et place des wards avant d'entrer dans la jungle.`],
          ['tf', `${n} gagne les combats en zone : ne te regroupe pas dans les couloirs de la jungle, préfère les combats en terrain ouvert, et engage quand son ultime est utilisé.`],
          ['dive', `${n} plonge ta backline : tes carrys restent derrière la frontline, avec un sort défensif prêt.`],
          ['dps', `${n} fait des dégâts continus : ne lui laisse pas un long combat, coupe-le de sa frontline ou force un combat court.`],
          ['split', `${n} split-push : envoie un joueur capable de le tenir en 1 contre 1, ou force les objectifs de l'autre côté.`],
          ['poke', `${n} poke avant les objectifs : engage vite ou ne reste pas sous ses sorts.`],
          ['wave', `${n} tient la carte avec son wave clear : il défend facilement les tours. Préfère les objectifs aux sièges contre lui.`],
          ['front', `${n} est leur frontline : ne perds pas tes dégâts sur lui, contourne-le pour toucher leurs carrys.`],
        ];
        const hit = HOW.find(([k]) => trait(c, k) >= 3) || HOW.find(([k]) => trait(c, k) >= 2);
        const how = hit ? hit[1] : `Garde un œil sur ${n} en combat et concentre tes contrôles sur lui quand il entre.`;
        return { c, role: them.asg.byChamp[c.id], how, tip: c.tip };
      });
  }

  // ───────── Rapport ─────────
  function analyze(series, game) {
    const side = game.mySide;
    const me = team(game, side);
    const them = team(game, D.other(side));
    const arch = me.arch[0];
    const arch2 = me.arch[1];
    const plan = PLAN[arch.id];
    const enemyArch = them.arch[0];
    const enemyPlan = PLAN[enemyArch.id];
    
    // Temps forts : force par phase, comparée à l'adversaire.
    const curve = PHASE_SHORT.map((label, i) => ({ label, me: me.prof.curve[i], them: them.prof.curve[i], diff: me.prof.curve[i] - them.prof.curve[i] }));
    const bestPhase = curve.reduce((b, x, i) => (x.diff > curve[b].diff ? i : b), 0);
    const worstPhase = curve.reduce((b, x, i) => (x.diff < curve[b].diff ? i : b), 0);
    const spikes = [];
    if (curve[bestPhase].diff > 0.15) spikes.push(`Ta fenêtre de force : ${PHASES_DET[bestPhase]}. C'est là qu'il faut forcer les objectifs et les combats.`);
    if (curve[worstPhase].diff < -0.15) spikes.push(`Moment à passer prudemment : ${PHASES_DET[worstPhase]}, où l'adversaire est plus fort. Joue la vision et évite les combats à 5.`);
    if (!spikes.length) spikes.push('Les deux compositions ont des courbes proches : la différence se fera sur l\'exécution et les objectifs.');
    const early = me.cs.filter((c) => c.curve[0] >= 3);
    const late = me.cs.filter((c) => c.curve[2] >= 3);
    if (early.length) spikes.push(early.length > 1 ? `Très forts tôt : ${join(early.map(nm))}. Joue autour d'eux avant 14 minutes.` : `Très fort tôt : ${early[0].name}. Joue autour de lui avant 14 minutes.`);
    if (late.length) spikes.push(late.length > 1 ? `Montent en puissance avec le temps : ${join(late.map(nm))}. Protège leur farm.` : `Monte en puissance avec le temps : ${late[0].name}. Protège son farm.`);

    // Lanes.
    const lanes = [lane('top', me, them), lane('mid', me, them), botLane(me, them)].filter(Boolean);
    const { strengths, weaknesses } = assess(me, them, lanes);
    const jg = champ(me.asg.byRole.jungle);
    const ejg = champ(them.asg.byRole.jungle);
    const strongSide = lanes.filter((l) => l.role !== 'mid').sort((a, b) => b.v - a.v)[0];

    // Plan de jeu par phase.
    const phase1 = [];
    if (jg) {
      const jgEarly = jg.curve[0] - (ejg ? ejg.curve[0] : 2);
      phase1.push(jgEarly > 0
        ? `${jg.name} est plus fort tôt que ${nm(ejg)} : envahis ou conteste son premier camp, surtout avec la priorité en mid.`
        : jgEarly < 0
          ? `${nm(ejg)} est plus fort tôt que ${jg.name} : farm propre, place des wards dans ta jungle et ne conteste pas sans priorité de lane.`
          : `Les deux junglers se valent tôt : la priorité des lanes décidera qui peut envahir.`);
    }
    if (strongSide && strongSide.v > 0) {
      phase1.push(strongSide.role === 'bot'
        ? 'Commence ta jungle côté top et termine côté bot : ton duo a la priorité, le premier dragon est pour toi.'
        : 'Commence ta jungle côté bot et termine côté top : ton top a la priorité, les larves du Néant sont pour toi.');
    } else if (strongSide) {
      phase1.push('Aucune lane n\'a clairement la priorité : joue côté de ta lane la plus faible pour la protéger, et suis les objectifs que l\'adversaire laisse.');
    }
    const mid = lanes.find((l) => l.role === 'mid');
    if (mid) phase1.push(mid.verdict === 'win' ? `Ton mid ${mid.a.name} a la priorité : il doit suivre ton jungler à chaque mouvement.` : mid.verdict === 'lose' ? `Ton mid ${mid.a.name} est en difficulté : ton jungler doit le couvrir et les roams adverses sont à signaler.` : `Le mid est équilibré : celui qui pousse sa vague le premier peut bouger avec son jungler.`);
    phase1.push('Premier dragon à 5 minutes : place la vision côté rivière une minute avant, avec le duo bot.');

    const phase2 = [plan.mid];
    if (me.prof.t.wave >= 6) phase2.push('Ton wave clear te permet de tenir le milieu de la carte et de libérer tes joueurs pour les objectifs.');
    if (me.prof.t.split >= 5) {
      const sp = byTrait(me.cs, 'split', 3)[0];
      if (sp) phase2.push(`${sp.name} peut tenir une side lane : envoie-le de l'autre côté de l'objectif pour forcer l'adversaire à choisir.`);
    }
    if (bestPhase === 1 && curve[1].diff > 0.15) phase2.push('C\'est ta meilleure phase : Atakhan et les dragons doivent être contestés systématiquement.');
    else if (curve[1].diff > 0.15) phase2.push('Tu restes plus fort que l\'adversaire à ce moment : conteste Atakhan et les dragons.');
    if (curve[2].diff > 0.15 && curve[1].diff < 0) phase2.push('Ta composition scale : ne force rien, prends les objectifs gratuits et laisse le temps passer.');
    if (curve[2].diff < -0.15) phase2.push('Ta composition perd de la valeur avec le temps : transforme chaque avantage en tour ou en objectif, et force Atakhan tant que tu es devant.');
    phase2.push(plan.avoid);

    const phase3 = [];
    if (curve[2].diff > 0.15) phase3.push('Tu as la meilleure fin de partie : joue autour du Baron et du dragon ancestral, et laisse l\'adversaire prendre les risques.');
    else if (curve[2].diff < -0.15) phase3.push('L\'adversaire a une meilleure fin de partie : termine avant 30 minutes. Utilise le Baron pour casser la base, ne joue pas les combats équilibrés.');
    else phase3.push('Fin de partie équilibrée : le Baron et la vision autour décident de la partie. Ne laisse pas un joueur seul en side lane.');
    phase3.push(`Ta condition de victoire : ${plan.win}`);

    // Teamfight.
    const engagers = byTrait(me.cs, 'eng').slice(0, 2);
    const peelers = byTrait(me.cs, 'peel').slice(0, 2);
    const focus = them.carries;
    const fight = [plan.fight];
    if (engagers.length) fight.push(`Engage : ${join(engagers.map(nm))}${engagers.length > 1 ? ' (le second suit le premier, jamais en même temps)' : ''}.`);
    if (focus.length) fight.push(`Cibles prioritaires : ${join(focus.map(nm))}. ${arch.id === 'dive' || arch.id === 'pick' ? 'Va les chercher directement.' : 'Tue ce qui est à portée, et passe sur elles dès qu\'elles s\'avancent.'}`);
    if (me.carries.length) fight.push(`À protéger : ${join(me.carries.map(nm))}${peelers.length ? `, avec ${join(peelers.filter((x) => !me.carries.includes(x)).map(nm)) || 'toute l\'équipe'}` : ''}.`);
    const counterEngage = byTrait(them.cs, 'eng', 3);
    if (counterEngage.length) fight.push(`Attention à l'engage de ${join(counterEngage.map(nm))} : reste espacé et garde un sort pour y répondre.`);

    // Objectifs.
    const objectives = [];
    const botStrong = lanes.find((l) => l.role === 'bot');
    const topStrong = lanes.find((l) => l.role === 'top');
    if (botStrong && botStrong.verdict === 'win') objectives.push('Dragons : ta priorité bot te les offre. Vise l\'âme du dragon.');
    if (topStrong && topStrong.verdict === 'win') objectives.push('Larves du Néant et Héraut : ton top a la priorité, joue-les avec ton jungler.');
    if (curve[1].diff > 0.15) objectives.push('Atakhan : ta meilleure fenêtre, prends-le.');
    if (!objectives.length) objectives.push('Prends les objectifs du côté où tu as la priorité, et échange (un objectif contre un autre) quand tu ne peux pas contester.');
    if (curve[2].diff > 0.15) objectives.push('Baron et dragon ancestral : tes combats les plus forts, prépare la vision 1 minute avant.');

    // Joueurs.
    const players = me.players.map((p) => {
      const lab = p.jobs.map((j) => JOB_LABEL[j]).join(' · ');
      const lines = [];
      if (p.jobs.includes('engage')) lines.push('Tu ouvres les combats : ton équipe attend ton signal.');
      if (p.jobs.includes('carry')) lines.push('Tu es une source de dégâts principale : ton placement compte plus que tes kills.');
      if (p.jobs.includes('peel')) lines.push(`Ta priorité est de protéger ${nm(me.carries.find((c) => c !== p.c) || me.carries[0])}.`);
      if (p.jobs.includes('split')) lines.push('Tu tiens les side lanes en milieu de partie et rejoins le combat quand ton équipe en a besoin.');
      if (p.jobs.includes('pick')) lines.push('Cherche les cibles isolées dans le brouillard.');
      if (p.jobs.includes('poke')) lines.push('Poke avant chaque objectif pour affaiblir l\'adversaire.');
      if (p.jobs.includes('front')) lines.push('Tu encaisses les dégâts devant ton équipe.');
      if (p.jobs.includes('zone')) lines.push('Ton ultime gagne les combats groupés : garde-le pour quand ils sont 3 ou plus au même endroit.');
      if (p.jobs.includes('dive')) lines.push(`Entre après l'engage, sur ${nm(them.carries[0])} si tu peux l'atteindre.`);
      if (p.jobs.includes('tempo')) lines.push('Tu es fort tôt : impose le rythme avec des ganks et des invades avant 10 minutes.');
      lines.push(ROLE_JOB[p.role]);
      const max = Math.max(...p.c.curve);
      const peaks = p.c.curve.map((v, i) => (v === max ? i : -1)).filter((i) => i >= 0);
      lines.push(peaks.length === 3 ? 'Régulier sur toute la partie.' : `Point fort : ${peaks.map((i) => PHASES[i]).join(' et ')}.`);
      return { role: p.role, c: p.c, jobs: lab, lines, tip: p.c.tip };
    });

    const report = {
      side, me, them,
      identity: { id: arch.id, label: arch.label, second: arch2 && arch2.ratio > arch.ratio * 0.85 ? arch2.label : null, win: plan.win },
      enemy: { label: enemyArch.label, win: enemyPlan.them || enemyPlan.win, counter: enemyPlan.counter },
      strengths, weaknesses, curve, spikes, lanes,
      phases: [
        { title: 'Phase de lane', sub: '0–14 min', items: phase1 },
        { title: 'Milieu de partie', sub: '14–25 min', items: phase2 },
        { title: 'Fin de partie', sub: '25 min et plus', items: phase3 },
      ],
      fight, objectives, threats: threats(me, them), items: items(me, them), players,
      scores: scores(me, them),
    };
    return report;
  }

  // Barres comparatives.
  function scores(me, them) {
    const K = [
      ['eng', 'Engage'], ['peel', 'Protection'], ['poke', 'Poke'], ['pick', 'Prise de cible'],
      ['front', 'Frontline'], ['wave', 'Wave clear'], ['cc', 'Contrôles'], ['split', 'Split-push'],
    ];
    return K.map(([k, label]) => ({ k, label, me: me.prof.t[k], them: them.prof.t[k] }));
  }

  /** Version texte (Discord). */
  function toText(r) {
    const L = [];
    const mine = r.me.players.map((p) => `${ROLE_LABEL[p.role]} ${p.c.name}`).join(' · ');
    const theirs = r.them.players.map((p) => `${ROLE_LABEL[p.role]} ${p.c.name}`).join(' · ');
    L.push(`**Soryna Draft — plan de jeu**`);
    L.push(`Nous : ${mine}`);
    L.push(`Eux : ${theirs}`);
    L.push('');
    L.push(`🎯 **Identité : ${r.identity.label}**${r.identity.second ? ` · secondaire : ${r.identity.second.toLowerCase()}` : ''} — on veut ${r.identity.win}`);
    L.push(`⚔️ Leur plan : ${r.enemy.label.toLowerCase()} — ${r.enemy.counter}`);
    L.push('');
    L.push('✅ **Forces**');
    r.strengths.forEach((s) => L.push(`• ${s}`));
    L.push('⚠️ **Faiblesses**');
    r.weaknesses.forEach((s) => L.push(`• ${s}`));
    L.push('');
    L.push('⏱️ **Temps forts**');
    r.spikes.forEach((s) => L.push(`• ${s}`));
    for (const ph of r.phases) {
      L.push('');
      L.push(`📍 **${ph.title} (${ph.sub})**`);
      ph.items.forEach((s) => L.push(`• ${s}`));
    }
    L.push('');
    L.push('💥 **Teamfight**');
    r.fight.forEach((s) => L.push(`• ${s}`));
    if (r.items.length) {
      L.push('');
      L.push('🛡️ **Objets à adapter**');
      r.items.forEach((s) => L.push(`• ${s}`));
    }
    return L.join('\n');
  }

  const X = { analyze, toText, PHASES };
  if (node) module.exports = X;
  else root.SDX = X;
})(this);
