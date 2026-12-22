# Identité Blayto · Soryna

Charte commune à tous les sites et applis. Toile de travail (privée) :
https://claude.ai/artifact/LkAENwPFaKuXy9HUw1u9R8

## Architecture

- **Blayto** : signature de l'auteur, présente sur tous les projets (« par Blayto »).
  Monogramme `B` en Volt, voir `blayto-mark.svg`.
- **Soryna** : gamme d'applications. Chaque appli reprend le monogramme `S`
  (`soryna-mark.svg`) avec sa propre couleur d'accent.

## Couleurs

| Rôle | Nom | Valeur |
| --- | --- | --- |
| Fond | Encre | `#0B0B10` |
| Surfaces | Graphite | `#16161F` |
| Texte, fond clair | Os | `#F3F2EE` |
| Signature Blayto | Volt | `#C8FF2E` |
| Accent Soryna Draft | Violet | `#8B7CFF` |
| Accents des autres applis | Magenta · Orange · Cyan | `#FF4FA3` · `#FF8A1F` · `#22D3EE` |

Tous les accents ont une luminosité proche : ils restent lisibles sur l'encre.
Sur fond clair, les logos passent en encre ; l'accent ne sert qu'en aplat.

## Typographie

- Titres, chiffres, noms : **Chakra Petch** 600/700 (`../src/renderer/fonts/` et `../site/fonts/`, licence SIL OFL).
- Texte et interface : **Inter** (ou police système).

## Construction des monogrammes

Grille de 100 unités. Toutes les branches font 16 unités d'épaisseur, les angles
sont coupés à 45°, jamais arrondis. L'initiale d'un nouveau projet se dessine sur
la même grille.

## Fichiers

- `blayto-mark.svg` : signature.
- `soryna-mark.svg` : S seul, accent Soryna Draft.
- `soryna-draft-icon.svg` : icône d'appli (source de `../build/icon.png` et de `../site/favicon.svg`).

## La gamme

| Appli | Accent |
| --- | --- |
| **Soryna Draft** | **Violet `#8B7CFF`** |
| Soryna Review | Cyan `#22D3EE` |
| Soryna Suivi | Magenta `#FF4FA3` |
| Soryna Analyse | Orange `#FF8A1F` |

Dans Soryna Draft, le côté bleu utilise `#4F9DFF` et le côté rouge `#FF5A6A`.
