// Tests du conseiller et de l'analyse : node test/advisor.test.js
const assert = require('assert');
const D = require('../src/shared/draft');
const A = require('../src/shared/advisor');
const X = require('../src/shared/analysis');

let n = 0;
const t = (name, fn) => {
  fn();
  n++;
  console.log('✓', name);
};

t('premier ban : les priorités absolues de la meta', () => {
  const s = D.createSeries({ bo: 1 });
  const sug = A.suggest(s, D.currentGame(s), 6);
  assert.strictEqual(sug.length, 6);
  for (const x of sug) assert.ok(D.topPrio(D.champ(x.id)) >= 90, `${x.id} devrait être une priorité absolue`);
  assert.strictEqual(sug[0].pct, 100);
});

t('Bleu ne bannit pas son propre first pick', () => {
  const s = D.createSeries({ bo: 1 });
  const g = D.currentGame(s);
  const ctx = A.context(s, g, 'blue');
  const best = D.available(s, g).map((c) => A.scorePick({ ...ctx, pickNo: 1 }, c)).filter(Boolean).sort((a, b) => b.score - a.score)[0];
  assert.ok(!A.suggest(s, g, 10).some((x) => x.id === best.id));
});

t('les conseils respectent les rôles libres et la disponibilité', () => {
  const s = D.createSeries({ bo: 1 });
  const g = D.currentGame(s);
  for (const id of ['Vi', 'Nocturne', 'Ambessa', 'Renata', 'Ezreal', 'Cassiopeia']) D.act(s, id);
  D.act(s, 'Kalista'); // B1
  D.act(s, 'LeeSin'); // R1
  D.act(s, 'Orianna'); // R2
  D.act(s, 'Nautilus'); // B2
  const sug = A.suggest(s, g, 8);
  for (const x of sug) {
    assert.strictEqual(D.unavailableReason(s, g, x.id), null);
    assert.ok(!['adc', 'support'].includes(x.role), `${x.id} ne doit pas prendre un rôle déjà occupé (${x.role})`);
  }
});

t('le dernier pick rouge cherche le contre', () => {
  const s = D.createSeries({ bo: 1 });
  const g = D.currentGame(s);
  const seq = ['Vi', 'Nocturne', 'Ambessa', 'Renata', 'Ezreal', 'Cassiopeia', 'LeeSin', 'Orianna', 'Kalista', 'Nautilus', 'Syndra', 'Alistar', 'Qiyana', 'Varus', 'Xayah', 'Rakan', 'JarvanIV', 'KSante', 'Kaisa'];
  for (const id of seq) D.act(s, id);
  const step = D.stepOf(g);
  assert.strictEqual(step.code, 'R5');
  const sug = A.suggest(s, g, 5);
  assert.ok(sug.every((x) => x.role === 'top'), 'seul le top reste à choisir');
  assert.ok(sug.slice(0, 3).some((x) => D.counters(x.id, 'KSante')), 'un contre de K\'Sante doit être proposé');
  assert.ok(sug[0].reasons.length > 0);
});

t('l\'IA termine 50 drafts valides et variées', () => {
  const firsts = new Set();
  for (let seed = 1; seed <= 50; seed++) {
    const s = D.createSeries({ bo: 1 });
    const g = D.currentGame(s);
    const rnd = D.rng(seed * 97);
    while (!D.isDone(g)) D.act(s, A.aiChoice(s, g, rnd));
    const all = [...g.picks.blue, ...g.picks.red];
    assert.strictEqual(new Set(all).size, 10);
    for (const side of ['blue', 'red']) {
      const r = D.teamRoles(g, side);
      assert.strictEqual(r.open.length, 0);
      for (const [id, role] of Object.entries(r.byChamp)) assert.ok(D.champ(id).prio[role] >= 25, `${id} en ${role} (seed ${seed})`);
    }
    firsts.add(g.picks.blue[0]);
  }
  assert.ok(firsts.size >= 4, 'les first picks doivent varier');
});

t('fearless : l\'IA et les conseils ignorent les champions bloqués', () => {
  const s = D.createSeries({ bo: 5, fearless: true });
  for (let k = 0; k < 3; k++) {
    const g = D.currentGame(s);
    const rnd = D.rng(k + 3);
    while (!D.isDone(g)) {
      for (const x of A.suggest(s, g, 8)) assert.strictEqual(D.unavailableReason(s, g, x.id), null);
      D.act(s, A.aiChoice(s, g, rnd));
    }
    D.nextGame(s, k % 2 ? 'me' : 'them', 'blue');
  }
  const picked = s.games.slice(0, 3).flatMap((g) => [...g.picks.blue, ...g.picks.red]);
  assert.strictEqual(new Set(picked).size, 30, '30 champions différents sur 3 parties');
});

t('analyse complète d\'une draft terminée', () => {
  const s = D.createSeries({ bo: 1, side: 'red' });
  const g = D.currentGame(s);
  const rnd = D.rng(11);
  while (!D.isDone(g)) D.act(s, A.aiChoice(s, g, rnd));
  const r = X.analyze(s, g);
  assert.strictEqual(r.side, 'red');
  assert.ok(r.identity.label && r.identity.win);
  assert.strictEqual(r.players.length, 5);
  assert.strictEqual(r.lanes.length, 3);
  assert.strictEqual(r.phases.length, 3);
  assert.strictEqual(r.threats.length, 3);
  assert.ok(r.strengths.length + r.weaknesses.length > 0);
  assert.ok(r.players.every((p) => p.lines.length >= 2));
  const txt = X.toText(r);
  assert.match(txt, /Identité/);
  assert.match(txt, /Teamfight/);
  assert.ok(!/undefined|NaN|\?/.test(txt.replace(/\?\s*$/gm, '')), txt);
});

console.log(`\n${n} tests OK`);
