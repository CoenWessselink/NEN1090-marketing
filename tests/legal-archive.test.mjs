import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const script = resolve(import.meta.dirname, '../scripts/check-legal-archive.mjs');
test('existing published version rejects edits, deletion, rename and additions; a new version is allowed', () => {
  const root = mkdtempSync(join(tmpdir(), 'wip-legal-archive-'));
  const git = args => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const file = 'legal/versions/2026-12-03.1/terms.txt';
  const write = (path, content) => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), content); };
  const commit = () => { git(['add', '.']); git(['commit', '-qm', 'Fixture change']); return git(['rev-parse', 'HEAD']); };
  try {
    git(['init', '-q']); git(['config', 'user.name', 'Fixture']); git(['config', 'user.email', 'fixture@example.invalid']);
    write(file, 'Original contract\n'); const base = commit();
    const check = () => spawnSync(process.execPath, [script, '--base', base, '--head', git(['rev-parse', 'HEAD'])], { cwd: root, encoding: 'utf8' });
    assert.equal(check().status, 0);
    for (const mutation of [
      () => write(file, 'Changed contract\n'),
      () => rmSync(join(root, file)),
      () => renameSync(join(root, file), join(root, 'legal/versions/2026-12-03.1/renamed.txt')),
      () => write('legal/versions/2026-12-03.1/new-attachment.txt', 'New attachment\n'),
    ]) {
      git(['reset', '--hard', base]); mutation(); commit();
      const result = check(); assert.equal(result.status, 1, result.stdout + result.stderr); assert.match(result.stderr, /Published legal versions are immutable/);
    }
    git(['reset', '--hard', base]); write('legal/versions/2026-12-03.2/terms.txt', 'Next contract\n'); commit();
    const allowed = check(); assert.equal(allowed.status, 0, allowed.stderr);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
