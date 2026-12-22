/* global SD, SDA, SDX */
// Interface de Soryna Draft : réglages, draft pick par pick avec conseils, analyse de la composition.
(function () {
  const D = SD;
  const A = SDA;
  const X = SDX;
  const { ROLES, ROLE_LABEL, SIDE_LABEL, ORDER } = D;
  const DDRAGON = 'https://ddragon.leagueoflegends.com/cdn/16.24.1/img/champion/';
  const AI_DELAY = 650;

  // Pont vers le processus principal, ou stockage du navigateur si on ouvre la page seule.
  const api = window.soryna || {
    info: async () => ({ version: 'web' }),
    getSettings: async () => JSON.parse(localStorage.getItem('sd-settings') || '{}'),
    setSettings: async (p) => {
      const s = { ...JSON.parse(localStorage.getItem('sd-settings') || '{}'), ...p };
      localStorage.setItem('sd-settings', JSON.stringify(s));
      return s;
    },
    getSeries: async () => JSON.parse(localStorage.getItem('sd-series') || 'null'),
    saveSeries: async (s) => localStorage.setItem('sd-series', JSON.stringify(s)),
    copy: async (t) => navigator.clipboard.writeText(t),
  };

  const DEFAULTS = { side: 'blue', bo: 3, fearless: true, ai: true, myName: '', theirName: '' };
  let settings = { ...DEFAULTS };
  let series = null;
  let saved = null;
  const ui = { view: 'setup', selected: null, search: '', role: 'all', aiTimer: null };

  const $ = (sel, el = document) => el.querySelector(sel);
  const main = $('#main');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const name = (id) => (D.champ(id) ? D.champ(id).name : '');
  const initials = (id) => name(id).replace(/[^A-Za-zÀ-ÿ]/g, '').slice(0, 2);
  const portrait = (id, cls = '') => (id ? `<span class="portrait ${cls}">${esc(initials(id))}<img src="${DDRAGON}${id}.png" alt="" loading="lazy" draggable="false"></span>` : `<span class="empty-portrait"></span>`);
  const sideVar = (side) => `--side: var(--${side})`;

  // Portraits indisponibles hors ligne : on garde les initiales.
  document.addEventListener('error', (e) => {
    if (e.target && e.target.tagName === 'IMG') e.target.classList.add('broken');
  }, true);

  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => t.classList.add('hidden'), 2400);
  }

  const game = () => (series ? D.currentGame(series) : null);
  const isMine = (side) => !series.ai || side === game().mySide;
  const persist = () => api.saveSeries(series);

  // ───────── Barre du haut ─────────
  function renderTop() {
    const bar = $('#series-bar');
    const inDraft = ui.view !== 'setup' && series;
    $('#btn-undo').classList.toggle('hidden', !(inDraft && ui.view === 'draft' && game().step > 0));
    $('#btn-restart').classList.toggle('hidden', !(inDraft && ui.view === 'draft' && game().step > 0));
    if (!inDraft) {
      bar.innerHTML = '';
      return;
    }
    const g = game();
    const sc = D.score(series);
    const dots = series.bo > 1
      ? `<span class="dots">${series.games.map((x, i) => `<i class="${x.winner === 'me' ? 'w' : x.winner === 'them' ? 'l' : ''} ${i === series.games.length - 1 ? 'cur' : ''}"></i>`).join('')}${'<i></i>'.repeat(Math.max(0, series.bo - series.games.length))}</span>`
      : '';
    bar.innerHTML = `
      <span class="chip">Bo${series.bo}</span>
      ${series.fearless ? '<span class="chip accent">Fearless</span>' : ''}
      ${series.bo > 1 ? `<span class="chip">Partie ${series.games.length}</span><span class="chip score">${sc.me} – ${sc.them}</span>${dots}` : ''}
      <span class="chip" style="border-color: var(--${g.mySide})">Toi : côté ${SIDE_LABEL[g.mySide]}</span>`;
  }

  // ───────── Réglages ─────────
  function seg(id, options, value, cls = '') {
    return `<div class="seg big" data-seg="${id}">${options.map(([v, label, extra]) => `<button data-v="${v}" class="${String(v) === String(value) ? 'active' : ''} ${extra || ''} ${cls}">${label}</button>`).join('')}</div>`;
  }

  function renderSetup() {
    ui.view = 'setup';
    const s = settings;
    const canResume = saved && saved.games && saved.games.length && !D.currentGame(saved).winner;
    main.innerHTML = `
      <div class="setup">
        <h1>Nouvelle draft</h1>
        <p class="lead">Simule une draft en mode tournoi, dans l'ordre officiel des picks et des bans. À chaque étape, Soryna Draft te conseille les champions que prendrait une équipe pro, et explique pourquoi. Une fois la draft terminée, analyse ta composition : forces, faiblesses, temps forts et plan de jeu.</p>
        <div class="card">
          <div class="opt"><b>Ton côté</b><div>${seg('side', [['blue', 'Côté bleu', 'side-blue'], ['red', 'Côté rouge', 'side-red']], s.side)}
            <div class="hint">Bleu a le first pick et le dernier ban. Rouge a le double pick de la phase 1 et le dernier pick, souvent un contre.</div></div></div>
          <div class="opt"><b>Format</b><div>${seg('bo', [[1, 'Bo1'], [3, 'Bo3'], [5, 'Bo5']], s.bo)}
            <div class="hint">En Bo3 et Bo5, tu enchaînes les drafts de la série. Après chaque partie, l'équipe qui a perdu choisit son côté.</div></div></div>
          <div class="opt"><b>Fearless</b><div><label class="toggle"><input type="checkbox" id="fearless" ${s.fearless && s.bo > 1 ? 'checked' : ''} ${s.bo === 1 ? 'disabled' : ''}> Fearless draft</label>
            <div class="hint">${s.bo === 1 ? 'Disponible en Bo3 et Bo5.' : 'Un champion joué dans une partie de la série, par l\'une ou l\'autre équipe, ne peut plus être choisi dans les suivantes.'}</div></div></div>
          <div class="opt"><b>Adversaire</b><div>${seg('ai', [['1', 'Joué par l\'IA'], ['0', 'Je joue les deux côtés']], s.ai ? '1' : '0')}
            <div class="hint">L'IA drafte comme une équipe pro, avec un peu de variété. En mode manuel, tu fais aussi les choix adverses, et les conseils suivent le côté qui joue.</div></div></div>
          <div class="opt"><b>Noms des équipes</b><div class="names">
            <input class="input" id="my-name" maxlength="24" placeholder="Mon équipe" value="${esc(s.myName)}">
            <input class="input" id="their-name" maxlength="24" placeholder="Adversaire" value="${esc(s.theirName)}"></div></div>
        </div>
        <div class="setup-actions">
          <button class="btn btn-primary btn-xl" id="start">Lancer la draft</button>
          <span class="muted small">Conseils fondés sur la meta pro : ${esc(D.META.label)}</span>
        </div>
        ${canResume ? `<div class="card resume"><div><b class="display" style="font-size:16px">Série en cours</b><div class="muted small" style="margin-top:4px">Bo${saved.bo}${saved.fearless ? ' fearless' : ''} · partie ${saved.games.length} · ${D.score(saved).me} – ${D.score(saved).them}</div></div><button class="btn" id="resume">Reprendre</button></div>` : ''}
      </div>`;

    main.querySelectorAll('[data-seg]').forEach((el) => {
      el.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        const k = el.dataset.seg;
        if (k === 'side') settings.side = b.dataset.v;
        if (k === 'bo') settings.bo = Number(b.dataset.v);
        if (k === 'ai') settings.ai = b.dataset.v === '1';
        readNames();
        renderSetup();
      });
    });
    $('#fearless').addEventListener('change', (e) => (settings.fearless = e.target.checked));
    $('#start').addEventListener('click', start);
    const r = $('#resume');
    if (r) r.addEventListener('click', () => {
      series = saved;
      ui.view = 'draft';
      render();
    });
    renderTop();
  }
  function readNames() {
    const a = $('#my-name');
    const b = $('#their-name');
    if (a) settings.myName = a.value.trim();
    if (b) settings.theirName = b.value.trim();
  }

  function start() {
    readNames();
    api.setSettings(settings);
    series = D.createSeries({ ...settings, myName: settings.myName || undefined, theirName: settings.theirName || undefined });
    ui.selected = null;
    ui.search = '';
    ui.role = 'all';
    ui.view = 'draft';
    persist();
    render();
  }

  // ───────── Draft ─────────
  function timeline(g) {
    let html = '';
    ORDER.forEach((s, i) => {
      if (i === 6 || i === 12 || i === 16) html += '<span class="tl-gap"></span>';
      const cls = [s.type, i < g.step ? 'done' : '', i === g.step ? 'now' : ''].join(' ');
      html += `<span class="tl-step ${cls}" style="${sideVar(s.side)}" title="${esc(s.label)}">${s.type === 'ban' ? '⊘' : s.code}</span>`;
    });
    return `<div class="timeline">${html}</div>`;
  }

  function teamCol(g, side) {
    const step = D.stepOf(g);
    const mine = side === g.mySide;
    const title = mine ? series.names.me : series.names.them;
    const tag = mine ? '<span class="tag me">Toi</span>' : `<span class="tag">${series.ai ? 'IA' : 'Adversaire'}</span>`;
    const bans = [0, 1, 2, 3, 4].map((i) => {
      const id = g.bans[side][i];
      const now = step && step.type === 'ban' && step.side === side && g.bans[side].length === i;
      if (i < g.bans[side].length) return `<div class="ban filled" title="${esc(id ? name(id) : 'Pas de ban')}">${id ? portrait(id) : '—'}</div>`;
      const prev = now && ui.selected ? portrait(ui.selected) : '';
      return `<div class="ban ${now ? 'now' : ''}">${prev}</div>`;
    }).join('');
    const asg = D.teamRoles(g, side);
    const codes = ORDER.filter((s) => s.side === side && s.type === 'pick').map((s) => s.code);
    const editable = isMine(side);
    const picks = [0, 1, 2, 3, 4].map((i) => {
      const id = g.picks[side][i];
      const now = step && step.type === 'pick' && step.side === side && g.picks[side].length === i;
      if (id) {
        const role = asg.byChamp[id];
        const roleHtml = editable
          ? `<select data-role="${side}:${id}" title="Changer le rôle">${ROLES.map((r) => `<option value="${r}" ${r === role ? 'selected' : ''}>${ROLE_LABEL[r]}</option>`).join('')}</select>`
          : `<span class="role">${ROLE_LABEL[role] || ''}</span>`;
        return `<div class="slot">${portrait(id)}<div class="who"><b>${esc(name(id))}</b>${roleHtml}</div><span class="code">${codes[i]}</span></div>`;
      }
      if (now && ui.selected) return `<div class="slot now preview">${portrait(ui.selected)}<div class="who"><b>${esc(name(ui.selected))}</b><span class="role muted">Sélectionné</span></div><span class="code">${codes[i]}</span></div>`;
      return `<div class="slot ${now ? 'now' : ''}">${portrait(null)}<div class="who"><span class="muted">${now ? 'En cours…' : ''}</span></div><span class="code">${codes[i]}</span></div>`;
    }).join('');
    return `<section class="team" style="${sideVar(side)}">
      <div class="team-head"><h3>${esc(title)}</h3>${tag}</div>
      <div class="bans">${bans}</div>
      <div class="picks">${picks}</div>
    </section>`;
  }

  function reasonsHtml(reasons, n = 3) {
    return `<ul class="reasons">${reasons.slice(0, n).map((r) => `<li class="${r.info ? 'info' : r.w < 0 ? 'neg' : ''}">${esc(r.txt)}</li>`).join('')}</ul>`;
  }

  function centerCol(g) {
    const step = D.stepOf(g);
    if (!step) return doneCol(g);
    const me = isMine(step.side);
    const who = series.ai ? (me ? 'À toi' : 'L\'adversaire choisit') : `Au tour de ${step.side === g.mySide ? series.names.me : series.names.them}`;
    const advice = A.stepAdvice(series, g);
    const banner = `<div class="banner" style="${sideVar(step.side)}">
      <div class="what"><h2>${step.type === 'ban' ? 'Ban' : 'Pick'} ${step.n} · <em>côté ${SIDE_LABEL[step.side]}</em> <span class="muted" style="font-size:15px">— ${esc(who)}</span></h2><p>${esc(advice)}</p></div>
      ${me ? '' : '<span class="thinking"><i></i><i></i><i></i></span>'}
    </div>`;
    if (!me) return `${banner}<div class="pool"><div class="grid" id="grid"></div></div>`;

    const sugg = A.suggest(series, g, 6);
    const sugHtml = sugg.map((s, i) => `<button class="sug ${ui.selected === s.id ? 'sel' : ''}" data-pick="${s.id}">
        ${portrait(s.id)}
        <div class="body"><div class="top"><span class="n">${i + 1}</span><b>${esc(name(s.id))}</b><span class="r">${step.type === 'ban' ? 'ban · ' : ''}${ROLE_LABEL[s.role] || ''}</span></div>
        <div class="bar"><i style="width:${s.pct}%"></i></div>${reasonsHtml(s.reasons, 2)}</div>
      </button>`).join('');

    let confirm = '';
    if (ui.selected) {
      const sel = sugg.find((s) => s.id === ui.selected) || explain(g, step, ui.selected);
      confirm = `<div class="confirm">${portrait(ui.selected)}
        <div class="who"><b>${esc(name(ui.selected))}</b>${sel && sel.role ? ` <span class="muted">· ${step.type === 'ban' ? 'ban' : ROLE_LABEL[sel.role]}</span>` : ''}${sel && sel.reasons && sel.reasons.length ? reasonsHtml(sel.reasons, 3) : '<div class="muted small">Hors des conseils pour cette étape.</div>'}</div>
        <button class="btn btn-primary btn-xl" id="lock">${step.type === 'ban' ? 'Bannir' : 'Verrouiller'}</button>
      </div>`;
    }
    return `${banner}
      <div class="section-title">${step.type === 'ban' ? 'Bans conseillés' : 'Picks conseillés'} <span class="muted">clique pour sélectionner, double-clique pour valider</span></div>
      <div class="suggest">${sugHtml || '<span class="muted">Aucun conseil disponible.</span>'}</div>
      ${confirm}
      <div class="pool">
        <div class="pool-tools">
          <input class="input" id="search" placeholder="Rechercher un champion…" value="${esc(ui.search)}">
          <div class="seg" id="role-filter">${[['all', 'Tous'], ...ROLES.map((r) => [r, ROLE_LABEL[r]])].map(([v, l]) => `<button data-v="${v}" class="${ui.role === v ? 'active' : ''}">${l}</button>`).join('')}</div>
          <span class="spacer"></span>
          ${step.type === 'ban' ? '<button class="btn btn-sm" id="skip-ban" title="Ne bannir personne à cette étape">Pas de ban</button>' : ''}
        </div>
        <div class="grid" id="grid"></div>
      </div>`;
  }

  /** Raisons pour un champion choisi hors des conseils. */
  function explain(g, step, id) {
    if (step.type !== 'pick') return null;
    const ctx = A.context(series, g, step.side);
    return A.scorePick(ctx, D.champ(id));
  }

  function renderGrid() {
    const el = $('#grid');
    if (!el) return;
    const g = game();
    const step = D.stepOf(g);
    const me = step && isMine(step.side);
    const q = ui.search.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const sugg = me ? new Set(A.suggest(series, g, 6).map((s) => s.id)) : new Set();
    const list = D.LIST.filter((c) => {
      if (q && !c.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q)) return false;
      if (ui.role !== 'all' && c.prio[ui.role] < 40) return false;
      return true;
    });
    el.innerHTML = list.map((c) => {
      const why = D.unavailableReason(series, g, c.id);
      const fear = why && why.startsWith('Fearless');
      return `<button class="champ ${why ? 'off' : ''} ${fear ? 'fearless' : ''} ${ui.selected === c.id ? 'sel' : ''}" data-id="${c.id}" ${why || !me ? 'disabled' : ''} title="${esc(c.name)}${why ? ` — ${esc(why)}` : ''}">
        ${portrait(c.id)}<span class="nm">${esc(c.name)}</span>${why ? `<span class="why">${esc(fear ? 'Fearless' : why)}</span>` : ''}${sugg.has(c.id) ? '<span class="star">★</span>' : ''}
      </button>`;
    }).join('') || '<span class="muted">Aucun champion.</span>';
  }

  function doneCol(g) {
    const r = X.analyze(series, g);
    const over = D.seriesOver(series) || series.games.length >= series.bo;
    const more = series.bo > 1 && !over;
    return `<div class="done">
      <div class="card done-card">
        <div class="kicker">Draft terminée</div>
        <h2>${esc(r.identity.label)}</h2>
        <p>Ta composition veut ${esc(r.identity.win)} Vérifie les rôles à gauche et à droite si besoin, puis ouvre l'analyse complète.</p>
        <div class="done-actions">
          <button class="btn btn-primary btn-xl" id="open-report">Comprendre ma composition</button>
          ${more ? '<button class="btn btn-xl" id="next-game">Partie suivante →</button>' : ''}
          ${series.bo > 1 && !more && series.games.length > 0 ? '<button class="btn btn-xl" id="end-series">Résultat de la série</button>' : ''}
          ${series.bo === 1 ? '<button class="btn btn-xl" id="again">Nouvelle draft</button>' : ''}
        </div>
      </div>
      <div class="quick">
        <div class="card"><h4>Tes forces</h4>${r.strengths.slice(0, 3).map((s) => `<p>✓ ${esc(s)}</p>`).join('') || '<p class="muted">Rien de marquant.</p>'}</div>
        <div class="card"><h4>À surveiller</h4>${r.weaknesses.slice(0, 3).map((s) => `<p>! ${esc(s)}</p>`).join('') || '<p class="muted">Pas de faiblesse marquée.</p>'}</div>
      </div>
      <div class="card"><h4 class="kicker" style="margin-bottom:6px">Leur plan : ${esc(r.enemy.label)}</h4><p class="muted" style="margin:0;line-height:1.5">${esc(r.enemy.counter)}</p></div>
    </div>`;
  }

  function renderDraft() {
    const g = game();
    const step = D.stepOf(g);
    const sides = ['blue', 'red'];
    main.innerHTML = `<div class="draft">
      ${timeline(g)}
      ${teamCol(g, sides[0])}
      <section class="center">${centerCol(g)}</section>
      ${teamCol(g, sides[1])}
    </div>`;
    renderGrid();
    bindDraft();
    renderTop();
    scheduleAi(step);
  }

  function bindDraft() {
    main.querySelectorAll('[data-pick]').forEach((b) => {
      b.addEventListener('click', () => select(b.dataset.pick));
      b.addEventListener('dblclick', () => lock(b.dataset.pick));
    });
    const grid = $('#grid');
    if (grid) {
      grid.addEventListener('click', (e) => {
        const b = e.target.closest('.champ');
        if (b && !b.disabled) select(b.dataset.id);
      });
      grid.addEventListener('dblclick', (e) => {
        const b = e.target.closest('.champ');
        if (b && !b.disabled) lock(b.dataset.id);
      });
    }
    const search = $('#search');
    if (search) {
      search.addEventListener('input', () => {
        ui.search = search.value;
        renderGrid();
      });
      search.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          const first = $('#grid .champ:not(.off)');
          if (ui.selected) lock(ui.selected);
          else if (first) select(first.dataset.id);
          e.stopPropagation();
        }
      });
    }
    const rf = $('#role-filter');
    if (rf) rf.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      ui.role = b.dataset.v;
      rf.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
      renderGrid();
    });
    const lk = $('#lock');
    if (lk) lk.addEventListener('click', () => lock(ui.selected));
    const sk = $('#skip-ban');
    if (sk) sk.addEventListener('click', () => lock(null));
    main.querySelectorAll('[data-role]').forEach((s) => s.addEventListener('change', () => {
      const [side, id] = s.dataset.role.split(':');
      D.setRole(game(), side, id, s.value);
      persist();
      renderDraft();
    }));
    const on = (id, fn) => {
      const el = $(`#${id}`);
      if (el) el.addEventListener('click', fn);
    };
    on('open-report', () => {
      ui.view = 'report';
      render();
    });
    on('next-game', nextGameModal);
    on('end-series', nextGameModal);
    on('again', () => {
      settings.side = game().mySide;
      start();
    });
  }

  function select(id) {
    ui.selected = id;
    const searchFocused = document.activeElement && document.activeElement.id === 'search';
    renderDraft();
    if (searchFocused) {
      const s = $('#search');
      s.focus();
      s.setSelectionRange(s.value.length, s.value.length);
    }
  }

  function lock(id) {
    const g = game();
    const step = D.stepOf(g);
    if (!step || !isMine(step.side)) return;
    if (id === undefined || (id === null && step.type === 'pick')) return;
    try {
      D.act(series, id);
    } catch (err) {
      toast(err.message);
      return;
    }
    ui.selected = null;
    ui.search = '';
    persist();
    renderDraft();
  }

  function scheduleAi(step) {
    clearTimeout(ui.aiTimer);
    if (!step || isMine(step.side) || ui.view !== 'draft') return;
    ui.aiTimer = setTimeout(() => {
      const g = game();
      const s = D.stepOf(g);
      if (!s || isMine(s.side)) return;
      D.act(series, A.aiChoice(series, g));
      persist();
      renderDraft();
    }, AI_DELAY);
  }

  function undo() {
    if (ui.view !== 'draft' || !series) return;
    clearTimeout(ui.aiTimer);
    const g = game();
    if (!g.step) return;
    D.undo(series);
    // Contre l'IA, on revient jusqu'à ta dernière action.
    while (series.ai && g.step > 0 && !isMine(D.stepOf(g).side)) D.undo(series);
    ui.selected = null;
    persist();
    renderDraft();
  }

  function restartGame() {
    const g = game();
    modal(`<h2>Recommencer la partie ?</h2><p>Les picks et les bans de cette partie seront effacés. Les parties précédentes de la série sont conservées.</p>
      <div class="modal-actions"><button class="btn" data-close>Annuler</button><button class="btn btn-primary" id="m-ok">Recommencer</button></div>`, (box) => {
      $('#m-ok', box).addEventListener('click', () => {
        series.games[series.games.length - 1] = D.newGame(g.mySide);
        ui.selected = null;
        closeModal();
        persist();
        renderDraft();
      });
    });
  }

  // ───────── Série ─────────
  function nextGameModal() {
    const g = game();
    let winner = null;
    let side = g.mySide === 'blue' ? 'red' : 'blue';
    const draw = (box) => {
      const sc = D.score(series);
      const after = { me: sc.me + (winner === 'me' ? 1 : 0), them: sc.them + (winner === 'them' ? 1 : 0) };
      const need = D.WINS_NEEDED[series.bo];
      const ends = winner && (after.me >= need || after.them >= need || series.games.length >= series.bo);
      box.innerHTML = `<h2>Résultat de la partie ${series.games.length}</h2>
        <p>Qui a gagné ? En pro, l'équipe qui a perdu choisit son côté pour la partie suivante.</p>
        <div class="opt"><b>Vainqueur</b>${seg('win', [['me', esc(series.names.me)], ['them', esc(series.names.them)]], winner || '')}</div>
        ${winner && !ends ? `<div class="opt"><b>Ton côté ensuite</b><div>${seg('side', [['blue', 'Côté bleu', 'side-blue'], ['red', 'Côté rouge', 'side-red']], side)}
          <div class="hint">${winner === 'them' ? 'Tu as perdu : à toi de choisir.' : 'Tu as gagné : l\'adversaire choisit. Indique le côté qu\'il te laisse.'}</div></div></div>` : ''}
        ${ends ? `<p style="margin-top:12px"><b>Série terminée : ${after.me} – ${after.them}</b>${after.me > after.them ? ', victoire !' : '.'}</p>` : ''}
        <div class="modal-actions"><button class="btn" data-close>Annuler</button>
          <button class="btn btn-primary" id="m-ok" ${winner ? '' : 'disabled'}>${ends ? 'Terminer la série' : `Lancer la partie ${series.games.length + 1}`}</button></div>`;
      box.querySelectorAll('[data-seg]').forEach((el) => el.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (el.dataset.seg === 'win') winner = b.dataset.v;
        else side = b.dataset.v;
        draw(box);
      }));
      box.querySelector('[data-close]').addEventListener('click', closeModal);
      $('#m-ok', box).addEventListener('click', () => {
        const next = D.nextGame(series, winner, side);
        closeModal();
        persist();
        if (next) {
          ui.selected = null;
          ui.view = 'draft';
          render();
          toast(`Partie ${series.games.length} : tu es côté ${SIDE_LABEL[side].toLowerCase()}.`);
        } else seriesResult();
      });
    };
    modal('', draw);
  }

  function seriesResult() {
    const sc = D.score(series);
    const played = series.games.map((g, i) => {
      const mine = D.teamRoles(g, g.mySide);
      return `<p style="margin:0 0 6px"><b>Partie ${i + 1}</b> · ${g.winner === 'me' ? 'victoire' : g.winner === 'them' ? 'défaite' : '—'} · côté ${SIDE_LABEL[g.mySide].toLowerCase()} · <span class="muted">${ROLES.map((r) => name(mine.byRole[r])).filter(Boolean).join(', ')}</span></p>`;
    }).join('');
    modal(`<h2>Série terminée : ${sc.me} – ${sc.them}</h2><p>${sc.me > sc.them ? 'Victoire de ' + esc(series.names.me) + ' !' : 'Victoire de ' + esc(series.names.them) + '.'}</p>${played}
      <div class="modal-actions"><button class="btn" data-close>Fermer</button><button class="btn btn-primary" id="m-ok">Nouvelle série</button></div>`, (box) => {
      $('#m-ok', box).addEventListener('click', () => {
        closeModal();
        series = null;
        saved = null;
        api.saveSeries(null);
        renderSetup();
      });
    });
  }

  // ───────── Analyse ─────────
  function renderReport() {
    const g = game();
    const r = X.analyze(series, g);
    const mySide = g.mySide;
    const theirSide = D.other(mySide);
    const compHtml = (t, side, label) => `<div class="card comp" style="${sideVar(side)}"><h4>${esc(label)} <span class="tag">côté ${SIDE_LABEL[side].toLowerCase()}</span></h4>
      <div class="line">${t.players.map((p) => `<div class="mem">${portrait(p.c.id)}<span>${esc(p.c.name)}</span><small>${ROLE_LABEL[p.role]}</small></div>`).join('')}</div></div>`;
    const li = (arr) => (arr.length ? `<ul>${arr.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="empty">Rien de marquant.</p>');
    const max = 3;
    const curve = `<div class="curve">${r.curve.map((c) => `<div class="ph"><div class="bars"><i style="--c: var(--blue); height:${(c.me / max) * 100}%" title="${esc(series.names.me)} : ${c.me.toFixed(1)}"></i><i style="--c: var(--red); height:${(c.them / max) * 100}%" title="${esc(series.names.them)} : ${c.them.toFixed(1)}"></i></div><span>${c.label}</span></div>`).join('')}</div>
      <div class="legend"><span><i style="--c: var(--blue)"></i>${esc(series.names.me)}</span><span><i style="--c: var(--red)"></i>${esc(series.names.them)}</span></div>`;
    const top = Math.max(6, ...r.scores.map((s) => Math.max(s.me, s.them)));
    const cmp = `<div class="cmp">${r.scores.map((s) => `<div class="r"><div class="h l"><i style="--c: var(--blue); width:${(s.me / top) * 100}%"></i></div><span>${s.label}</span><div class="h"><i style="--c: var(--red); width:${(s.them / top) * 100}%"></i></div></div>`).join('')}</div>`;
    const VERDICT = { win: 'Favorable', even: 'Équilibrée', lose: 'Difficile' };
    const lanes = r.lanes.map((l) => {
      const a = Array.isArray(l.a) ? l.a : [l.a];
      const b = Array.isArray(l.b) ? l.b : [l.b];
      return `<div class="card lane-card"><div class="vs">${a.map((c) => portrait(c.id)).join('')}<span class="x">VS</span>${b.map((c) => portrait(c.id)).join('')}<span class="verdict ${l.verdict}">${VERDICT[l.verdict]}</span></div>
        <div><div class="kicker">${l.role === 'bot' ? 'Bot lane' : ROLE_LABEL[l.role]} · ${esc(a.map((c) => c.name).join(' + '))} contre ${esc(b.map((c) => c.name).join(' + '))}</div></div>
        <p>${esc(l.text)}</p>${l.why.length ? `<div class="why">${esc(l.why.join(' · '))}</div>` : ''}</div>`;
    }).join('');
    const phases = r.phases.map((p) => `<div class="card blk phase"><div class="kicker">${esc(p.sub)}</div><h3>${esc(p.title)}</h3>${li(p.items)}</div>`).join('');
    const threats = r.threats.map((t) => `<div class="card threat">${portrait(t.c.id)}<div><b>${esc(t.c.name)}</b> <span class="muted small">${ROLE_LABEL[t.role] || ''}</span><p>${esc(t.how)}</p>${t.tip ? `<div class="tip">${esc(t.tip)}</div>` : ''}</div></div>`).join('');
    const players = r.players.map((p) => `<div class="card player"><div class="hd">${portrait(p.c.id)}<div><small>${ROLE_LABEL[p.role]}</small><b>${esc(p.c.name)}</b></div></div>
      <div class="jobs">${esc(p.jobs)}</div>${p.lines.map((x) => `<p>${esc(x)}</p>`).join('')}${p.tip ? `<p class="tip">${esc(p.tip)}</p>` : ''}</div>`).join('');

    main.innerHTML = `<div class="report">
      <div class="report-head"><button class="btn" id="back">← Retour à la draft</button><h1>Comprendre ma composition</h1><button class="btn" id="copy">Copier le plan</button></div>
      <div class="comps">${compHtml(r.me, mySide, series.names.me)}${compHtml(r.them, theirSide, series.names.them)}</div>
      <div class="identity">
        <div class="card"><div class="kicker">Identité de ta composition</div><h2>${esc(r.identity.label)}</h2><p>Ta condition de victoire : ${esc(r.identity.win)}${r.identity.second ? ` Plan secondaire : ${esc(r.identity.second.toLowerCase())}.` : ''}</p></div>
        <div class="card"><div class="kicker">Leur plan : ${esc(r.enemy.label)}</div><p style="margin-top:8px">Ils veulent ${esc(r.enemy.win)}</p><p style="margin-top:8px"><b>Comment le casser :</b> ${esc(r.enemy.counter)}</p></div>
      </div>
      <div class="cols2"><div class="card blk good"><h3>Forces</h3>${li(r.strengths)}</div><div class="card blk bad"><h3>Faiblesses</h3>${li(r.weaknesses)}</div></div>
      <div class="cols2">
        <div class="card blk"><h3>Temps forts <span class="muted">force moyenne par phase</span></h3>${curve}${li(r.spikes)}</div>
        <div class="card blk"><h3>Profil comparé</h3>${cmp}</div>
      </div>
      <div><div class="section-title" style="margin-bottom:10px">Les lanes</div><div class="cols3">${lanes}</div></div>
      <div><div class="section-title" style="margin-bottom:10px">Plan de jeu</div><div class="cols3">${phases}</div></div>
      <div class="cols2"><div class="card blk"><h3>Teamfight</h3>${li(r.fight)}</div><div class="card blk"><h3>Objectifs</h3>${li(r.objectives)}</div></div>
      <div><div class="section-title" style="margin-bottom:10px">Menaces adverses</div><div class="cols3">${threats}</div></div>
      <div><div class="section-title" style="margin-bottom:10px">Tes joueurs</div><div class="players">${players}</div></div>
      ${r.items.length ? `<div class="card blk"><h3>Objets à adapter</h3>${li(r.items)}</div>` : ''}
      <p class="muted small">Analyse fondée sur les profils des champions et la meta pro (${esc(D.META.label)}). Ce sont des repères de coach, à adapter à ton équipe et au patch.</p>
    </div>`;
    $('#back').addEventListener('click', () => {
      ui.view = 'draft';
      render();
    });
    $('#copy').addEventListener('click', async () => {
      await api.copy(X.toText(r));
      toast('Plan copié : prêt à coller sur Discord.');
    });
    main.scrollTop = 0;
    renderTop();
  }

  // ───────── Modale ─────────
  function modal(html, bind) {
    const m = $('#modal');
    m.innerHTML = `<div class="modal-box">${html}</div>`;
    m.classList.remove('hidden');
    const box = m.firstElementChild;
    box.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeModal));
    if (bind) bind(box);
  }
  function closeModal() {
    $('#modal').classList.add('hidden');
    $('#modal').innerHTML = '';
  }
  $('#modal').addEventListener('click', (e) => {
    if (e.target.id === 'modal') closeModal();
  });

  // ───────── Général ─────────
  function render() {
    if (!series || ui.view === 'setup') return renderSetup();
    if (ui.view === 'report') return renderReport();
    return renderDraft();
  }

  $('#btn-new').addEventListener('click', () => {
    clearTimeout(ui.aiTimer);
    if (series) saved = series;
    ui.view = 'setup';
    renderSetup();
  });
  $('#btn-undo').addEventListener('click', undo);
  $('#btn-restart').addEventListener('click', restartGame);
  document.addEventListener('keydown', (e) => {
    if (!$('#modal').classList.contains('hidden')) {
      if (e.key === 'Escape') closeModal();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && document.activeElement.tagName !== 'INPUT') {
      e.preventDefault();
      undo();
    } else if (e.key === 'Enter' && ui.view === 'draft' && ui.selected && document.activeElement.tagName !== 'INPUT') {
      lock(ui.selected);
    } else if (e.key === 'Escape' && ui.view === 'draft' && ui.selected) {
      select(null);
    }
  });

  (async function init() {
    $('#meta-label').textContent = `Meta pro : ${D.META.label}`;
    try {
      const info = await api.info();
      $('#app-version').textContent = /^\d/.test(info.version) ? `v${info.version}` : '';
    } catch {
      /* rien */
    }
    settings = { ...DEFAULTS, ...(await api.getSettings()) };
    saved = await api.getSeries();
    if (saved && (!saved.games || !saved.games.length)) saved = null;
    renderSetup();
  })();
})();
