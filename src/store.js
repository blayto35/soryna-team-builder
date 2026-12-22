// Stockage local : derniers réglages de draft et série en cours (JSON dans le dossier de données de l'application).
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

let file = null;
let data = null;

function load() {
  if (data) return data;
  file = path.join(app.getPath('userData'), 'soryna-draft-data.json');
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT' && fs.existsSync(file)) {
      // Fichier corrompu : on le garde de côté plutôt que de l'écraser.
      fs.copyFileSync(file, `${file}.corrompu-${Date.now()}`);
    }
    data = {};
  }
  data.version = 1;
  data.settings = data.settings || {};
  data.series = data.series || null;
  return data;
}

function persist() {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function getSettings() {
  return { ...load().settings };
}
function setSettings(patch) {
  const d = load();
  d.settings = { ...d.settings, ...patch };
  persist();
  return d.settings;
}
const getSeries = () => load().series;
function saveSeries(series) {
  load().series = series;
  persist();
  return true;
}

module.exports = { getSettings, setSettings, getSeries, saveSeries };
