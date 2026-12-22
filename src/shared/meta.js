// Meta pro : priorité de chaque champion par rôle en compétition, picks sûrs à l'aveugle,
// duos et synergies fréquents en pro, contres connus et conseils de jeu.
//
// Sources : Worlds 2026 (patch 26.20 ; Lee Sin, Ezreal, Alistar, Nautilus et Orianna les plus joués,
// Vi, Nocturne, Renata Glasc, Cassiopeia et Qiyana les plus bannis ; Rumble, Ambessa et Olaf en haut du top),
// complété par les habitudes de draft des ligues majeures. À mettre à jour à chaque patch important :
// seules les listes ci-dessous changent, le moteur de draft les lit telles quelles.
(function (root) {
  const META = {
    label: 'Worlds 2026 · patch 26.24',
    updated: '2026-12-22',

    // Priorité en draft pro, de 0 à 100 (≥ 90 : first pick ou ban ; 75–89 : priorité ; 60–74 : pick solide ; < 60 : situationnel).
    // Un champion absent d'un rôle y est noté d'après la Solo/Duo, plafonné bas.
    tiers: {
      top: `Ambessa 95 · Rumble 92 · Olaf 90 · Jax 85 · Renekton 83 · KSante 80 · Gnar 80 · Aatrox 78 · Sion 77 · Jayce 76
        Zaahen 75 · Gragas 74 · Camille 72 · Ornn 72 · Gwen 70 · Yone 68 · Kennen 67 · Sett 66 · Poppy 65 · Shen 63
        Gangplank 62 · Kled 62 · Volibear 61 · Malphite 60 · Fiora 60 · Irelia 60 · Sylas 60 · Mordekaiser 58 · Galio 56
        Darius 56 · TahmKench 55 · Riven 54 · Chogath 52 · Kayle 50 · Yasuo 50 · Urgot 48 · Vladimir 48`,
      jungle: `LeeSin 97 · Vi 95 · Nocturne 94 · Qiyana 90 · JarvanIV 88 · XinZhao 84 · MonkeyKing 82 · Skarner 79 · Sejuani 79
        Viego 78 · Maokai 76 · Pantheon 74 · Trundle 72 · Jayce 70 · Nidalee 70 · Poppy 69 · Graves 68 · Gragas 66 · Elise 66
        Kindred 66 · RekSai 66 · Lillia 64 · Zaahen 62 · Ivern 60 · Belveth 60 · Taliyah 60 · Zac 60 · Briar 58 · Diana 56
        Nunu 56 · Kayn 56 · Ekko 54 · Hecarim 54 · Khazix 54 · Amumu 52 · Volibear 52 · Warwick 50 · Evelynn 50`,
      mid: `Orianna 96 · Syndra 93 · Cassiopeia 92 · Viktor 90 · Azir 86 · Taliyah 84 · Sylas 82 · Ahri 82 · Aurora 80
        Hwei 78 · Yone 78 · Galio 78 · Corki 74 · Ryze 74 · Leblanc 72 · Mel 72 · Akali 70 · Annie 68 · TwistedFate 66
        Jayce 66 · Tristana 66 · Lissandra 66 · Zoe 64 · Locke 64 · Neeko 62 · Yasuo 62 · Ziggs 62 · Ekko 60 · Vex 60
        Swain 58 · Malzahar 58 · AurelionSol 58 · Smolder 56 · Irelia 56 · Naafiri 54 · Diana 54 · Anivia 54 · Qiyana 54
        Veigar 52 · Talon 52 · Xerath 50 · Kassadin 50 · Akshan 50 · Fizz 50 · Velkoz 48 · Katarina 48 · Zed 46`,
      adc: `Ezreal 95 · Kalista 93 · Varus 88 · Xayah 86 · Kaisa 86 · Caitlyn 84 · Jinx 82 · Ashe 82 · Sivir 80 · Smolder 80
        Zeri 78 · Corki 76 · Aphelios 74 · Lucian 74 · MissFortune 72 · Yunara 72 · Jhin 70 · Draven 66 · Ziggs 64
        Tristana 62 · Senna 60 · Vayne 56 · Samira 54 · Seraphine 54 · KogMaw 52 · Twitch 52 · Nilah 48`,
      support: `Nautilus 96 · Alistar 94 · Renata 93 · Rakan 88 · Rell 86 · Leona 82 · Braum 82 · Neeko 80 · Bard 78 · Karma 78
        Poppy 76 · Lulu 76 · Milio 76 · Seraphine 74 · Thresh 72 · Pyke 66 · Blitzcrank 66 · TahmKench 64 · Nami 62
        Taric 60 · Janna 58 · Camille 58 · Elise 56 · Galio 56 · Zyra 54 · Lux 54 · Morgana 54 · Yuumi 52 · Sona 46 · Soraka 42`,
    },

    // Picks qui se prennent tôt sans craindre un contre direct en lane.
    blindSafe: `Orianna Azir Taliyah Viktor Syndra Galio Corki Ahri Ezreal Varus Xayah Kaisa Ashe Sivir Jinx Caitlyn Smolder
      Nautilus Alistar Rakan Rell Braum Leona Karma Lulu Neeko Bard Milio Renata LeeSin Vi JarvanIV Sejuani Maokai XinZhao
      MonkeyKing Skarner Viego KSante Gnar Ornn Sion Ambessa Renekton Aatrox Jax Rumble Gragas Poppy Shen`,

    // Picks à garder pour la fin : forts en contre, punis s'ils sont révélés trop tôt.
    counterOnly: `Gwen Camille Fiora Yone Yasuo Akali Leblanc Qiyana Draven Kennen Pantheon Irelia Jayce Riven Vayne Kled Olaf
      Darius Teemo Quinn Heimerdinger Malzahar Kassadin Zed Talon Fizz Lissandra Mel Locke Samira Pyke Blitzcrank`,

    // Synergies fréquentes en pro (bonus de draft).
    pairs: `Kalista+Renata Kalista+Nautilus Kalista+Alistar Kalista+Rell Kalista+Braum Kalista+TahmKench
      Ezreal+Alistar Ezreal+Nautilus Ezreal+Karma Ezreal+Lulu Ezreal+Braum Xayah+Rakan Kaisa+Nautilus Kaisa+Alistar
      Kaisa+Rell Kaisa+Leona Kaisa+Rakan Varus+Alistar Varus+Nautilus Varus+Rell Varus+Karma Jinx+Lulu Jinx+Milio
      Jinx+Thresh Jinx+Leona Zeri+Lulu Zeri+Yuumi Zeri+Milio Smolder+Lulu Smolder+Milio Smolder+Karma Caitlyn+Lux
      Caitlyn+Karma Caitlyn+Morgana Caitlyn+Seraphine Ashe+Seraphine Ashe+Braum Ashe+Rell Sivir+Karma Sivir+Lulu
      Sivir+Rakan Lucian+Nami Lucian+Braum Lucian+Milio MissFortune+Leona MissFortune+Rell MissFortune+Nautilus
      MissFortune+Seraphine Aphelios+Thresh Aphelios+Lulu Aphelios+Rell Draven+Thresh Draven+Pyke Draven+Nautilus
      Yunara+Lulu Yunara+Milio Twitch+Lulu KogMaw+Lulu Corki+Karma Jhin+Neeko Jhin+Bard
      Nocturne+TwistedFate Nocturne+Ryze Nocturne+Galio JarvanIV+Orianna JarvanIV+Galio XinZhao+Orianna
      MonkeyKing+Orianna MonkeyKing+Yasuo Sejuani+Orianna Gragas+Orianna Vi+Orianna Skarner+Orianna Malphite+Orianna
      Malphite+Yasuo Alistar+Yasuo Diana+Orianna LeeSin+Orianna LeeSin+Syndra LeeSin+Taliyah Nidalee+Syndra
      Elise+Syndra Elise+Leblanc Rumble+Orianna Rumble+MissFortune Rumble+Renata Rumble+Seraphine Ambessa+Nautilus
      Rell+Orianna Rakan+Galio Rakan+Orianna Taliyah+Kalista Ryze+Galio TwistedFate+Galio Shen+TwistedFate
      Shen+Ryze Karma+Jayce Sylas+Alistar Sylas+Rell Azir+Kalista Azir+Nautilus Viktor+Renata Cassiopeia+Rell`,

    // Contres connus : "A>B C D" = A est fort contre B, C et D.
    counters: `Poppy>LeeSin JarvanIV Kalista Ambessa Camille Yone Yasuo Irelia Akali Qiyana Rakan Alistar Gragas Gnar Vi Nidalee Zeri
      Morgana>Blitzcrank Thresh Nautilus Leona Pyke Rell Alistar Ashe
      Braum>Kalista Ezreal Caitlyn Varus Jhin Draven Samira Lucian
      Janna>Rell Leona Nautilus Alistar Rakan Vi Samira Diana Kaisa
      Sivir>Ashe Caitlyn Jhin Varus Lux
      Fiora>KSante Ornn Sion Chogath Malphite Sett Darius Renekton
      Vayne>KSante Ornn Sion Chogath DrMundo
      Gwen>KSante Ornn Sion Chogath Sett
      KogMaw>Ornn Sion Chogath Malphite Sejuani
      Malphite>Ezreal Caitlyn Jinx Lucian Draven Tryndamere Yasuo Yone
      Rammus>Yasuo Yone Jax Graves Tryndamere Kaisa Draven
      Jayce>Ornn Sion KSante Rumble Gragas
      Kennen>Ambessa Jax Renekton Gnar Sion
      Renekton>Rumble Gwen Kennen Gragas
      Olaf>KSante Jax Ambessa Aatrox Poppy
      Jax>Ambessa Camille Irelia Gwen Sett Darius Fiora Kayle
      Ambessa>Rumble Gragas Jayce Kennen Aatrox
      Rumble>Ornn Sion Aatrox KSante Sett
      Gragas>Olaf Renekton Sett Darius Ambessa
      Galio>Leblanc Syndra Ahri Akali Sylas Katarina Fizz
      Malzahar>Yasuo Yone Akali Ahri Sylas Katarina
      Syndra>Azir Taliyah Akali Yone Ryze
      Orianna>Yone Yasuo Akali Ryze
      Cassiopeia>Yone Yasuo Akali Galio Tristana Sylas
      Viktor>Orianna Ryze Azir Corki
      Taliyah>Azir Yone Yasuo Viktor
      Lissandra>Yone Yasuo Akali Katarina Sylas Galio
      Ahri>Azir Viktor Cassiopeia Hwei Ryze
      Leblanc>Viktor Azir Orianna Syndra Hwei
      Sylas>Cassiopeia Orianna Syndra Viktor Aurora
      Qiyana>Viktor Azir Orianna Corki Hwei
      Nocturne>Kaisa Ezreal Jinx Varus Corki
      Vi>Ezreal Kaisa Varus Smolder Jinx Corki Viktor
      Trundle>Sejuani Maokai Skarner Ornn KSante
      Kalista>Smolder Jinx Aphelios Zeri Kaisa
      Draven>Smolder Kaisa Ezreal Jinx Ashe
      Caitlyn>Smolder Kaisa Ezreal Jinx Aphelios
      Xayah>Rakan Nautilus Leona Vi Alistar
      Tristana>Kaisa Ezreal Zeri Smolder
      Renata>Kalista Samira Vi Rell
      Rell>Ezreal Kaisa Xayah Senna
      Nautilus>Ezreal Zeri Smolder Senna Ashe
      Alistar>Smolder Ezreal Jinx Zeri Lulu
      Leona>Ezreal Zeri Smolder Jinx
      Thresh>Ezreal Kalista Zeri
      Bard>Karma Lulu Milio`,

    // Conseils par champion, pour le plan de jeu et la fiche du joueur.
    tips: {
      Aatrox: 'Fort dès le niveau 3. Prends l\'avantage en lane, puis tiens les flancs en teamfight : ton ultime et tes soins font de lui un mur.',
      Ahri: 'Joue la prise de cible : un charme touché = un kill. Après 6, roam sur le bot avec ton ultime.',
      Akali: 'Pic de puissance au niveau 6 puis à 2 objets. Sois le flanc qui plonge les carrys une fois les CC adverses utilisés.',
      Alistar: 'Le combo W-Q engage depuis le brouillard. Niveau 2 très fort : prends le combat dès que ton ADC a 2 sorts. En combat, joue en tête et utilise ton ultime avant d\'entrer.',
      Ambessa: 'Duelliste explosive, très mobile. Cherche les trades courts après chaque dash et tiens la side lane : elle gagne la plupart des 1 contre 1 à 1 objet.',
      Annie: 'Le stun passif + Flash-ultime fait le combat. Garde ton stun chargé avant chaque objectif.',
      Aphelios: 'Hypercarry : très faible seul avant 2 objets, monstrueux à 3. Joue derrière ta frontline et laisse les autres engager.',
      Ashe: 'Vision et engage à longue distance avec la flèche. Ralentis en continu et reste au fond du combat.',
      Aurora: 'Mage mobile qui punit les dashs. Utilise ton ultime pour enfermer plusieurs ennemis près d\'un mur.',
      Azir: 'Faible tôt, très fort à 2 objets. Le shuffle (dash + ultime vers ton équipe) gagne les combats : garde-le pour leur carry ou leur engage.',
      Bard: 'Roam constant : récupère les carillons et gank les lanes. Ton ultime arrête un engage ou bloque un objectif.',
      Braum: 'Protecteur : ton bouclier bloque les projectiles (Ezreal, Varus, Kalista). Lane forte avec un ADC qui frappe vite (passif).',
      Caitlyn: 'Lane dominante grâce à la portée. Pose des pièges dans les buissons et sous les tours, et convertis l\'avance en tours.',
      Camille: 'Split-push et prise de cible. Ton ultime isole un carry : attends que leur peel soit utilisé.',
      Cassiopeia: 'Énorme DPS de zone, très forte en long combat. Garde ton ultime pour les engages adverses et reste près de ta frontline.',
      Corki: 'Poke continu et pic à 2 objets. Ton paquet (W) permet un engage surprise toutes les 4 minutes.',
      Draven: 'Lane la plus agressive du jeu : prends des kills tôt et fais boule de neige. Si tu prends du retard, il devient faible.',
      Ekko: 'Assassin de flanc : entre après l\'engage, ton ultime efface tes erreurs.',
      Elise: 'Jungle très forte tôt : gank dès le niveau 3 avec le cocon. Elle perd de la valeur après 25 minutes.',
      Ezreal: 'Poke et mobilité : joue la sécurité, garde ton E pour éviter les engages et touche tes Q. Pic à 2 objets (Iceborn ou Triforce).',
      Galio: 'Ton ultime traverse la carte : suis chaque engage de ton jungler ou de ton support. Excellent contre les mages et les assassins.',
      Gnar: 'Gère ta jauge : Méga Gnar au bon moment (avant l\'objectif) fait un engage de zone énorme près des murs.',
      Gragas: 'Body slam + tonneau pour isoler une cible. Très flexible : engage ou désengage selon le besoin.',
      Gwen: 'Pic à 2 objets. Ton W bloque les dégâts à distance : entre au milieu du combat une fois les CC utilisés.',
      Hwei: 'Mage de zone à très longue portée. Pose tes contrôles sur les chemins d\'engage adverses.',
      JarvanIV: 'Gank tôt avec le combo drapeau-lance. Ton ultime enferme le carry adverse : entre quand ton équipe peut suivre.',
      Jax: 'Duelliste qui scale : gagne les 1 contre 1 à 2 objets. Split-push et force l\'adversaire à envoyer 2 joueurs.',
      Jayce: 'Poke et pression en lane. Prends l\'avantage avant 15 minutes, poke avant les objectifs.',
      Jhin: 'Tirs à longue portée et contrôle. Ralentis, enracine, puis laisse ton équipe suivre.',
      Jinx: 'Hypercarry de fin de partie. Chaque kill ou tour te rend rapide : joue au fond du combat et laisse-toi protéger.',
      Kaisa: 'Pic à l\'évolution du Q (objets) puis du E. Ton ultime permet de plonger derrière l\'engage du support.',
      Kalista: 'Très forte niveau 1 à 3 avec un support d\'engage. Prends le premier dragon et la vague. Ton ultime place ton support au bon endroit.',
      Karma: 'Lane qui poke fort avec le Q renforcé. Bouclier et vitesse pour engager ou fuir.',
      Kennen: 'Engage de zone avec l\'ultime : flash dans leur équipe une fois les dashs adverses utilisés.',
      KSante: 'Tank qui devient duelliste avec l\'ultime. Utilise-le pour isoler leur frontline et la sortir du combat.',
      Leblanc: 'Assassin de prise de cible. Cherche les joueurs isolés et roam après 6.',
      LeeSin: 'Très fort avant 20 minutes : gank tôt, envahis, conteste les larves. Le kick (insec) renvoie leur carry dans ton équipe.',
      Leona: 'Engage dès le niveau 2. Plonge le premier en combat et encaisse les CC.',
      Lissandra: 'Contrôle de zone et engage. Ton ultime sur toi-même te rend intouchable au milieu de leur équipe.',
      Lucian: 'Lane très agressive avec son support. Trades courts avec le passif.',
      Lulu: 'Protège l\'hypercarry : bouclier, vitesse et ultime contre la plongée.',
      Maokai: 'Tank de contrôle : arbres de vision et engage avec ton ultime. Facile à jouer, très fiable en pro.',
      Mel: 'Mage qui renvoie les projectiles. Punis les sorts à distance avec ton W.',
      Milio: 'Protection et portée pour ton ADC. Ton ultime retire les contrôles : garde-le pour le gros engage.',
      MissFortune: 'Lane forte, et ultime qui gagne les combats en zone. Joue avec des contrôles de zone dans ton équipe.',
      MonkeyKing: 'Engage double : ultime de Wukong + suivi de ton équipe. Très bon avec Orianna ou Yasuo.',
      Nautilus: 'Engage et contrôles sans fin. Ton crochet ouvre le combat, ton ultime cible le carry. Pression forte dès le niveau 2.',
      Neeko: 'Flex mid ou support. Ton ultime caché dans un sbire ou un allié fait un engage surprise.',
      Nidalee: 'Contrôle de la jungle et poke de lance. Envahis tôt et prends le tempo.',
      Nocturne: 'Ton ultime retire la vision : gank depuis loin et plonge le carry adverse. Très fort avec des ultimes globaux (TF, Ryze, Galio).',
      Olaf: 'Duelliste très fort tôt, insensible aux contrôles avec l\'ultime. Entre direct sur leur carry.',
      Orianna: 'Contrôle de zone : place la balle sur ton engage. Ton ultime gagne les combats avec un plongeur.',
      Ornn: 'Tank d\'engage et objets pour l\'équipe. Ton ultime fait un engage à longue portée.',
      Pantheon: 'Très fort avant 15 minutes. Ton ultime roam vers les autres lanes.',
      Poppy: 'Ton W arrête tous les dashs : très fort contre les plongeurs.',
      Pyke: 'Support assassin : prise de cible et exécution. Roam beaucoup.',
      Qiyana: 'Assassin de prise de cible. Ton ultime près d\'un mur peut gagner un combat seul.',
      Rakan: 'Engage le plus rapide du jeu. Avec Xayah, rappel et protection mutuels.',
      Rell: 'Engage de zone : ton ultime rassemble les ennemis. Plonge avec ton jungler.',
      Renata: 'Ton ultime retourne leur équipe contre elle-même : garde-le pour un engage adverse. Ton W sauve un allié.',
      Renekton: 'Très fort tôt : domine la lane, prends le héraut ou les larves avec ton jungler.',
      Rumble: 'Contrôle de zone énorme avec l\'ultime. Fort tôt, puis apporte des dégâts magiques à l\'équipe.',
      Ryze: 'Ton ultime de téléportation crée des surnombres. Scale bien.',
      Sejuani: 'Tank d\'engage : gank tôt, puis engage le combat avec l\'ultime.',
      Senna: 'Poke à longue portée, soin. Joue derrière.',
      Seraphine: 'Ultime de zone et soins. Bonne en mid, support ou bot.',
      Sion: 'Tank qui scale. Ton ultime engage de loin et coupe la carte.',
      Sivir: 'Wave clear et vitesse d\'équipe avec l\'ultime pour engager ou fuir. Son bouclier bloque un sort clé.',
      Skarner: 'Ton ultime capture le carry adverse et le ramène dans ton équipe.',
      Smolder: 'Hypercarry : farm et scale. Très fort après 225 stacks.',
      Sylas: 'Vole l\'ultime le plus fort de l\'adversaire. Fort en combat d\'équipe.',
      Syndra: 'Burst et contrôle. Peut tuer un carry en une rotation.',
      Taliyah: 'Wave clear et roam. Ton ultime coupe la carte.',
      Thresh: 'Crochet et lanterne : engage ou sauve un allié.',
      Trundle: 'Contre les tanks avec l\'ultime. Très fort en duel.',
      TwistedFate: 'Roam global avec l\'ultime. Prise de cible avec la carte jaune.',
      Varus: 'Poke ou carry selon les objets. Ton ultime engage.',
      Vi: 'Ton ultime cible un carry, impossible à arrêter. Gank tôt.',
      Viego: 'Possède les ennemis pour enchaîner les resets.',
      Viktor: 'Mage qui scale : wave clear et dégâts de zone. Très fort à 3 objets.',
      Xayah: 'Carry autonome : ton ultime évite l\'engage. Parfait avec Rakan.',
      XinZhao: 'Gank tôt et duel. Son ultime repousse les ennemis.',
      Yone: 'Engage et dégâts mixtes. Ultime pour engager plusieurs ennemis.',
      Yunara: 'Hypercarry : scale avec les objets.',
      Zaahen: 'Plongeur durable : entre après l\'engage et reste au contact.',
      Zeri: 'Hypercarry mobile. Joue avec Lulu ou Yuumi.',
    },
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = META;
  else root.SD_META = META;
})(this);
