'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { createPage, runScript, flush } = require('./helpers');

const BASE = 'https://my.saaske.com/sfa/cgi/index.cgi';

const salesHtml = `<div id="main"><table><caption></caption><tbody>
  <tr>
    <th><a href="https://my.saaske.com/x?dt_code=D1&projects=P1">テスト商事
続き</a></th>
    <td></td><td></td><td>保守（サンプル社）
備考</td><td></td><td></td><td></td><td></td><td></td><td></td>
  </tr>
  <tr class="sum"><th>合計</th></tr>
</tbody></table></div>`;

test('salse-amount: 対象行を JSON にしてコピーし、合計行は除外する', async () => {
  // td:nth-child は th を含めて数える
  const html = salesHtml.replace(
    /<td><\/td><td><\/td><td>保守[\s\S]*?<\/tr>/,
    `<td></td><td>保守（サンプル社）
備考</td><td></td><td></td><td></td><td></td><td></td><td>\\12,345.6</td></tr>`,
  );
  const page = createPage({ html, url: `${BASE}?task=aggrigate&action=sales_month` });
  runScript(page.window, 'ssk/salse-amount.tampermonkey.user.js');
  page.document.querySelector('caption > button').click();
  await flush();

  assert.deepStrictEqual(JSON.parse(page.clipboard[0]), [{
    saaske_code: 'D1',
    project_code: 'P1',
    company: 'テスト商事',
    amount: 12346,
    project_name: '保守（サンプル社）',
    project_name_company: 'サンプル社',
  }]);
  assert.deepStrictEqual(page.alerts, ['JSONをコピーしました']);
});

test('salse-amount: 対象外の URL ではボタンを出さない', () => {
  const page = createPage({ html: salesHtml, url: `${BASE}?task=other` });
  runScript(page.window, 'ssk/salse-amount.tampermonkey.user.js');
  assert.strictEqual(page.document.querySelector('button'), null);
});

const billHtml = `<div id="contents"><div class="tab_box"></div><table><tbody>
  <tr class="pickup">
    <td><a href="https://my.saaske.com/x?cl_code=C1">テスト商事</a></td>
    <td></td><td></td><td>1,100</td><td></td><td>\\11,000</td>
  </tr>
  <tr><th id="last">2026-02-28</th></tr>
  <tr><th id="other">2026-01-31</th></tr>
</tbody></table></div>`;

function billPage(query) {
  const page = createPage({ html: billHtml, url: `https://my.saaske.com/a/cgi/index.cgi?${query}` });
  const RealDate = page.window.Date;
  page.window.Date = class extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(2026, 2, 15);
      else super(...args);
    }
  };
  runScript(page.window, 'ssk/admin-amount.tampermonkey.user.js');
  return page;
}

test('admin-amount: 税抜金額の JSON をコピーし、先月末以外の日付を強調する', async () => {
  const page = billPage('task=bill');
  const button = page.document.querySelector('.tab_box > button');
  assert.strictEqual(button.textContent, 'JSON取得');
  button.click();
  await flush();

  assert.deepStrictEqual(JSON.parse(page.clipboard[0]), [{ cl_code: 'C1', company: 'テスト商事', amount: 10000 }]);
  assert.strictEqual(page.document.querySelector('#last').style.color, '');
  assert.strictEqual(page.document.querySelector('#other').style.color, 'red');
});

test('admin-amount: bl_kind=1 では TSV をコピーする', async () => {
  const page = billPage('task=bill&bl_kind=1');
  const button = page.document.querySelector('.tab_box > button');
  assert.strictEqual(button.textContent, 'TSV取得');
  button.click();
  await flush();
  assert.deepStrictEqual(page.clipboard, ['テスト商事\t1100\n']);
});
