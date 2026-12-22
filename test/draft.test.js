// Tests du moteur de draft : node test/draft.test.js
const assert = require('assert');
const D = require('../src/shared/draft');

let n = 0;
const t = (name, fn) => {
  fn();
  n++;
  console.log('✓', name);
};

t('ordre officiel des picks et bans (20 étapes)', () => {
  assert.strictEqual(D.ORDER.length, 20);
  const seq = D.ORDER.map((s) => `${s.side[0]}${s.type[0]}`).join(' ');
  assert.strictEqual(seq, 'bb rb bb rb bb rb bp rp rp bp bp rp rb bb rb bb rp bp bp rp');
  assert.deepStrictEqual(D.ORDER.filter((s) => s.type === 'pick').map((s) => s.code), ['B1', 'R1', 'R2', 'B2', 'B3', 'R3', 'R4', 'B4', 'B5', 'R5']);
  assert.strictEqual(D.ORDER[12].phase, 2);
});

t('toutes les données de meta désignent des champions connus', () => {
  const M = D.META;
  const ids = new Set(Object.keys(D.CHAMPS));
  const names = [];
  for (const r of D.ROLES) for (const p of M.tiers[r].split('·')) names.push(p.trim().split(/\s+/)[0]);
  names.push(...M.blindSafe.split(/\s+/), ...M.counterOnly.split(/\s+/));
  for (const w of M.pairs.split(/\s+/)) names.push(...w.split('+'));
  for (const l of M.counters.split('\n')) names.push(...l.replace('>', ' ').trim().split(/\s+/));
  names.push(...Object.keys(M.tips));
  const bad = names.filter(Boolean).filter((x) => !ids.has(x));
  assert.deepStrictEqual(bad, []);
  assert.ok(D.LIST.length >= 170);
});

t('un champion ne peut pas être pris deux fois, ni après un ban', () => {
  const s = D.createSeries({ bo: 1 });
  D.act(s, 'Vi');
  assert.throws(() => D.act(s, 'Vi'), /pas disponible/);
  for (const id of ['Nocturne', 'Ambessa', 'Renata', 'Rumble', 'Orianna']) D.act(s, id);
  assert.throws(() => D.act(s, null), /pick ne peut pas être passé/);
  D.act(s, 'LeeSin');
  assert.strictEqual(D.currentGame(s).picks.blue[0], 'LeeSin');
});

t('un ban peut être passé, et annuler revient en arrière', () => {
  const s = D.createSeries({ bo: 1 });
  D.act(s, null);
  D.act(s, 'Vi');
  const g = D.currentGame(s);
  assert.deepStrictEqual(g.bans, { blue: [null], red: ['Vi'] });
  D.undo(s);
  assert.deepStrictEqual(g.bans.red, []);
  assert.strictEqual(g.step, 1);
});

t('attribution des rôles et échange manuel', () => {
  const a = D.assignRoles(['Kalista', 'Orianna', 'LeeSin', 'Nautilus', 'Rumble']);
  assert.deepStrictEqual(a.byRole, { adc: 'Kalista', mid: 'Orianna', jungle: 'LeeSin', support: 'Nautilus', top: 'Rumble' });
  assert.deepStrictEqual(D.assignRoles(['Jayce']).open.length, 4);
  const g = D.newGame('blue');
  g.picks.blue = ['Jayce', 'Sylas'];
  const before = D.teamRoles(g, 'blue').byChamp;
  D.setRole(g, 'blue', 'Sylas', before.Jayce);
  const after = D.teamRoles(g, 'blue').byChamp;
  assert.strictEqual(after.Sylas, before.Jayce);
  assert.strictEqual(after.Jayce, before.Sylas);
});

function playGame(s, ids) {
  for (const id of ids) D.act(s, id);
}
const GAME1 = ['Vi', 'Nocturne', 'Ambessa', 'Renata', 'Ezreal', 'Cassiopeia', 'LeeSin', 'Orianna', 'Kalista', 'Nautilus', 'Rumble', 'Alistar', 'Qiyana', 'Varus', 'Xayah', 'Rakan', 'JarvanIV', 'Syndra', 'Olaf', 'Gnar'];

t('fearless : les champions joués sont bloqués pour la suite, pas les bans', () => {
  const s = D.createSeries({ bo: 3, fearless: true });
  playGame(s, GAME1);
  assert.ok(D.isDone(D.currentGame(s)));
  D.nextGame(s, 'them', 'red');
  const g2 = D.currentGame(s);
  assert.strictEqual(g2.mySide, 'red');
  assert.match(D.unavailableReason(s, g2, 'LeeSin'), /Fearless \(partie 1\)/);
  assert.match(D.unavailableReason(s, g2, 'Gnar'), /Fearless/);
  assert.strictEqual(D.unavailableReason(s, g2, 'Vi'), null, 'un ban ne bloque pas la suite');
  assert.throws(() => D.act(s, 'Orianna'), /fearless/);
});

t('sans fearless, rien n\'est bloqué d\'une partie à l\'autre', () => {
  const s = D.createSeries({ bo: 3, fearless: false });
  playGame(s, GAME1);
  D.nextGame(s, 'me', 'blue');
  assert.strictEqual(D.unavailableReason(s, D.currentGame(s), 'LeeSin'), null);
});

t('série : fin au bon score, fearless impossible en Bo1', () => {
  assert.strictEqual(D.createSeries({ bo: 1, fearless: true }).fearless, false);
  const s = D.createSeries({ bo: 3, fearless: true });
  playGame(s, GAME1);
  assert.ok(D.nextGame(s, 'me', 'blue'));
  const ids = D.LIST.map((c) => c.id).filter((id) => !GAME1.includes(id));
  const g2 = [];
  const g = D.currentGame(s);
  while (!D.isDone(g)) {
    const id = ids.find((x) => !D.unavailableReason(s, g, x) && !g2.includes(x));
    g2.push(id);
    D.act(s, id);
  }
  assert.strictEqual(D.nextGame(s, 'me', 'blue'), null, '2–0 : série terminée');
  assert.ok(D.seriesOver(s));
  assert.deepStrictEqual(D.score(s), { me: 2, them: 0 });
});

console.log(`\n${n} tests OK`);
