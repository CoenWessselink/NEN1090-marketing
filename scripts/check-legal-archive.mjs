import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const git = args => execFileSync('git', args, { encoding: 'utf8' }).trim();
const sha = value => /^[a-f0-9]{40}$/i.test(value || '');
const argument = name => { const index = process.argv.indexOf(name); return index < 0 ? undefined : process.argv[index + 1]; };
function eventBase() {
  if (!process.env.GITHUB_EVENT_PATH) return undefined;
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
  return event.pull_request?.base?.sha || event.before;
}
const head = argument('--head') || git(['rev-parse', 'HEAD']);
const base = argument('--base') || process.env.LEGAL_ARCHIVE_BASE || eventBase() || git(['rev-parse', 'HEAD^']);
if (!sha(head) || !sha(base)) throw new Error('Legal archive check requires exact base and head commit SHAs.');
git(['cat-file', '-e', `${head}^{commit}`]);
if (!/^0+$/.test(base)) git(['cat-file', '-e', `${base}^{commit}`]);
function entries(ref) {
  if (/^0+$/.test(ref)) return new Map();
  return new Map(git(['ls-tree', '-r', '-z', ref, '--', 'legal/versions']).split('\0').filter(Boolean).map(line => {
    const [metadata, path] = line.split('\t'); return [path, metadata];
  }));
}
const before = entries(base), after = entries(head);
const protectedVersions = new Set([...before.keys()].map(path => path.match(/^legal\/versions\/(\d{4}-\d{2}-\d{2}\.\d+)\//)?.[1]).filter(Boolean));
const changed = [];
for (const path of new Set([...before.keys(), ...after.keys()])) {
  const version = path.match(/^legal\/versions\/(\d{4}-\d{2}-\d{2}\.\d+)\//)?.[1];
  if (protectedVersions.has(version) && before.get(path) !== after.get(path)) changed.push(path);
}
if (changed.length) {
  console.error('Published legal versions are immutable. Create a new version directory instead of changing, adding, renaming or deleting files within an existing version.');
  for (const path of changed) console.error(path);
  process.exitCode = 1;
} else console.log(`Legal archive unchanged across ${protectedVersions.size} existing version(s); new version directories are allowed.`);
