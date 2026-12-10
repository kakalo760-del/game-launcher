// Prints what the scanner finds, without starting the app.
const { scanAll, emulatorStatus } = require('../lib/scanner');
const { loadSettings } = require('../lib/store');
(async () => {
  const s = loadSettings();
  const games = await scanAll(s);
  for (const g of games) console.log(g.platform.padEnd(6), g.title.padEnd(45), g.exe || g.rom || g.appid || '');
  console.log(games.length, 'games');
  console.log(emulatorStatus(s));
})();
