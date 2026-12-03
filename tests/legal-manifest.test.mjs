import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const version = '2026-12-03.1';
const prefix = `/legal/versions/${version}/`;
const sha256 = value => createHash('sha256').update(value).digest('hex');
const manifestBytes = readFileSync(join(root, prefix, 'manifest.json'));
const manifest = JSON.parse(manifestBytes);
const legalFile = (url, directory = root) => {
  const parsed = new URL(url);
  assert.equal(parsed.origin, 'https://weldinspectpro.com');
  assert.equal(parsed.search, ''); assert.equal(parsed.hash, '');
  assert.ok(parsed.pathname.startsWith(prefix));
  return readFileSync(join(directory, parsed.pathname));
};

test('published manifest pins all six standalone legal documents and source-faithful downloads', () => {
  assert.equal(manifest.version, version); assert.equal(manifest.language, 'nl');
  assert.match(readFileSync(join(root, prefix, 'manifest.sha256'), 'utf8'), new RegExp(`^${sha256(manifestBytes)}  manifest\\.json\\n$`));
  assert.deepEqual(manifest.documents.map(doc => doc.id), ['terms', 'dpa', 'privacy', 'cookies', 'service', 'subprocessors']);
  for (const doc of manifest.documents) {
    const html = legalFile(doc.url), download = legalFile(doc.download_url);
    assert.equal(sha256(html), doc.sha256, doc.id);
    assert.equal(sha256(download), doc.download_sha256, doc.id);
    assert.equal(download.toString(), readFileSync(join(root, `docs/legal/${version}/${doc.id}.md`), 'utf8').trimEnd() + '\n', doc.id);
    assert.doesNotMatch(html.toString(), /<script\b|<link\b[^>]*rel=["']stylesheet["']|<img\b/i);
    assert.match(html.toString(), /@media print/);
    assert.match(html.toString(), /Contract language: Dutch/);
    assert.ok(html.toString().includes(`https://weldinspectpro.com${prefix}dpa.html`));
  }
});

test('single saved contract bundle contains full terms, DPA and their fixed attachments', () => {
  const bundle = manifest.contract_bundle;
  const html = legalFile(bundle.url), text = legalFile(bundle.download_url);
  assert.equal(sha256(html), bundle.sha256); assert.equal(sha256(text), bundle.download_sha256);
  for (const id of ['terms', 'dpa', 'service', 'subprocessors']) {
    const source = readFileSync(join(root, `docs/legal/${version}/${id}.md`), 'utf8').trim();
    assert.ok(text.toString().includes(source), id);
  }
  assert.doesNotMatch(html.toString(), /<script\b|<link\b[^>]*rel=["']stylesheet["']/i);
});

test('built release preserves exact manifest and document bytes', { skip: !existsSync(join(root, 'dist/release.json')) }, () => {
  const output = join(root, 'dist');
  assert.deepEqual(readFileSync(join(output, prefix, 'manifest.json')), manifestBytes);
  for (const doc of [...manifest.documents, manifest.contract_bundle]) {
    assert.equal(sha256(legalFile(doc.url, output)), doc.sha256, doc.title);
    assert.equal(sha256(legalFile(doc.download_url, output)), doc.download_sha256, doc.title);
  }
});
