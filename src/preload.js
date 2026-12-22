// Pont sécurisé entre l'interface et le processus principal.
const { contextBridge, ipcRenderer } = require('electron');

const invoke = (ch, ...args) => ipcRenderer.invoke(ch, ...args);

contextBridge.exposeInMainWorld('soryna', {
  info: () => invoke('app:info'),
  getSettings: () => invoke('settings:get'),
  setSettings: (patch) => invoke('settings:set', patch),
  getSeries: () => invoke('series:get'),
  saveSeries: (series) => invoke('series:save', series),
  copy: (text) => invoke('clipboard:write', text),
});
