import React from 'preact/compat';
import { PluginBase } from '../PluginBase.js';
import { readValuesWithDefault, updatePref } from '../../js/pref.js';
import { _ } from '../../js/i18n.js';
import { PAGE_STATE } from '../../js/sites/index.js';
import { TermChar } from '../../js/term_buf.js';
import { isFullWidth } from '../../js/wcwidth.js';
import { EntryListManager } from './EntryListManager.js';
import { AUTHOR_COL, AUTHOR_COL_END, cellsToText, isValidUserId, parseArticleRow } from './list_row.js';
import { nextCommentRow } from './comment_row.js';
import { BlacklistMatcher, addEntry, parseEntries, parseUserEntries, removeEntry } from './matcher.js';

const USERS_PREF = 'blacklistUsers';
const TITLES_PREF = 'blacklistTitles';

function makeNoticeLine(source, keepCols, text) {
  const cols = source.length;
  const line = source.slice(0, keepCols);
  const push = (ch) => {
    const cell = new TermChar(ch);
    cell.fg = 0;
    cell.bright = true; // dark gray
    line.push(cell);
    return cell;
  };
  for (const ch of text) {
    const wide = isFullWidth(ch);
    if (line.length + (wide ? 2 : 1) > cols) break;
    const cell = push(ch);
    if (wide) {
      cell.isDBCSLead = true;
      push('').isDBCSTrail = true;
    }
  }
  while (line.length < cols) push(' ');
  return line;
}

export class Blacklist extends PluginBase {
  static id = 'blacklist';
  static name = 'blacklist';
  static prefKey = 'enableBlacklist';
  static group = 'bbs';
  static icon = 'extension';
  static defaultPrefs = {
    enableBlacklist: false,
    [USERS_PREF]: [],
    [TITLES_PREF]: [],
  };

  static get title() {
    return _('plugin_blacklist_title');
  }

  static get description() {
    return _('plugin_blacklist_desc');
  }

  static renderOptions({ values = {}, handleValueChange }) {
    const manager = (pref, parse, textKey) =>
      React.createElement(EntryListManager, {
        key: pref,
        entries: parse(values[pref]),
        parse,
        title: _(`options_${textKey}_title`),
        placeholder: _(`options_${textKey}_placeholder`),
        emptyText: _(`options_${textKey}_empty`),
        onChange: (entries) => handleValueChange?.(pref, entries),
      });
    return React.createElement(
      React.Fragment,
      null,
      manager(USERS_PREF, parseUserEntries, USERS_PREF),
      manager(TITLES_PREF, parseEntries, TITLES_PREF)
    );
  }

  constructor(app, options = {}) {
    super(app, options);
    this._resetArticle();
    this._articleRows = [];
    this._menuTarget = { pos: null, user: null };
    this._decorateLines = (lines) => this.decorateLines(lines);
  }

  onInit() {
    this._loadEntries();
    this.listenApp('term:pref-change', (e) => {
      if (e?.key !== USERS_PREF && e?.key !== TITLES_PREF) return;
      this._loadEntries({ [e.key]: e.value });
      this._refresh();
    });
    this.listenAppWhileEnabled('term:easy-reading:update', (e) => {
      this._filterEasyReading(e?.content, e?.lines);
    });
  }

  onEnable() {
    this.view?.setLineDecorator?.(this._decorateLines);
    if (!this._initializing) this._refresh();
  }

  onDisable() {
    this.view?.setLineDecorator?.(null);
    for (const row of this._articleRows) {
      if (row.hidden) row.element.style.display = '';
    }
    this._articleRows = [];
    this._resetArticle();
    this.view?.redraw?.(true);
  }

  getContextMenuItems() {
    return [
      {
        id: 'blacklist_user',
        order: 7,
        visible: (app, { normalEnabled, targetPos } = {}) =>
          Boolean(this.enabled && normalEnabled && this._userForMenu(targetPos)),
        label: (app, { targetPos } = {}) => {
          const user = this._userForMenu(targetPos);
          const key = this.matcher.hasUser(user) ? 'cmenu_blacklistRemove' : 'cmenu_blacklistAdd';
          return `${_(key)} '${user}'`;
        },
        onClick: (app, { menuContext } = {}) => {
          const user = this._userForMenu(menuContext?.targetPos);
          if (user) this.toggleUser(user);
        },
      },
    ];
  }

  toggleUser(user) {
    if (!isValidUserId(user)) return;
    const { users } = this.matcher;
    const next = this.matcher.hasUser(user) ? removeEntry(users, user) : addEntry(users, user);
    updatePref(USERS_PREF, next);
    if (this.app?.prefValues) this.app.prefValues[USERS_PREF] = next;
    this.app?.onPrefChange?.(USERS_PREF, next);
  }

  /** Display hook of TermView: replaces blacklisted rows without touching the buffer. */
  decorateLines(lines) {
    const pageState = this.app?.site?.pageState;
    if (pageState !== PAGE_STATE.READING) this._resetArticle();
    if (this.matcher.isEmpty) return lines;
    if (pageState === PAGE_STATE.LIST) return this._decorateList(lines);
    if (pageState === PAGE_STATE.READING) return this._decorateArticle(lines);
    return lines;
  }

  _decorateList(lines) {
    return lines.map((line) => {
      const reason = this.matcher.matchArticleRow(line);
      if (!reason) return line;
      const author = '-'.padEnd(AUTHOR_COL_END - AUTHOR_COL + 1);
      return makeNoticeLine(line, AUTHOR_COL, `${author}□ ${_('blacklist_articleNotice')} ${reason}`);
    });
  }

  _decorateArticle(lines) {
    const result = lines.slice();
    let state = null;
    // The last row is the status bar.
    for (let row = 0; row < lines.length - 1; ++row) {
      const text = cellsToText(lines[row]);
      const seen = row === 0 ? this._hiddenRows.get(text) : undefined;
      let comment = nextCommentRow(state, text);
      if (seen && !comment.user) {
        // The header of this comment was scrolled out of the screen.
        comment = { user: seen.header.user, isHeader: false, state: seen };
      }
      state = comment.state;
      if (!this.matcher.hasUser(comment.user)) continue;
      if (state) this._hiddenRows.set(text, state);
      result[row] = makeNoticeLine(lines[row], 0, comment.isHeader ? `→ ${_('blacklist_commentNotice')}` : '');
    }
    return result;
  }

  /** Rows of easy reading are independent elements, so they can be removed from the layout. */
  _filterEasyReading(content, lines) {
    if (!content || !Array.isArray(lines)) return;
    const elements = content.childNodes;
    const count = Math.min(elements.length, lines.length);
    const rows = this._articleRows;
    // Pages are appended while reading: keep what is known about unchanged rows.
    let start = 0;
    while (start < count && rows[start]?.line === lines[start] && rows[start].element === elements[start]) {
      ++start;
    }
    rows.length = start;
    for (let i = start; i < count; ++i) {
      const comment = nextCommentRow(rows[i - 1]?.state ?? null, cellsToText(lines[i]));
      rows.push({ line: lines[i], element: elements[i], user: comment.user, state: comment.state, hidden: false });
      this._setRowHidden(rows[i]);
      if (comment.blankBefore && i > 0) {
        rows[i - 1].user = comment.user;
        this._setRowHidden(rows[i - 1]);
      }
    }
  }

  _setRowHidden(row) {
    const hidden = this.matcher.hasUser(row.user);
    if (hidden === row.hidden) return;
    row.hidden = hidden;
    row.element.style.display = hidden ? 'none' : '';
  }

  _resetArticle() {
    // Text of hidden rows -> comment state, see _decorateArticle().
    this._hiddenRows = new Map();
  }

  _loadEntries(changed = {}) {
    const prefs = { ...(this.app?.prefValues || readValuesWithDefault()), ...changed };
    if (this.matcher && changed[USERS_PREF] === undefined) prefs[USERS_PREF] = this.matcher.users;
    if (this.matcher && changed[TITLES_PREF] === undefined) prefs[TITLES_PREF] = this.matcher.titles;
    this.matcher = new BlacklistMatcher(prefs[USERS_PREF], prefs[TITLES_PREF]);
  }

  _refresh() {
    if (!this.enabled) return;
    this._resetArticle();
    const easyReading = this.app?.getPlugin?.('easy_reading');
    if (easyReading?.isActive?.()) {
      this._filterEasyReading(easyReading.content, easyReading.pageLines);
      this._articleRows.forEach((row) => this._setRowHidden(row));
    }
    this.view?.redraw?.(true);
  }

  // The screen may change while the menu is open, so resolve the target only once.
  _userForMenu(pos) {
    if (!pos) return null;
    if (this._menuTarget.pos !== pos) {
      this._menuTarget = { pos, user: this._findUser(pos) };
    }
    return this._menuTarget.user;
  }

  _findUser({ x, y, element }) {
    const easyReading = this.app?.getPlugin?.('easy_reading');
    if (easyReading?.isActive?.()) {
      const row = this._articleRows.find((item) => item.element === element || item.element.contains?.(element));
      return row?.user ?? null;
    }
    const lines = this.view?.buf?.lines;
    const row = this.view?.clientToPos?.(x, y)?.row;
    if (!lines || row === undefined || row >= lines.length - 1) return null;
    const pageState = this.app?.site?.pageState;
    if (pageState === PAGE_STATE.LIST) return parseArticleRow(lines[row])?.author ?? null;
    if (pageState !== PAGE_STATE.READING) return null;
    let state = this._hiddenRows.get(cellsToText(lines[0])) ?? null;
    let user = null;
    for (let i = 0; i <= row; ++i) {
      ({ user, state } = nextCommentRow(state, cellsToText(lines[i])));
    }
    return user;
  }
}

export default Blacklist;
