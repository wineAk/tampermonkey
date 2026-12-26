'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { createPage, runScript, flush } = require('./helpers');

test('jobcan: 15分以上の残業を赤字にする', () => {
  const row = (time) => `<tr>${'<td></td>'.repeat(7)}<td>${time}</td></tr>`;
  const page = createPage({
    html: `<div id="search-result"><div class="table-responsive text-nowrap"><table><tbody>
      ${row('00:14')}${row('00:15')}${row('01:00')}</tbody></table></div></div>`,
  });
  runScript(page.window, 'jobcan/overtime-hours.tampermonkey.user.js');
  const colors = [...page.document.querySelectorAll('td:nth-child(8)')].map((e) => e.style.color);
  assert.deepStrictEqual(colors, ['', 'rgb(255, 0, 0)', 'rgb(255, 0, 0)']);
});

test('gmail: ボタンを1つだけ追加し、本文をコピーする', async () => {
  const page = createPage({ html: '' });
  const { window, document } = page;
  runScript(window, 'gmail/body-copy.tampermonkey.user.js');
  document.body.innerHTML = '<div class="adn"><div class="gE iv gt"></div><div class="a3s">本文です</div></div>';
  await flush();
  document.body.appendChild(document.createElement('div'));
  await flush();

  const buttons = document.querySelectorAll('.gmail-copy-button');
  assert.strictEqual(buttons.length, 1);
  buttons[0].click();
  await flush();
  assert.deepStrictEqual(page.clipboard, ['本文です']);
});

test('wiki: コードブロックの内容をコピーする', () => {
  const page = createPage({ html: '<div id="wiki"><pre class="hljs"><code>echo 1</code></pre></div>' });
  page.window.setTimeout = () => 0;
  runScript(page.window, 'wiki/clipboard.tampermonkey.user.js');
  const button = page.document.querySelector('.clipboard-btn');
  button.click();
  assert.deepStrictEqual(page.clipboard, ['echo 1']);
  assert.strictEqual(button.textContent, '✅コピー完了');
});

test('b2: ロード後にサムネイルをリンク先の画像に差し替える', () => {
  const page = createPage({
    html: `<table id="application_list"><tbody><tr>${'<td></td>'.repeat(11)}
      <td><a href="https://example.com/full.png"><img src="thumb.png"></a></td></tr></tbody></table>`,
  });
  runScript(page.window, 'b2/admin-image-view.tampermonkey.user.js');
  page.window.dispatchEvent(new page.window.Event('load'));
  const img = page.document.querySelector('img');
  assert.strictEqual(img.src, 'https://example.com/full.png');
  assert.strictEqual(img.width, 60);
  assert.strictEqual(img.height, 89);
});

test('custom-script-prompt: パネルを一度だけ追加し、質問を含むプロンプトをコピーする', async () => {
  const page = createPage({ url: 'https://example.works.app/' });
  const { window, document } = page;
  const opened = [];
  window.open = (url) => opened.push(url);
  runScript(window, 'works/custom-script-prompt.tampermonkey.user.js');
  runScript(window, 'works/custom-script-prompt.tampermonkey.user.js');
  assert.strictEqual(document.querySelectorAll('#chatgpt-assistant-toggle').length, 1);

  const container = document.querySelector('#chatgpt-assistant-container');
  document.querySelector('#chatgpt-assistant-toggle').click();
  assert.strictEqual(container.style.right, '0px');

  document.querySelector('#gpt-question').value = '  テスト質問  ';
  document.querySelector('#generate').click();
  await flush();
  assert.match(page.clipboard[0], /# 質問\nテスト質問\n/);
  assert.deepStrictEqual(opened, ['https://chat.openai.com/?clipboard']);
});
