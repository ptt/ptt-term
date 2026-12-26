import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from '../src/js/event.js';
import { PAGE_STATE } from '../src/js/sites/index.js';
import { Blacklist } from '../src/plugins/blacklist/index.js';
import { TermChar } from '../src/js/term_buf.js';
import { stringWidth, wcwidth } from '../src/js/wcwidth.js';
import { cellsToText, parseArticleRow } from '../src/plugins/blacklist/list_row.js';
import { nextCommentRow } from '../src/plugins/blacklist/comment_row.js';
import {
  BlacklistMatcher,
  addEntry,
  parseEntries,
  parseUserEntries,
  removeEntry,
} from '../src/plugins/blacklist/matcher.js';

function makeLine(text, cols = 80) {
  const line = [];
  for (const ch of text) {
    const lead = new TermChar(ch);
    line.push(lead);
    if (wcwidth(ch) === 2) {
      lead.isDBCSLead = true;
      const trail = new TermChar('');
      trail.isDBCSTrail = true;
      line.push(trail);
    }
  }
  while (line.length < cols) line.push(new TermChar(' '));
  return line;
}

function commentUsers(rows) {
  let state = null;
  return rows.map((text) => {
    const result = nextCommentRow(state, text);
    state = result.state;
    return result.user;
  });
}

const rightAlign = (left, right, width) =>
  left + ' '.repeat(width - stringWidth(left) - stringWidth(right)) + right;

test('blacklist: parses article rows by cell', () => {
  assert.deepEqual(parseArticleRow(makeLine(' 350024 + 2 6/14 a0930307148  R: [閒聊] 烙印勇士')), {
    author: 'a0930307148',
    title: '[閒聊] 烙印勇士',
  });
  // 12 characters, the longest id, is not truncated.
  assert.equal(parseArticleRow(makeLine('  62349 +99 7/09 abcdefghijkl □ [問卦] 測試')).author, 'abcdefghijkl');
  // Both generations of the cursor mark, and a pinned article.
  assert.equal(parseArticleRow(makeLine('●62349 + 6 7/09 someone      □ 標題')).author, 'someone');
  assert.equal(parseArticleRow(makeLine('> 62349 + 6 7/09 someone      □ 標題')).author, 'someone');
  assert.equal(parseArticleRow(makeLine('   ★    35 7/09 someone      □ [公告] 板規')).author, 'someone');
});

test('blacklist: ignores rows that are not articles', () => {
  for (const text of [
    '',
    '  62349 + 6 7/09 -            □ (本文已被刪除) [someone]',
    '  62349   6 9/20 [系統]       □ 公告',
    '   編號    日 期 作  者       文  章  標  題',
    '種類：1.閒聊 2.問題 3.情報 4.心得 5.討論 6.其他 7.Vtub 8.自介 (1-8或不選)',
    '  1. 不得張貼與本板無關的文章 someone',
  ]) {
    assert.equal(parseArticleRow(makeLine(text)), null, text);
  }
});

test('blacklist: matches ids exactly and titles by keyword, ignoring case', () => {
  const matcher = new BlacklistMatcher(['SomeOne'], ['Vtub']);
  assert.equal(matcher.matchArticleRow(makeLine('  62349 + 6 7/09 someone      □ 標題')), 'someone');
  assert.equal(matcher.matchArticleRow(makeLine('  62349 + 6 7/09 someone2     □ 標題')), null);
  assert.equal(matcher.matchArticleRow(makeLine('  62349 + 6 7/09 other        □ [VTUB] 標題')), 'Vtub');
  assert.equal(new BlacklistMatcher().isEmpty, true);
});

test('blacklist: normalizes entries', () => {
  assert.deepEqual(parseEntries(' a \n\nA\nb'), ['a', 'b']);
  assert.deepEqual(parseEntries(undefined), []);
  assert.deepEqual(parseUserEntries(['good', '1bad', 'has space', 'waytoolongtobeanid', null]), ['good']);
  assert.deepEqual(addEntry(['a'], 'A'), ['a']);
  assert.deepEqual(removeEntry(['Abc', 'd'], 'aBC'), ['d']);
});

test('blacklist: recognizes classic comments only with a timestamp', () => {
  assert.deepEqual(
    commentUsers([
      '推 abc123: 推推                                              07/09 12:34',
      '噓 Bad : 噓                                          1.2.3.4 07/09 12:34',
      '→ tony : 內文引用沒有時間',
      '※ 編輯: someone (1.2.3.4), 07/09/2026 12:34:56',
      '推 waytoolongtobeanid: x                                     07/09 12:34',
    ]),
    ['abc123', 'Bad', null, null, null]
  );
});

test('blacklist: follows multi-row comments of every theme', () => {
  assert.deepEqual(
    commentUsers(['╭ [1] bad ──── 07/09/2026 12:34', '│ 第一行', '│ 第二行', '├ [2] good ──── 07/09/2026 12:35', '│ 內容', '※ 其他']),
    ['bad', 'bad', 'bad', 'good', 'good', null]
  );
  // Plain theme: the id is repeated, or replaced by an arrow.
  assert.deepEqual(
    commentUsers([
      rightAlign('bad: 第一行', '07/09 12:34 #1', 80),
      'bad: 第二行',
      '→   第三行',
      rightAlign('good: 第一行', '07/09 12:34 [2]', 79),
      '內文',
    ]),
    ['bad', 'bad', 'bad', 'good', null]
  );
  // Classic look, aligned, and tight themes.
  assert.deepEqual(
    commentUsers([rightAlign('推 bad: 第一行', '07/09 12:34 #1', 80), '→ bad: 第二行', '→ good: 不同人']),
    ['bad', 'bad', null]
  );
  assert.deepEqual(
    commentUsers([rightAlign('bad         : 第一行', '07/09 12:34 #1', 80), ' '.repeat(14) + '第二行', '  內文']),
    ['bad', 'bad', null]
  );
  assert.deepEqual(
    commentUsers([rightAlign('→ bad:第一行', '推 07/09 12:34 #1', 80), '   bad:第二行']),
    ['bad', 'bad']
  );
});

test('blacklist: joins one blank row inside a comment', () => {
  const header = rightAlign('bad         : 第一行', '07/09 12:34 #1', 80);
  const start = nextCommentRow(null, header);
  const blank = nextCommentRow(start.state, ' '.repeat(80));
  const joined = nextCommentRow(blank.state, ' '.repeat(14) + '第三行');
  assert.equal(blank.user, null);
  assert.equal(joined.user, 'bad');
  assert.equal(joined.blankBefore, true);
  assert.equal(nextCommentRow(blank.state, '內文').user, null);
  assert.equal(nextCommentRow(blank.state, ' '.repeat(80)).state, null);
});

test('blacklist: accepts a header without time only when the time did not fit', () => {
  const full = rightAlign(`abcdefgh: ${'字'.repeat(30)}`, '#12', 80);
  assert.deepEqual(commentUsers([full]), ['abcdefgh']);
  assert.deepEqual(commentUsers([rightAlign('abcdefgh: 短句', '#12', 80), 'someone: 某句話 #3']), [null, null]);
});


function setup({ users = ['bad'], titles = [], pageState = PAGE_STATE.READING, rows = [] } = {}) {
  const app = new EventEmitter();
  app.prefValues = { enableBlacklist: true, blacklistUsers: users, blacklistTitles: titles };
  app.site = { pageState };
  app.onPrefChange = (key, value) => app.emit('term:pref-change', { key, value });
  app.view = {
    buf: { lines: rows.map((text) => makeLine(text)) },
    redraws: 0,
    setLineDecorator(fn) { this.decorator = fn; },
    redraw() { ++this.redraws; },
    clientToPos: (x, y) => ({ col: x, row: y }),
  };
  const plugin = new Blacklist(app);
  plugin.init();
  const show = (texts) => app.view.decorator(texts.map((text) => makeLine(text))).map((line) => {
    assert.equal(line.length, 80);
    return cellsToText(line).trimEnd();
  });
  return { app, plugin, show };
}

const classic = (user) => `推 ${user}: 內容 07/09 12:34`;

test('blacklist plugin: is off by default and hooks the view only while enabled', () => {
  assert.equal(Blacklist.defaultPrefs.enableBlacklist, false);
  const { app, plugin } = setup();
  assert.equal(typeof app.view.decorator, 'function');
  plugin.setEnabled(false, false);
  assert.equal(app.view.decorator, null);
});

test('blacklist plugin: masks list rows in place and leaves the source alone', () => {
  const { app } = setup({ pageState: PAGE_STATE.LIST });
  const hit = makeLine('● 2349 + 6 7/09 bad          □ 標題');
  const miss = makeLine('  62350 + 6 7/09 good         □ 標題');
  const shown = app.view.decorator([hit, miss]);
  assert.match(cellsToText(shown[0]), /^● 2349 \+ 6 7\/09 - {12}□ .* bad *$/);
  assert.equal(shown[0].length, 80);
  assert.equal(shown[1], miss);
  assert.match(cellsToText(hit), /bad .*標題/);
});

test('blacklist plugin: does not touch lists rows while reading, nor the status bar', () => {
  const list = '  62349 + 6 7/09 bad          □ 標題';
  const { show } = setup();
  assert.deepEqual(show([list, classic('good'), classic('bad')]), [list, classic('good'), classic('bad')]);
});

test('blacklist plugin: keeps hiding a comment whose header was scrolled out', () => {
  const { app, show } = setup();
  const header = '[1] bad 07/09/2026 12:34';
  const [first, body] = show([header, '│ 一', '│ 二', '內文', '']);
  assert.notEqual(first, header);
  assert.equal(body, '');
  assert.deepEqual(show(['│ 一', '│ 二', '內文', '']), ['', '', '內文', '']);
  // Another article must not inherit it.
  app.site.pageState = PAGE_STATE.LIST;
  show(['', '']);
  app.site.pageState = PAGE_STATE.READING;
  assert.deepEqual(show(['│ 一', '']), ['│ 一', '']);
});

test('blacklist plugin: removes rows from easy reading and restores them', () => {
  const { app, plugin } = setup();
  const texts = [classic('bad'), classic('good'), '[2] bad 07/09/2026 12:34', '│ 一'];
  const lines = texts.map((text) => makeLine(text));
  const content = { childNodes: lines.map(() => ({ style: { display: '' } })) };
  const displays = () => content.childNodes.map((el) => el.style.display);
  app.getPlugin = () => ({ isActive: () => true, content, pageLines: lines });
  const update = (count) => app.emit('term:easy-reading:update', {
    content: { childNodes: content.childNodes.slice(0, count) },
    lines: lines.slice(0, count),
  });
  update(3);
  update(4); // appended page continues the comment
  assert.deepEqual(displays(), ['none', '', 'none', 'none']);

  const label = (element) => {
    const [item] = plugin.getContextMenuItems();
    const context = { normalEnabled: true, targetPos: { x: 0, y: 0, element } };
    return item.visible(app, context) ? item.label(app, context) : null;
  };
  assert.match(label(content.childNodes[1]), /'good'/);
  assert.equal(label({}), null);

  plugin.toggleUser('good');
  assert.deepEqual(displays(), ['none', 'none', 'none', 'none']);
  plugin.toggleUser('BAD');
  assert.deepEqual(displays(), ['', 'none', '', '']);
  plugin.setEnabled(false, false);
  assert.deepEqual(displays(), ['', '', '', '']);
});

test('blacklist plugin: context menu targets the row and toggles the user', () => {
  const { app, plugin } = setup({
    users: [],
    pageState: PAGE_STATE.LIST,
    rows: ['【板主】', '  62349 + 6 7/09 SomeOne      □ 標題', 'footer'],
  });
  const [item] = plugin.getContextMenuItems();
  const at = (y) => ({ normalEnabled: true, targetPos: { x: 20, y, element: null } });
  assert.equal(item.visible(app, at(0)), false);
  assert.equal(item.visible(app, { normalEnabled: true, targetPos: null }), false);
  const context = at(1);
  assert.equal(item.visible(app, context), true);
  // The screen changes while the menu is open: still act on what was clicked.
  app.view.buf.lines[1] = makeLine('  62350 + 6 7/09 other        □ 標題');
  item.onClick(app, { menuContext: context });
  assert.deepEqual(app.prefValues.blacklistUsers, ['SomeOne']);
  assert.equal(app.view.redraws > 0, true);
  item.onClick(app, { menuContext: context });
  assert.deepEqual(app.prefValues.blacklistUsers, []);
});
