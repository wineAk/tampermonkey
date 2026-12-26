'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { createPage, runScript, loadJQuery, flush, plain } = require('./helpers');

test('add-tab: サポート案件のみタブを追加し、完了案件は除く', () => {
  const page = createPage({
    html: `<span title="c00029295"></span>
      <div class="project" id="a"><a rel="projects_detail">[受注]サスケ ｻﾎﾟｰﾄ(年間)</a></div>
      <div class="project" id="b"><a rel="projects_detail">[完了]サスケ サポート</a></div>
      <div class="project" id="c"><a rel="projects_detail">サスケ 導入</a></div>
      <table class="detail_tab"><tr><td class="storage"></td></tr></table>`,
  });
  runScript(page.window, 'ssk/add-tab.tampermonkey.user.js');

  const tabs = page.document.querySelectorAll('td.tab_support.send_tab');
  assert.strictEqual(tabs.length, 1);
  assert.strictEqual(tabs[0].textContent, 'サスケ サポート');
  const marked = [...page.document.querySelectorAll('.saaske_support')].map((e) => e.id);
  assert.deepStrictEqual(marked, ['a']);
});

test('direct-link-add-top: 見出しの先頭にリンクを追加する', () => {
  const page = createPage({
    html: `<div class="direct_link"><a href="https://my.saaske.com/d?id=1">link</a></div>
      <div id="contents"><div class="page_title"><h1>案件</h1></div></div>`,
  });
  runScript(page.window, 'ssk/direct-link-add-top.tampermonkey.user.js');
  const link = page.document.querySelector('h1 > span:first-child > a.jq_copy');
  assert.strictEqual(link.href, 'https://my.saaske.com/d?id=1');
});

test('projects-click-top-scroll: クリックで先頭へスクロールする', () => {
  const page = createPage({ html: '<a rel="projects_detail">案件</a>' });
  const calls = [];
  page.window.scroll = (options) => calls.push(options);
  runScript(page.window, 'ssk/projects-click-top-scroll.tampermonkey.user.js');
  page.document.querySelector('a').click();
  assert.deepStrictEqual(plain(calls), [{ top: 0, behavior: 'smooth' }]);
});

for (const [url, image] of [
  ['https://my.saaske.com/sfa/cgi/index.cgi', 'salse'],
  ['https://my.saaske.com/cti/cgi/index.cgi?task=cti', 'cti_call'],
  ['https://my.saaske.com/cgi-bin2/index.cgi', 'cgi-bin2'],
  ['https://admin.work-s.app/', 'works'],
  ['https://my.saaske.com/unknown/', null],
]) {
  test(`favicon: ${url} -> ${image}`, () => {
    const page = createPage({ url });
    page.window.setTimeout = () => 0;
    runScript(page.window, 'ssk/favicon.tampermonkey.user.js');
    const link = page.document.querySelector('link[rel="icon"]');
    assert.strictEqual(
      link && link.href,
      image && `https://wineak.github.io/tampermonkey/ssk/images/${image}.png`,
    );
  });
}

test('calendar: 祝日・日曜・土曜・平日を判定し、入力値を保持する', async () => {
  const page = createPage({ html: '<div id="box"></div>' });
  const { window, document } = page;
  window.fetch = async () => ({ json: async () => ({ '2026-01-01': '元日' }) });
  let options;
  window.$ = (target) => ({
    datepicker: (_, value) => { options = value; document.querySelector('.hasDatepicker').value = ''; },
    val: (value) => { target.value = value; },
  });
  runScript(window, 'ssk/calendar.tampermonkey.user.js');
  document.querySelector('#box').innerHTML = '<input class="hasDatepicker" value="2026-05-01">';
  await flush();
  await flush();

  const day = (d) => plain(options.beforeShowDay(new window.Date(2026, 0, d)));
  assert.deepStrictEqual(day(1), [true, 'calendar-hol', '元日']);
  assert.deepStrictEqual(day(4), [true, 'calendar-sun']);
  assert.deepStrictEqual(day(3), [true, 'calendar-sat']);
  assert.deepStrictEqual(day(5), [true]);
  assert.strictEqual(document.querySelector('.hasDatepicker').value, '2026-05-01');
});

test('account-create: 先頭の1件をフォームに入力し、残りを保存する', () => {
  const page = createPage({
    html: `<div id="main"><form><div><input type="hidden">
        <input type="submit" value="add">
        <input name="ac_name"><input name="ac_id"><input name="ac_pass"><input name="ac_pass2">
        <input name="ac_email"><input name="ac_authorize" value="1">
        <select name="ac_section"><option value="1">本社</option><option value="2">支社</option></select>
        <input type="checkbox" name="ac_mobile"><input name="ac_icon">
      </div></form></div>`,
  });
  const { window, document } = page;
  loadJQuery(window);
  let submitted = 0;
  document.querySelector('[type=submit]').addEventListener('click', (e) => { e.preventDefault(); submitted++; });
  window.sessionStorage.setItem('account_list', JSON.stringify([
    { name: 'テスト', id: 'u1', pass: 'dummy', email: 'u1@example.com', authorize: 'ユーザー', section: '支社', mobile: '有', icon: '女性' },
    { name: '次の人' },
  ]));
  window.setTimeout = (fn) => fn();
  runScript(window, 'ssk/account-create.tampermonkey.user.js');

  const value = (name) => document.querySelector(`[name=${name}]`).value;
  assert.deepStrictEqual(
    ['ac_name', 'ac_id', 'ac_pass', 'ac_pass2', 'ac_email', 'ac_authorize', 'ac_section', 'ac_icon'].map(value),
    ['テスト', 'u1', 'dummy', 'dummy', 'u1@example.com', '0', '2', 'icon11'],
  );
  assert.strictEqual(document.querySelector('[name=ac_mobile]').checked, true);
  assert.strictEqual(submitted, 1);
  assert.deepStrictEqual(JSON.parse(window.sessionStorage.getItem('account_list')), [{ name: '次の人' }]);
});

test('errorMailCheck: エラーコードを抽出し、原因を見出しに表示する', () => {
  const page = createPage({
    html: `<div id="contents"><table></table><p></p><p></p>
      <table><caption>before</caption><tbody><tr></tr><tr></tr><tr></tr>
      <tr><td>550 5.1.1 user unknown</td></tr></tbody></table></div>`,
  });
  runScript(page.window, 'ssk/tmp/errorMailCheck.tampermonkey.user.js');
  const captions = [...page.document.querySelectorAll('caption')].map((e) => e.textContent);
  assert.deepStrictEqual(captions, [
    'errorCodeRFC [xxx]',
    'errorCodeOriginal [x.x.x]',
    '[550 5.1.1] ユーザーが存在しない',
  ]);
});

test('totalAccounts: 保存済みの値に現在ページの値を足して次ページへ進む', () => {
  const page = createPage({
    url: 'https://my.saaske.com/a/cgi/index.cgi?task=report&page=2',
    html: `<div id="contents"><table><tbody><tr class="pickup"><td><b><a>3</a></b></td></tr></tbody></table></div>
      <div class="pagelink_b"><a>次の 20 件</a></div>`,
  });
  let clicked = 0;
  page.document.querySelector('.pagelink_b > a').addEventListener('click', () => clicked++);
  page.window.sessionStorage.setItem('accounts', '[2]');
  runScript(page.window, 'ssk/tmp/totalAccounts.tampermonkey.user.js');
  assert.strictEqual(page.window.sessionStorage.getItem('accounts'), '[2,3]');
  assert.strictEqual(clicked, 1);
});
