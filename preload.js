const { contextBridge, ipcRenderer } = require('electron');

const invoke = (ch) => (...args) => ipcRenderer.invoke(ch, ...args);

contextBridge.exposeInMainWorld('api', {
  state: invoke('state'),
  rescan: invoke('rescan'),
  fetchArt: invoke('fetch-art'),
  launch: invoke('launch'),
  updateGame: invoke('update-game'),
  pickExe: invoke('pick-exe'),
  pickImage: invoke('pick-image'),
  addGame: invoke('add-game'),
  removeGame: invoke('remove-game'),
  openFolder: invoke('open-folder'),
  openPath: invoke('open-path'),
  saveStatus: invoke('save-status'),
  addSaveFolder: invoke('add-save-folder'),
  backupSaves: invoke('backup-saves'),
  restoreSaves: invoke('restore-saves'),
  saveSettings: invoke('save-settings'),
  pickFolder: invoke('pick-folder'),
  pickFile: invoke('pick-file'),
  pasteImage: invoke('paste-image'),
  coverCandidates: invoke('cover-candidates'),
  useCoverCandidate: invoke('use-cover-candidate'),
  consoleInfo: invoke('console-info'),
  openEmulator: invoke('open-emulator'),
  openRomFolder: invoke('open-rom-folder'),
  storeList: invoke('store-list'),
  storeInstall: invoke('store-install'),
  storeRemove: invoke('store-remove'),
  openExternal: invoke('open-external'),
  fullscreen: invoke('fullscreen'),
  quit: invoke('quit'),
  on: (channel, fn) => {
    const ok = ['games', 'toast', 'progress', 'fullscreen', 'store-progress'];
    if (ok.includes(channel)) ipcRenderer.on(channel, (e, payload) => fn(payload));
  },
});
