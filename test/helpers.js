'use strict';

// ユーザースクリプトを jsdom 上で実行するための共通処理。
// 外部への通信は行わない（jsdom はリソースを読み込まない設定のまま使う）。
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.join(__dirname, '..');

function createPage({ html = '', url = 'https://my.saaske.com/' } = {}) {
  const dom = new JSDOM(`<!DOCTYPE html><html><head></head><body>${html}</body></html>`, {
    url,
    runScripts: 'outside-only',
    virtualConsole: new VirtualConsole(), // スクリプトの console 出力は捨てる
  });
  const { window } = dom;

  // jsdom は innerText 未実装のため textContent で代用する
  Object.defineProperty(window.HTMLElement.prototype, 'innerText', {
    configurable: true,
    get() { return this.textContent; },
    set(value) { this.textContent = value; },
  });

  const clipboard = [];
  Object.defineProperty(window.navigator, 'clipboard', {
    value: { writeText: (text) => { clipboard.push(text); return Promise.resolve(); } },
  });

  const alerts = [];
  window.alert = (message) => alerts.push(message);

  return { window, document: window.document, clipboard, alerts };
}

function runScript(window, relativePath) {
  window.eval(fs.readFileSync(path.join(ROOT, relativePath), 'utf8'));
}

function loadJQuery(window) {
  window.eval(fs.readFileSync(require.resolve('jquery'), 'utf8'));
}

// Promise や MutationObserver のコールバックを処理させる
const flush = () => new Promise((resolve) => setImmediate(resolve));

// jsdom 側の realm で作られた値を、deepStrictEqual で比較できる値に変換する
const plain = (value) => JSON.parse(JSON.stringify(value));

module.exports = { ROOT, createPage, runScript, loadJQuery, flush, plain };
