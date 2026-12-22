# Soryna Draft

*par Blayto* — application de la gamme Soryna (charte commune dans [brand/](brand/), accent violet `#8B7CFF`).

Simulateur de draft League of Legends pour Windows :
- l'**ordre officiel des tournois** (bans B-R-B-R-B-R, picks B1 · R1-R2 · B2-B3 · R3, puis bans R-B-R-B et picks R4 · B4-B5 · R5) ;
- ton **côté** (bleu ou rouge), le **format** (Bo1, Bo3, Bo5) et le **fearless** ;
- un adversaire joué par une **IA** qui drafte comme une équipe pro, ou par toi ;
- à chaque étape, les **picks et bans conseillés** d'après la meta pro, avec leurs raisons ;
- la draft finie, **« Comprendre ma composition »** : identité, forces et faiblesses, temps forts, lanes, plan de jeu par phase, teamfight, objectifs, menaces adverses, rôle de chaque joueur et objets à adapter. *Copier le plan* le met au format Discord.

## Télécharger

Site : https://blayto35.github.io/soryna-team-builder/. Les fichiers sont aussi directement dans les [Releases](https://github.com/blayto35/soryna-team-builder/releases/latest) :
- `SorynaDraft-Setup.exe` : l'installeur
- `SorynaDraft-Portable.exe` : la version portable, sans installation

## Publier une nouvelle version

Les `.exe` sont compilés automatiquement sur Windows par GitHub Actions ([.github/workflows/release.yml](.github/workflows/release.yml)) :

```bash
npm version patch        # 2.0.0 → 2.0.1, crée le tag v2.0.1
git push --follow-tags   # lance la compilation et crée la Release
```

Le site (`site/`) est republié sur GitHub Pages à chaque push qui le modifie ([.github/workflows/pages.yml](.github/workflows/pages.yml)). Ses boutons pointent toujours vers la dernière Release. Dans les réglages du dépôt, *Pages › Source* doit être sur **GitHub Actions**.

Pour lancer l'appli en local sans compiler : `npm install` puis `npm start`.

## Comment marchent les conseils

Tout est dans [src/shared/](src/shared/) :

| Fichier | Rôle |
| --- | --- |
| `champions.js` | les 173 champions : taux de pick en Solo/Duo par rôle (OP.GG, patch 16.24) et profil de jeu (dégâts, courbe début/milieu/fin, traits : engage, poke, peel, frontline…) |
| `meta.js` | **la meta pro** : priorité par rôle (0–100), picks sûrs à l'aveugle, picks à garder pour la fin, synergies vues en pro, contres connus, conseils par champion |
| `draft.js` | ordre de la draft, séries, fearless, attribution des rôles (meilleure répartition des 5 champions) |
| `advisor.js` | note de chaque champion pour l'étape en cours, et choix de l'IA |
| `analysis.js` | analyse de la composition terminée |

**Pick** : priorité pro du champion dans le rôle libre où il irait, puis bonus et malus : flex tôt dans la draft, sûr ou non à l'aveugle (top et mid surtout), contre ou contré par le vis-à-vis déjà révélé, synergies pro avec les alliés, besoins de la composition (frontline, engage, dégâts physiques ou magiques, protection du carry, plan de jeu), réponse à la composition adverse, et privation d'un pick que l'adversaire voulait.

**Ban** : priorité du champion dans les rôles que l'adversaire n'a pas encore remplis (phase 2 : uniquement ceux-là), contres de tes picks, synergies avec les siens. Bleu ne bannit pas le champion qu'il compte prendre en first pick.

**IA** : choisit parmi les 5 meilleurs conseils, avec un tirage pondéré par la note : elle reste pro sans être répétitive.

### Mettre la meta à jour

Seul `src/shared/meta.js` change d'un patch à l'autre : les listes sont en texte simple (`Ambessa 95 · Rumble 92 …`, `Kalista+Renata`, `Poppy>LeeSin JarvanIV …`). Un test vérifie que chaque nom désigne un champion connu. Pour un nouveau champion, ajoute sa ligne dans `champions.js` (id Data Dragon, profil) et mets à jour la version de Data Dragon dans `src/renderer/app.js`.

## Données

Les derniers réglages et la série en cours sont enregistrés dans `%APPDATA%\Soryna Draft\soryna-draft-data.json`. Les portraits viennent de Data Dragon (connexion nécessaire, sinon les initiales s'affichent).

## Développement

- `npm test` : ordre de la draft, fearless, séries, rôles, conseils (meta, rôles libres, contre au dernier pick), 50 drafts IA complètes, analyse
- `npm start` : lance l'appli
