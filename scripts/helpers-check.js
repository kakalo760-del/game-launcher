// Quick checks for the save-backup paths and the playtime process watcher (no games are started).
const os = require('os');
const path = require('path');
const saves = require('../lib/saves');
const { runningUnder } = require('../lib/tracker');

console.log(saves.status({ saves: ['%DOCUMENTS%\\The Witcher 3', '%USERPROFILE%\\Saved Games\\CD Projekt Red'] }, 'D:\\Games\\_SaveBackups'));
console.log(saves.tokenize(path.join(os.homedir(), 'AppData', 'Local', 'Stalker2')));
console.log(saves.tokenize(path.join(os.homedir(), 'Documents', 'FIFA 17')));
(async () => {
  console.log('process under node folder running:', await runningUnder(path.dirname(process.execPath)));
  console.log('process under Z:\\nothing running:', await runningUnder('Z:\\nothing'));
})();
