// Starts a game the right way for its platform and reports which folder to watch for playtime.
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const { shell } = require('electron');
const { findEmulator, riotClientPath } = require('./scanner');

// Splits an argument string like: -batch -fullscreen -- "{file}" into an array, honouring quotes.
function splitArgs(str, file) {
  const out = [];
  const re = /"([^"]*)"|(\S+)/g;
  let m;
  while ((m = re.exec(str || ''))) out.push((m[1] ?? m[2]).replace(/\{file\}/g, file || ''));
  return out;
}

function spawnDetached(exe, args, cwd) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(exe, args, { cwd, detached: true, stdio: 'ignore', windowsHide: false });
    } catch (e) { return reject(e); }
    child.once('error', reject);
    child.once('spawn', () => { child.unref(); resolve(child); });
  });
}

// Returns { watchDir } for the playtime tracker.
async function launch(game, settings) {
  switch (game.platform) {
    case 'steam':
      await shell.openExternal(`steam://rungameid/${game.appid}`);
      return { watchDir: game.dir };
    case 'riot': {
      const client = game.exe && fs.existsSync(game.exe) ? game.exe : riotClientPath(settings);
      if (!client) throw new Error('Riot Client not found. Install it or set its path on this game.');
      await spawnDetached(client, [`--launch-product=${game.product}`, '--launch-patchline=live'], path.dirname(client));
      return { watchDir: game.dir };
    }
    case 'ps1': case 'ps2': case 'ps3': case 'ps4': case 'psp': {
      const emu = findEmulator(game.platform, settings);
      if (!emu) throw new Error(`No ${game.platform.toUpperCase()} emulator found. Put it in ${path.join(settings.emulatorRoot, '<name>')} or set it in Settings.`);
      const args = splitArgs(game.args || settings.emulators[game.platform].args, game.rom);
      await spawnDetached(emu, args, path.dirname(emu));
      return { watchDir: path.dirname(emu) };
    }
    default: { // pc + manual
      if (!game.exe || !fs.existsSync(game.exe)) throw new Error('No game .exe set. Pick one in the game details.');
      const args = splitArgs(game.args || '', '');
      try {
        await spawnDetached(game.exe, args, path.dirname(game.exe));
      } catch (e) {
        // Games that need admin rights fail with EACCES / 740: hand them to the shell so Windows shows the UAC prompt.
        if (args.length) throw e;
        const err = await shell.openPath(game.exe);
        if (err) throw new Error(err);
      }
      return { watchDir: game.dir || path.dirname(game.exe) };
    }
  }
}

module.exports = { launch, splitArgs };
