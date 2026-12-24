// Keeps the browser copy of the scoreboard identical to the server one.
import fs from 'node:fs';
const from = new URL('../src/lib/scoreboard.js', import.meta.url);
const to = new URL('../../client/src/lib/scoreboard.js', import.meta.url);
fs.copyFileSync(from, to);
console.log('synced scoreboard.js -> client/src/lib/');
