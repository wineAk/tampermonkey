'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ROOT } = require('./helpers');

const DIRS = ['b2', 'gmail', 'jobcan', 'ssk', 'wiki', 'works'];
const scripts = DIRS.flatMap((dir) =>
  fs.readdirSync(path.join(ROOT, dir), { recursive: true })
    .filter((file) => file.endsWith('.user.js'))
    .map((file) => path.posix.join(dir, file.split(path.sep).join('/'))),
);

for (const script of scripts) {
  test(`${script}: 構文とメタデータ`, () => {
    const source = fs.readFileSync(path.join(ROOT, script), 'utf8');
    assert.doesNotThrow(() => new vm.Script(source, { filename: script }));
    const header = source.match(/\/\/ ==UserScript==([\s\S]*?)\/\/ ==\/UserScript==/);
    assert.ok(header, 'UserScript ヘッダーがある');
    for (const key of ['name', 'version', 'match']) {
      assert.match(header[1], new RegExp(`^// @${key}\\s+\\S`, 'm'));
    }
  });
}

test('README の配布URLは実在するファイルを指す', () => {
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  const links = [...readme.matchAll(/https:\/\/wineak\.github\.io\/tampermonkey\/(\S+\.user\.js)/g)];
  assert.ok(links.length > 0);
  for (const [, file] of links) assert.ok(scripts.includes(file), file);
});
