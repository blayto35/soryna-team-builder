# Soryna Team Builder

## Application Windows

Sous Windows, installe Node.js, puis ouvre un terminal dans le dossier du projet et lance :

```sh
npm install
npm start
```

Pour créer l’installateur Windows avec raccourci bureau et menu Démarrer :

```sh
npm run dist:win
```

L’installateur est généré dans `dist/`. Les portraits des champions nécessitent
une connexion Internet. La génération de cet installateur depuis Linux nécessite
Wine ; sous Windows, aucune configuration supplémentaire n’est requise.

## Installation depuis le site

Le site peut aussi être installé comme application depuis un navigateur compatible.
Le bouton « Installer sur le bureau » déclenche l’invite d’installation du navigateur.
Pour que cette option fonctionne, le site doit être publié en HTTPS ; le navigateur
peut également proposer son option d’installation dans son menu.

Le logo de l’application installée est généré à partir de `logo.png`. La page et ses
fichiers principaux restent disponibles hors ligne après leur première visite ; les
portraits des champions nécessitent toujours une connexion Internet.

Firefox sur ordinateur ne propose pas l’installation directe des PWA. Sur Windows,
le bouton propose donc aussi le téléchargement de l’installateur. Brave peut utiliser
l’installation PWA lorsqu’elle est proposée, ou le même installateur de secours.
