// Playtime tracking: after a launch, polls for any running process whose .exe lives under the game's folder.
// Works the same for direct .exe games, Steam/Riot (launched through their clients) and emulators.
const { execFile } = require('child_process');

const POLL_MS = 10_000;
const START_GRACE_MS = 3 * 60_000; // Steam updates / Riot client can take a while before the game starts.

function runningUnder(dir) {
  return new Promise((resolve) => {
    const safe = dir.replace(/'/g, "''").replace(/[\\/]+$/, '') + '\\*';
    const cmd = `Get-Process | Where-Object { $_.Path -and $_.Path -like '${safe}' } | Select-Object -First 1 -ExpandProperty Id`;
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { windowsHide: true, timeout: 15_000 }, (err, stdout) => {
      resolve(!err && /\d/.test(stdout));
    });
  });
}

class Tracker {
  constructor(onUpdate) {
    this.sessions = new Map(); // gameId -> session
    this.onUpdate = onUpdate; // (gameId, { running, addSeconds, ended })
  }

  isRunning(id) { return this.sessions.get(id)?.seen === true; }
  runningIds() { return [...this.sessions.entries()].filter(([, s]) => s.seen).map(([id]) => id); }

  start(gameId, watchDir) {
    if (!watchDir || this.sessions.has(gameId)) return;
    const s = { watchDir, startedAt: Date.now(), seen: false, last: 0, misses: 0 };
    this.sessions.set(gameId, s);
    const tick = async () => {
      const up = await runningUnder(s.watchDir);
      const now = Date.now();
      if (up) {
        if (!s.seen) { s.seen = true; s.last = now; this.onUpdate(gameId, { running: true, addSeconds: 0 }); }
        else { const add = Math.round((now - s.last) / 1000); s.last = now; this.onUpdate(gameId, { running: true, addSeconds: add }); }
        s.misses = 0;
      } else if (s.seen) {
        if (++s.misses >= 2) return this.stop(gameId, true);
      } else if (now - s.startedAt > START_GRACE_MS) {
        return this.stop(gameId, false);
      }
      s.timer = setTimeout(tick, POLL_MS);
    };
    s.timer = setTimeout(tick, 4000);
  }

  stop(gameId, played) {
    const s = this.sessions.get(gameId);
    if (!s) return;
    clearTimeout(s.timer);
    this.sessions.delete(gameId);
    this.onUpdate(gameId, { running: false, ended: played, addSeconds: 0 });
  }
}

module.exports = { Tracker, runningUnder };
