// Checks that SHELL_VERSION was raised after the last change to a file the service worker
// stores. Without that, people who have the app never get the change.
// Run from the repository root: node scripts/check-version.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const versionIn = (text) => /const SHELL_VERSION = '(v\d+)'/.exec(text)[1];

const worker = readFileSync('sw.js', 'utf8');
const version = versionIn(worker);
// The page's copy, sent with reports, must say the same.
const inPage = /const APP_VERSION = '(v\d+)'/.exec(readFileSync('assets/js/version.js', 'utf8'))?.[1];
if (inPage !== version) {
  console.error(`assets/js/version.js says ${inPage}, sw.js says ${version}. Make them the same.`);
  process.exit(1);
}
if (version !== versionIn(git('show', 'HEAD:sw.js'))) {
  console.log(`${version} is new, not committed yet.`);
  process.exit();
}
const list = worker.match(/const SHELL = \[([\s\S]*?)\];/)[1];
const files = [...list.matchAll(/'\.\/([^']+)'/g)].map((m) => m[1]);
// Merges count as one change, so two branches that both chose the same number are caught.
const raised = git('log', '-1', '--first-parent', '-m', '--format=%H', '-G^const SHELL_VERSION', '--', 'sw.js');
const changed = git('diff', '--name-only', raised, '--', 'sw.js', ...files);
if (changed) {
  console.error(`Changed since ${version} was set:\n${changed}\nRaise SHELL_VERSION in sw.js.`);
  process.exit(1);
}
console.log(`${version} covers every stored file.`);
