// Runs the browser tests, a few at a time: node tests/run.mjs [suite ...]
// Many checks wait a fixed moment, which a busy computer can miss. So a suite that fails is
// run once more by itself, and only a second failure counts. The first is still shown.
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const LANES = process.env.CI ? 2 : 4; // more than this makes the timing tests unreliable
const LIMIT = 120_000;
const NOT_SUITES = ['setup.js', 'language.js'];
const SLOW_FIRST = ['own-words', 'weak-spots', 'abilities', 'review', 'today'];

const all = readdirSync(here).filter((f) => f.endsWith('.js') && !NOT_SUITES.includes(f)).map((f) => f.slice(0, -3))
  .sort((a, b) => SLOW_FIRST.includes(b) - SLOW_FIRST.includes(a));
const queue = process.argv.length > 2 ? process.argv.slice(2) : all;
let failed = [];

function run(name) {
  return new Promise((done) => {
    const [suite, ...args] = name.split(':'); // language:es runs language.js with es
    const cwd = join(here, 'output', name.replace(':', '-')); // screenshots land here
    mkdirSync(cwd, { recursive: true });
    const child = spawn(process.execPath, [join(here, `${suite}.js`), ...args], { cwd, timeout: LIMIT });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    child.on('close', (code) => {
      const passed = out.match(/^(ok|PASS) /gm)?.length || 0;
      if (code !== 0) failed.push(name);
      console.log(`${code === 0 ? 'passed' : 'FAILED'}  ${name}, ${passed} checks`);
      const shown = out.split('\n').filter((line) => line && (code !== 0 || line.startsWith('note')) && !/^(ok|PASS) /.test(line));
      if (shown.length) console.log(shown.map((line) => `        ${line.slice(0, 600)}`).join('\n'));
      done();
    });
  });
}

await Promise.all(Array.from({ length: LANES }, async () => {
  while (queue.length) await run(queue.shift());
}));
const again = failed;
failed = [];
if (again.length) console.log(`\nOnce more, one at a time: ${again.join(', ')}`);
for (const name of again) await run(name);
if (failed.length) {
  console.error(`\n${failed.length} failed: ${failed.join(', ')}`);
  process.exit(1);
}
console.log('\nAll passed.');
