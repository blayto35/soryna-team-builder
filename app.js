let deferredInstallPrompt = null;

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
});

const roles = [
  { id: "top", label: "Top", icon: "top" },
  { id: "jungle", label: "Jungle", icon: "jungle" },
  { id: "mid", label: "Mid", icon: "mid" },
  { id: "adc", label: "ADC", icon: "adc" },
  { id: "support", label: "Support", icon: "support" },
];

const championTraits = {
  Ornn: ["engage", "tank", "teamfight"],
  Gnar: ["engage", "teamfight", "poke"],
  Renekton: ["early", "engage", "physical"],
  Camille: ["pick", "physical", "split"],
  Malphite: ["engage", "tank", "teamfight"],
  Aatrox: ["physical", "teamfight", "sustain"],
  Sejuani: ["engage", "tank", "pick"],
  Vi: ["pick", "physical", "engage"],
  JarvanIV: ["engage", "physical", "teamfight"],
  XinZhao: ["early", "physical", "engage"],
  Lillia: ["magic", "teamfight", "engage"],
  Viego: ["physical", "reset", "early"],
  Orianna: ["magic", "teamfight", "engage"],
  Ahri: ["magic", "pick", "mobility"],
  Syndra: ["magic", "pick", "poke"],
  Yasuo: ["physical", "teamfight", "mobility"],
  Azir: ["magic", "teamfight", "scaling"],
  Akali: ["magic", "pick", "mobility"],
  Jinx: ["physical", "scaling", "teamfight"],
  Ashe: ["physical", "pick", "utility"],
  Kaisa: ["physical", "magic", "mobility"],
  Caitlyn: ["physical", "poke", "early"],
  Xayah: ["physical", "teamfight", "selfpeel"],
  MissFortune: ["physical", "teamfight", "poke"],
  Alistar: ["engage", "tank"],
  Blitzcrank: ["engage", "pick"],
  Leona: ["engage", "tank"],
  Thresh: ["engage", "peel", "pick"],
  Rell: ["engage", "tank", "teamfight"],
  Nautilus: ["engage", "tank", "pick"],
  Lulu: ["peel", "scaling", "utility"],
  Nami: ["peel", "magic", "utility"],
  Braum: ["peel", "tank", "teamfight"],
  Rakan: ["engage", "peel", "mobility"],
};

function inferChampionRole(champion) {
  const rankedRoles = roles
    .map((role) => ({ id: role.id, pickRate: champion.pickRates[role.id] }))
    .filter((role) => role.pickRate !== null)
    .sort((a, b) => b.pickRate - a.pickRate);
  if (rankedRoles.length) return rankedRoles[0].id;
  if (champion.classes.includes("Marksman")) return "adc";
  if (champion.classes.includes("Support")) return "support";
  if (champion.classes.includes("Mage") || champion.classes.includes("Assassin")) return "mid";
  if (champion.classes.includes("Fighter") || champion.classes.includes("Tank")) return "top";
  return "mid";
}

function inferChampionTraits(classes) {
  const tags = [];
  if (classes.includes("Mage")) tags.push("magic");
  if (classes.some((championClass) => ["Assassin", "Fighter", "Marksman"].includes(championClass))) tags.push("physical");
  if (classes.includes("Tank")) tags.push("tank");
  return tags;
}

const champions = window.SORYNA_CHAMPION_DATA.champions.map((champion) => ({
  ...champion,
  role: inferChampionRole(champion),
  tags: championTraits[champion.id] || inferChampionTraits(champion.classes),
}));

const MIN_SUPPORT_PICK_RATE = 1;
const emptyTeam = () => Object.fromEntries(roles.map((role) => [role.id, null]));
const state = { team: emptyTeam(), role: "all", position: null, query: "" };
const themeToggle = document.querySelector("#theme-toggle");
const themeToggleLabel = document.querySelector("#theme-toggle-label");
const themeColor = document.querySelector('meta[name="theme-color"]');
const imageUrl = (champion) => `https://ddragon.leagueoflegends.com/cdn/16.24.1/img/champion/${champion.id}.png`;
const championById = (id) => champions.find((champion) => champion.id === id);
const picked = () => Object.values(state.team).filter(Boolean).map(championById).filter(Boolean);

function applyTheme(theme) {
  const isDark = theme === "dark";
  document.documentElement.dataset.theme = theme;
  themeToggleLabel.textContent = isDark ? "Mode clair" : "Mode sombre";
  themeToggle.setAttribute("aria-label", isDark ? "Passer au thème clair" : "Passer au thème sombre");
  themeColor.content = isDark ? "#111116" : "#f5f5f7";
}

applyTheme(localStorage.getItem("soryna-theme") === "light" ? "light" : "dark");

themeToggle.addEventListener("click", () => {
  const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  localStorage.setItem("soryna-theme", nextTheme);
  applyTheme(nextTheme);
});

function getTargetRole() {
  return state.position
    || (state.role !== "all" ? state.role : roles.find((role) => !state.team[role.id])?.id)
    || "top";
}

function sortByPickRate(role, a, b) {
  if (!role) return a.name.localeCompare(b.name);
  const aRate = a.pickRates[role];
  const bRate = b.pickRates[role];
  if (aRate === null && bRate !== null) return 1;
  if (bRate === null && aRate !== null) return -1;
  return (bRate ?? 0) - (aRate ?? 0) || a.name.localeCompare(b.name);
}

function formatContributionScore(score) {
  return `Apport ${score} %`;
}

function getRoleFitScores(role) {
  const maximumPickRate = Math.max(...champions.map((champion) => champion.pickRates[role] ?? 0));
  return new Map(champions.map((champion) => {
    const pickRate = champion.pickRates[role];
    const score = pickRate === null || maximumPickRate === 0
      ? champion.role === role ? 40 : 0
      : 50 + Math.round((pickRate / maximumPickRate) * 49);
    return [champion.id, score];
  }));
}

function getRecommendations() {
  const selectedIds = new Set(Object.values(state.team).filter(Boolean));
  const team = picked();
  const selectedRoles = new Set(roles.filter((role) => state.team[role.id]).map((role) => role.id));
  const missingRoles = roles.filter((role) => !selectedRoles.has(role.id));
  const targetRole = getTargetRole();
  if (team.length === 0) {
    const hasRoleFocus = state.role !== "all" || Boolean(state.position);
    const roleFitScores = hasRoleFocus ? getRoleFitScores(targetRole) : null;
    return champions
      .map((champion) => ({ ...champion, score: roleFitScores?.get(champion.id) ?? 0 }))
      .sort((a, b) => roleFitScores
        ? b.score - a.score || a.name.localeCompare(b.name)
        : sortByPickRate(targetRole, a, b));
  }
  const tags = new Set(team.flatMap((champion) => champion.tags));
  const magic = team.filter((champion) => champion.tags.includes("magic")).length;
  const physical = team.filter((champion) => champion.tags.includes("physical")).length;

  return champions
    .filter((champion) => !selectedIds.has(champion.id))
    .map((champion) => {
      let score = champion.role === targetRole ? 58 : missingRoles.some((role) => role.id === champion.role) ? 26 : 0;
      const synergies = champion.tags.filter((tag) => tags.has(tag)).length;
      score += Math.min(20, synergies * 7);
      if (champion.tags.includes("engage") && !tags.has("engage")) score += 12;
      if (champion.tags.includes("tank") && team.filter((ally) => ally.tags.includes("tank")).length === 0) score += 7;
      if (champion.tags.includes("magic") && physical > magic) score += 9;
      if (champion.tags.includes("physical") && magic > physical + 1) score += 8;
      if (champion.tags.includes("peel") && !tags.has("peel") && team.some((ally) => ally.tags.includes("scaling"))) score += 10;
      return { ...champion, score: Math.min(99, score) };
    })
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

function renderSlots() {
  const container = document.querySelector("#team-slots");
  container.innerHTML = roles.map((role) => {
    const id = state.team[role.id];
    const champion = id && championById(id);
    const art = champion
      ? `<img src="${imageUrl(champion)}" alt="" /><div class="slot-overlay"><select class="slot-role-select" data-move="${role.id}" aria-label="Poste de ${champion.name}">${roles.map((position) => `<option value="${position.id}"${position.id === role.id ? " selected" : ""}>${position.label}</option>`).join("")}</select><span class="slot-champion">${champion.name}</span>${champion.role !== role.id ? `<span class="off-role-label">Rôle habituel : ${roles.find((position) => position.id === champion.role)?.label}</span>` : ""}</div><button class="remove-slot" type="button" data-remove="${role.id}" aria-label="Retirer ${champion.name}">×</button>`
      : `<div class="slot-empty"><span class="slot-role-label">${role.label}</span><span class="slot-plus">+</span><span class="slot-prompt">Choisir un champion</span></div>`;
    return `<div class="team-slot${champion ? " has-champion" : ""}" data-role="${role.id}" tabindex="0" role="button" aria-label="${role.label}${champion ? ` : ${champion.name}` : " : choisir un champion"}">${art}</div>`;
  }).join("");
  const count = picked().length;
  document.querySelector("#progress-copy").textContent = count === 0
    ? "Choisis un champion pour commencer."
    : count === roles.length
      ? "Ton équipe est prête."
      : "Complète les rôles pour construire ton équipe.";
}

function renderFilters() {
  const items = [{ id: "all", label: "Tous" }, ...roles];
  document.querySelector("#role-filters").innerHTML = items.map((role) => (
    `<button class="filter-chip${state.role === role.id ? " active" : ""}" type="button" data-filter="${role.id}">${role.label}</button>`
  )).join("");
}

function renderChampions() {
  const listingRole = state.role !== "all" ? state.role : state.position;
  const team = picked();
  const recommendationRole = roles.find((role) => role.id === getTargetRole());
  const recommendations = getRecommendations();
  const filtered = recommendations
    .filter((champion) => champion.name.toLocaleLowerCase("fr").includes(state.query.toLocaleLowerCase("fr")))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  const filteredIds = new Set(filtered.map((champion) => champion.id));
  const featured = recommendations.filter((champion) => filteredIds.has(champion.id)).slice(0, 3);
  const featuredIds = new Set(featured.map((champion) => champion.id));
  const recommendationText = team.length === 0
    ? listingRole
      ? `Avant le premier pick, l’indice mesure l’adéquation au poste ${recommendationRole.label}. Ensuite, il reflètera l’apport à ta composition.`
      : `Équipe vide : les suggestions en ${recommendationRole.label} sont mises en avant. Choisis un poste pour comparer les champions.`
    : state.query
      ? `Résultats de ta recherche, classés par apport estimé${listingRole ? ` en ${recommendationRole.label}` : ""}.`
      : `Champions classés du plus fort apport estimé au plus faible${listingRole ? ` pour ${recommendationRole.label}` : ""}.`;
  document.querySelector("#recommendation-callout").textContent = recommendationText;
  document.querySelector("#meta-source-copy").textContent = `Apport estimé selon les statistiques de poste, le rôle à compléter, les synergies et l’équilibre de l’équipe (${window.SORYNA_CHAMPION_DATA.source}, patch ${window.SORYNA_CHAMPION_DATA.patch}). Indice heuristique, pas un gain de winrate.`;
  document.querySelector("#meta-source-link").href = `https://op.gg/lol/champions?position=${listingRole || recommendationRole.id}`;
  document.querySelector("#champion-grid").innerHTML = filtered.map((champion) => {
    const cardRole = listingRole || champion.role;
    const roleName = roles.find((role) => role.id === cardRole)?.label;
    const recommended = featuredIds.has(champion.id);
    return `<button class="champion-card${recommended ? " recommended" : ""}" type="button" data-pick="${champion.id}" aria-label="Ajouter ${champion.name}, ${roleName}, ${formatContributionScore(champion.score)}${recommended ? ", suggestion" : ""}">
      <img src="${imageUrl(champion)}" alt="" loading="lazy" />
      ${recommended ? '<span class="suggestion-badge">Suggestion</span>' : ""}
      <div class="champion-info"><span class="champion-role">${roleName}</span><span class="champion-name">${champion.name}</span><span class="champion-contribution">${formatContributionScore(champion.score)}</span></div>
    </button>`;
  }).join("");
  document.querySelector("#empty-state").classList.toggle("hidden", filtered.length > 0);
}

function getOptimizationScore(team) {
  const tags = new Set(team.flatMap((champion) => champion.tags));
  return Math.round(
    team.length * 7
    + (tags.has("magic") ? 12 : 0)
    + (tags.has("physical") ? 13 : 0)
    + (tags.has("engage") ? 12 : 0)
    + (tags.has("tank") ? 10 : 0)
    + (tags.has("teamfight") || tags.has("pick") ? 10 : 0)
    + (tags.has("peel") || tags.has("scaling") ? 8 : 0),
  );
}

function renderOptimization() {
  const team = picked();
  const value = document.querySelector("#optimization-value");
  const bar = document.querySelector("#optimization-bar");
  const note = document.querySelector("#optimization-note");
  if (team.length === 0) {
    value.textContent = "—";
    bar.style.width = "0%";
    note.textContent = "Ajoute des champions pour évaluer l’équilibre de l’équipe.";
    return;
  }
  const score = getOptimizationScore(team);
  value.textContent = `${score}%`;
  bar.style.width = `${score}%`;
  note.textContent = "Basé sur les rôles, les dégâts, l’engage et les synergies — pas un taux de victoire.";
}

function getIdentity(team, tags) {
  if (!team.length) return { name: "À toi de jouer", description: "Choisis des champions pour voir les forces de ton équipe." };
  const engage = tags.has("engage");
  const teamfight = tags.has("teamfight");
  const scaling = tags.has("scaling");
  const pick = tags.has("pick");
  if (engage && teamfight) return { name: "Combat d’équipe", description: "Regroupez-vous et forcez des combats sur vos ultimes." };
  if (pick) return { name: "Catch & élimination", description: "Créez des nombres avantageux avant les objectifs." };
  if (scaling) return { name: "Montée en puissance", description: "Jouez le tempo et atteignez vos pics d’objets." };
  if (engage) return { name: "Engage & tempo", description: "Prenez l’initiative et dictez le rythme des combats." };
  return { name: "Composition flexible", description: "Vos choix laissent plusieurs façons de jouer le draft." };
}

function getLanePriority() {
  const lanes = [
    { id: "top", label: "Top", champions: [championById(state.team.top)].filter(Boolean) },
    { id: "mid", label: "Mid", champions: [championById(state.team.mid)].filter(Boolean) },
    { id: "bot", label: "Botlane", champions: [championById(state.team.adc), championById(state.team.support)].filter(Boolean) },
  ];
  const scoredLanes = lanes
    .filter((lane) => lane.champions.length)
    .map((lane) => ({
      ...lane,
      score: lane.champions.reduce((score, champion) => score
        + (champion.tags.includes("early") ? 2 : 0)
        + (champion.tags.includes("engage") ? 3 : 0)
        + (champion.tags.includes("pick") ? 2 : 0)
        + (champion.classes.includes("Tank") || champion.classes.includes("Support") ? 1 : 0), 0),
    }))
    .sort((a, b) => b.score - a.score);
  return scoredLanes[0]?.score > 0 ? scoredLanes[0] : null;
}

function offersEngage(champion) {
  return champion.tags.includes("engage")
    || (champion.classes.includes("Tank") && !champion.classes.includes("Support"))
    || (champion.classes.includes("Support") && champion.classes.includes("Fighter"));
}

function offersPeel(champion) {
  return champion.tags.includes("peel")
    || (champion.classes.includes("Support") && !offersEngage(champion));
}

function offersPoke(champion) {
  return champion.tags.includes("poke") || champion.classes.includes("Mage");
}

function getJungleAdvice() {
  const jungler = championById(state.team.jungle);
  const priorityLane = getLanePriority();
  const laneName = priorityLane?.label;
  if (!jungler) {
    return laneName
      ? `Jungler non choisi. ${laneName} offre le meilleur setup actuel : prépare ton pathing vers cette lane, gank quand la vague est favorable, puis convertis la priorité en vision ou en objectif.`
      : "Choisis un jungler pour préciser le plan. En attendant, pathing vers une lane qui peut pousser et évite les objectifs sans priorité proche.";
  }
  if (jungler.tags.includes("scaling")) {
    return `Avec ${jungler.name}, sécurise tes camps et tes timings. ${laneName ? `Garde ${laneName} comme fenêtre de gank si le contrôle est garanti,` : "Cherche les ganks sûrs,"} sans sacrifier ton farm pour une action incertaine; lance un objectif après avoir vérifié la priorité des lanes voisines.`;
  }
  if (jungler.tags.includes("early") && laneName) {
    return `Avec ${jungler.name}, cherche un pathing tôt vers ${laneName} et synchronise ton gank avec son contrôle. Si la lane a la priorité, prends la vision de rivière puis transforme l’avantage en objectif.`;
  }
  if (laneName) {
    return `Joue autour de ${laneName}, qui apporte le meilleur setup à tes ganks. Préviens ton allié avant d’entrer, couvre les contre-ganks et ne démarre pas un objectif si les lanes proches ne peuvent pas bouger.`;
  }
  return `Avec ${jungler.name}, équilibre le farm et les contre-ganks. Aucune lane n’a encore de setup évident : attends une vague favorable et prends la vision avant les objectifs.`;
}

function scoreBotlanePartner(candidate, partner, targetRole) {
  let score = 45 + Math.min(12, candidate.tags.filter((tag) => partner.tags.includes(tag)).length * 6);
  if (targetRole === "support") {
    if ((partner.tags.includes("early") || partner.tags.includes("pick")) && offersEngage(candidate)) score += 16;
    if (partner.tags.includes("scaling") && (offersPeel(candidate) || candidate.tags.includes("tank"))) score += 16;
    if (partner.tags.includes("poke") && (offersPoke(candidate) || candidate.tags.includes("magic"))) score += 14;
    if (partner.tags.includes("teamfight") && (candidate.tags.includes("engage") || candidate.tags.includes("tank"))) score += 10;
  } else {
    if (offersEngage(partner) && (candidate.tags.includes("early") || candidate.tags.includes("pick") || candidate.tags.includes("teamfight"))) score += 16;
    if (offersPeel(partner) && (candidate.tags.includes("scaling") || candidate.tags.includes("teamfight"))) score += 16;
    if (offersPoke(partner) && (candidate.tags.includes("poke") || candidate.tags.includes("early"))) score += 14;
    if (partner.tags.includes("pick") && candidate.tags.includes("physical")) score += 8;
  }
  return Math.min(99, Math.round(score));
}

function getBotlaneCandidates(targetRole, partner) {
  const selectedIds = new Set(Object.values(state.team).filter(Boolean));
  return champions
    .filter((champion) => !selectedIds.has(champion.id))
    .filter((champion) => targetRole !== "support" || (
      champion.classes.includes("Support")
      && champion.pickRates.support !== null
      && champion.pickRates.support >= MIN_SUPPORT_PICK_RATE
    ))
    .filter((champion) => champion.role === targetRole || champion.pickRates[targetRole] !== null)
    .map((champion) => ({ ...champion, synergyScore: scoreBotlanePartner(champion, partner, targetRole) }))
    .sort((a, b) => b.synergyScore - a.synergyScore || a.name.localeCompare(b.name))
    .slice(0, 3);
}

function getBotlanePlan(adc, support) {
  if (offersEngage(support)) {
    return adc.tags.includes("scaling")
      ? "Garde la vague dans une position sûre et ne force pas avant un vrai timing. Le support cherche un angle propre; l’ADC conserve sa distance et suit l’engage quand les contrôles touchent."
      : "Contrôlez la vague pour préparer les fenêtres d’engage. Le support annonce son entrée; l’ADC garde sa portée de suivi et concentre ses dégâts sur la même cible.";
  }
  if (offersPeel(support) || adc.tags.includes("scaling")) {
    return "Jouez les échanges courts et protégez le carry plutôt que de poursuivre trop loin. Gardez le contrôle défensif pour l’engage adverse, puis regroupez-vous quand l’ADC atteint son pic de puissance.";
  }
  if (adc.tags.includes("poke") && (support.tags.includes("magic") || offersPoke(support))) {
    return "Poussez sans vous exposer, grignotez l’adversaire avant les objectifs et posez la vision pendant que vous avez la priorité. Évitez les all-ins dans une vague ennemie.";
  }
  return "Synchronisez vos échanges sur les compétences adverses en recharge. Le support prépare la vision et le contrôle; l’ADC garde une position de suivi sûre et frappe la cible engagée.";
}

function renderBotlaneAdvice() {
  const adc = championById(state.team.adc);
  const support = championById(state.team.support);
  const advice = document.querySelector("#botlane-advice");
  const suggestions = document.querySelector("#botlane-suggestions");
  let targetRole;
  let partner;

  if (adc && support) {
    advice.textContent = `${adc.name} + ${support.name} : ${getBotlanePlan(adc, support)}`;
    suggestions.innerHTML = "";
    return;
  }
  if (adc) {
    partner = adc;
    targetRole = "support";
    advice.textContent = adc.tags.includes("scaling")
      ? `${adc.name} préfère une lane stable et un support qui peut le protéger ou couvrir son scaling. Choisis un partenaire adapté :`
      : `${adc.name} peut exploiter un support qui apporte du contrôle, du poke ou un engage à suivre. Choisis un partenaire :`;
  } else if (support) {
    partner = support;
    targetRole = "adc";
    advice.textContent = offersEngage(support)
      ? `${support.name} cherche un ADC capable de suivre son contrôle. Coordonnez la vague et les timings de niveau 2 :`
      : offersPeel(support)
        ? `${support.name} fonctionne bien avec un ADC qu’il peut protéger ou accompagner jusqu’à son pic de puissance :`
        : `${support.name} doit jouer autour du style de son ADC : synchronisez le poke et les échanges. Choisis un partenaire :`;
  } else {
    advice.textContent = "Choisis ton ADC ou ton support pour recevoir trois partenaires adaptés et un plan de lane.";
    suggestions.innerHTML = "";
    return;
  }

  const targetRoleLabel = roles.find((role) => role.id === targetRole)?.label;
  suggestions.innerHTML = getBotlaneCandidates(targetRole, partner).map((champion) => (
    `<button class="synergy-pick" type="button" data-botlane-pick="${champion.id}" data-botlane-role="${targetRole}" aria-label="Ajouter ${champion.name} en ${targetRole === "adc" ? "ADC" : "Support"}">
      <img src="${imageUrl(champion)}" alt="" loading="lazy" />
      <span class="synergy-pick-copy"><span class="synergy-pick-name">${champion.name}</span><span class="synergy-pick-detail">${targetRoleLabel} · ${champion.synergyScore} % de synergie</span></span>
    </button>`
  )).join("");
}

function renderAnalysis() {
  const team = picked();
  const tags = new Set(team.flatMap((champion) => champion.tags));
  const identity = getIdentity(team, tags);
  document.querySelector("#identity-card").innerHTML = `<div class="identity-name">${identity.name}</div><p class="identity-description">${identity.description}</p>`;
  const strengthLabels = [
    ["engage", "Engage"],
    ["tank", "Frontline"],
    ["magic", "Dégâts magiques"],
    ["physical", "Dégâts physiques"],
    ["pick", "Prise de cible"],
    ["scaling", "Fin de partie"],
    ["peel", "Protection"],
  ];
  const strengths = strengthLabels.filter(([tag]) => tags.has(tag)).map(([, label]) => label);
  document.querySelector("#balance-list").innerHTML = strengths.length
    ? strengths.map((label) => `<span class="strength-chip">${label}</span>`).join("")
    : `<p class="strength-empty">Les forces apparaîtront au fil de tes choix.</p>`;
  document.querySelector("#jungle-advice").textContent = getJungleAdvice();
  renderBotlaneAdvice();

  const phasePlans = team.length < 2
    ? [{ title: "Commence par les rôles", copy: "Choisis un champion dans chaque rôle pour équilibrer ton équipe." }]
    : [
        { title: "Début de partie", copy: team.some((champion) => champion.tags.includes("early")) ? "Profite de ta pression de lane pour prendre les premiers objectifs." : "Joue prudemment et prépare la vision autour des objectifs." },
        { title: "Combats", copy: tags.has("engage") ? "Regroupe l’équipe et lance le combat avec ton engage." : "Cherche un adversaire isolé avant de contester un objectif." },
        { title: "Objectif", copy: tags.has("scaling") ? "Protège tes carries et joue pour la fin de partie." : tags.has("teamfight") ? "Force les combats groupés où ton équipe est la plus forte." : "Garde la carte ouverte et joue autour de la vision." },
      ];
  document.querySelector("#game-plan").innerHTML = phasePlans.map((plan) => `<div class="plan-step"><div class="plan-heading">${plan.title}</div><p class="plan-copy">${plan.copy}</p></div>`).join("");
}

function render() {
  renderSlots();
  renderOptimization();
  renderFilters();
  renderChampions();
  renderAnalysis();
}

document.querySelector("#role-filters").addEventListener("click", (event) => {
  const button = event.target.closest("[data-filter]");
  if (!button) return;
  state.role = button.dataset.filter;
  render();
});

document.querySelector("#team-slots").addEventListener("click", (event) => {
  if (event.target.closest("[data-move]")) {
    event.stopPropagation();
    return;
  }
  const remove = event.target.closest("[data-remove]");
  if (remove) {
    event.stopPropagation();
    state.team[remove.dataset.remove] = null;
    render();
    return;
  }
  const slot = event.target.closest("[data-role]");
  if (slot) {
    state.role = "all";
    state.position = slot.dataset.role;
    document.querySelector("#champion-search").value = "";
    state.query = "";
    render();
    document.querySelector("#champion-search").focus();
  }
});

document.querySelector("#team-slots").addEventListener("change", (event) => {
  const select = event.target.closest("[data-move]");
  if (!select) return;
  const from = select.dataset.move;
  const to = select.value;
  if (from === to) return;
  const champion = state.team[from];
  if (!champion) return;
  state.team[from] = state.team[to];
  state.team[to] = champion;
  state.position = null;
  state.role = "all";
  render();
});

document.querySelector("#team-slots").addEventListener("keydown", (event) => {
  if ((event.key === "Enter" || event.key === " ") && event.target.matches(".team-slot")) {
    event.preventDefault();
    event.target.click();
  }
});

document.querySelector("#champion-grid").addEventListener("click", (event) => {
  const button = event.target.closest("[data-pick]");
  if (!button) return;
  const champion = championById(button.dataset.pick);
  if (!champion || picked().some((ally) => ally.id === champion.id)) return;
  const position = state.position || (state.role !== "all" ? state.role : champion.role);
  state.team[position] = champion.id;
  state.position = null;
  state.role = "all";
  render();
});

document.querySelector("#botlane-suggestions").addEventListener("click", (event) => {
  const button = event.target.closest("[data-botlane-pick]");
  if (!button) return;
  const role = button.dataset.botlaneRole;
  const champion = championById(button.dataset.botlanePick);
  if (!champion || !roles.some((candidate) => candidate.id === role) || state.team[role]) return;
  if (picked().some((ally) => ally.id === champion.id)) return;
  state.team[role] = champion.id;
  state.position = null;
  state.role = "all";
  render();
});

document.querySelector("#champion-search").addEventListener("input", (event) => {
  state.query = event.target.value.trim();
  renderChampions();
});

document.querySelector("#clear-button").addEventListener("click", () => {
  state.team = emptyTeam();
  state.position = null;
  render();
});

document.querySelector("#reset-button").addEventListener("click", () => {
  state.team = emptyTeam();
  state.role = "all";
  state.position = null;
  state.query = "";
  document.querySelector("#champion-search").value = "";
  render();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    document.querySelector("#champion-search").focus();
  }
  if (event.key === "Escape" && document.activeElement === document.querySelector("#champion-search")) {
    document.querySelector("#champion-search").value = "";
    state.query = "";
    renderChampions();
    document.querySelector("#champion-search").blur();
  }
});

render();

const installControl = document.querySelector("#install-control");
const installButton = document.querySelector("#install-button");
const installerDownload = document.querySelector("#installer-download");
const installStatus = document.querySelector("#install-status");
const isInstalled =
  window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
const isElectron = window.location.protocol === "file:" && window.navigator.userAgent.includes("Electron");
const isWindows = /Windows/i.test(window.navigator.userAgent) || /^Win/i.test(window.navigator.platform);

function showInstallStatus(message) {
  installStatus.textContent = message;
  installStatus.hidden = false;
}

function showWindowsInstaller() {
  if (isWindows) installerDownload.hidden = false;
}

if (isInstalled || isElectron) {
  installControl.hidden = true;
} else {
  installerDownload.hidden = !isWindows;
  if (isWindows && /Firefox\//i.test(window.navigator.userAgent)) {
    showInstallStatus("Firefox ne prend pas en charge l’installation PWA. Télécharge puis lance l’installateur Windows ci-dessous.");
  }

  if ("serviceWorker" in navigator && window.isSecureContext && window.location.protocol !== "file:") {
    navigator.serviceWorker.register("./service-worker.js").catch((error) => {
      console.error("Impossible d’activer le cache hors ligne :", error);
      showInstallStatus("Le cache hors ligne n’a pas pu être activé.");
    });
  }

  installButton.addEventListener("click", async () => {
    if (!window.isSecureContext || window.location.protocol === "file:") {
      showInstallStatus("Pour installer Soryna sur le bureau, ouvre le site avec une adresse HTTPS.");
      return;
    }

    if (!deferredInstallPrompt) {
      const userAgent = window.navigator.userAgent;
      if (/Firefox\//i.test(userAgent) && !/Android/i.test(userAgent)) {
        showInstallStatus(
          isWindows
            ? "Firefox ne permet pas l’installation directe. Télécharge puis lance l’installateur Windows ci-dessous."
            : "Firefox ne permet pas l’installation directe. Ouvre cette page dans un navigateur compatible avec les PWA."
        );
      } else if (/iPhone|iPad|iPod/i.test(userAgent)) {
        showInstallStatus("Dans Safari, touche Partager puis « Sur l’écran d’accueil ».");
      } else if (/Safari\//i.test(userAgent) && !/Chrome|Chromium|Edg\//i.test(userAgent)) {
        showInstallStatus("Dans Safari sur Mac, choisis Fichier puis « Ajouter au Dock ».");
      } else {
        showInstallStatus(
          isWindows
            ? "L’installation directe n’est pas disponible. Utilise l’installateur Windows ci-dessous."
            : "L’installation directe n’est pas disponible dans ce navigateur. Essaie Chrome ou Edge."
        );
      }
      showWindowsInstaller();
      return;
    }

    const installPrompt = deferredInstallPrompt;
    deferredInstallPrompt = null;

    try {
      await installPrompt.prompt();
      const { outcome } = await installPrompt.userChoice;
      showInstallStatus(outcome === "accepted" ? "Installation acceptée." : "Installation annulée.");
    } catch (error) {
      console.error("Impossible de démarrer l’installation :", error);
      showInstallStatus("Impossible de démarrer l’installation directe. Utilise l’installateur Windows ci-dessous.");
      showWindowsInstaller();
    }
  });

  window.addEventListener("appinstalled", () => {
    installControl.hidden = true;
  });
}
