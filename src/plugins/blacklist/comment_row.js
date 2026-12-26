/**
 * Recognition of comment rows in a PTT article.
 *
 * The formats below are ported from abccbaandy/PttChrome (GPL-2.0,
 * src/js/comment_parse.js), which verified them against pttbbs sources.
 * Anything not recognized is treated as article text and is never hidden.
 *
 * - classic:  "推 id: text   MM/DD HH:MM", always a single row
 * - bracket:  "[N] id ... MM/DD/YYYY HH:MM", followed by "│ text" rows
 * - themed:   "id: text   MM/DD HH:MM [N]" or "... #N", with several themes that
 *             differ in the prefix, followed by rows indented or prefixed by id
 */

import { stringWidth } from '../../js/wcwidth.js';

const CLASSIC_RE =
  /^(?:推|噓|→)\s+([A-Za-z][0-9A-Za-z]{1,11})\s*:.*\s\d{1,2}\/\d{2}\s+\d{2}:\d{2}\s*$/;

const BRACKET_RE =
  /^(?:[╭├] )?\[\d+\] ([A-Za-z][0-9A-Za-z]{1,11}) (?:.*\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}|留言已刪除|留言不顯示 \(.*\))\s*$/;

const THEMED_RE =
  /^(推 )?( *)([A-Za-z][0-9A-Za-z]{1,11})( *): .*? +(?:(?:\d{1,3}(?:\.\d{1,3}){3}|[0-9A-Fa-f]*:[0-9A-Fa-f:]+) )?(?:\d{2}\/\d{2}(?:\/\d{4})? )?\d{2}:\d{2} (?:\[~?\d+\]|#~?\d+)\s*$/;

const TIGHT_RE =
  /^→ ([A-Za-z][0-9A-Za-z]{1,11}):.*?( +)(推 )?(?:\d{2}\/\d{2}(?:\/\d{4})? )?\d{2}:\d{2} (\[~?\d+\]|#~?\d+)\s*$/;

const THEMED_PREFIX_RE = /^(推 )?( *)([A-Za-z][0-9A-Za-z]{1,11})( *): /;
const TIGHT_PREFIX_RE = /^→ ([A-Za-z][0-9A-Za-z]{1,11}):/;
const FLOOR_TAG_RE = / (#~?\d+)$/;

const ID_LEN = 12;
const FULL_WIDTH = 80;
const MAX_CONTENT_WIDTH = 60;
const TIME_ROOM = 13;

// `indent` is the column where the text starts; `prefix` is what a following
// row of the same comment starts with, or null when it is only indented.
function themedHeader(match) {
  const mark = match[1] || '';
  const pad = match[2].length;
  const user = match[3];
  const tail = match[4].length;
  // Only the aligned theme pads ids, on one side, up to the maximum id length.
  if (pad && tail) return null;
  if (pad + tail && (mark || pad + tail + user.length !== ID_LEN)) return null;
  return {
    user,
    indent: (mark ? 3 : 0) + pad + user.length + tail + 2,
    prefix: mark ? `→ ${user}: ` : pad + tail === 0 ? `${user}: ` : null,
  };
}

function tightHeader(user) {
  return { user, indent: 3 + user.length + 1, prefix: `   ${user}:` };
}

// Long comments may leave no room for the time, only " #N" at the last column.
// Article text can look similar, so require that the time really did not fit.
function parseHeaderWithoutTime(text) {
  const row = text.trimEnd();
  const tag = FLOOR_TAG_RE.exec(row);
  if (!tag || stringWidth(row) !== FULL_WIDTH) return null;
  const themed = THEMED_PREFIX_RE.exec(row);
  const tight = themed ? null : TIGHT_PREFIX_RE.exec(row);
  const prefix = themed || tight;
  if (!prefix) return null;
  const content = row.slice(prefix[0].length, tag.index).trimEnd();
  if (!content) return null;
  const width = stringWidth(content);
  if (width > MAX_CONTENT_WIDTH) return null;
  const used = width >= MAX_CONTENT_WIDTH - 2 ? MAX_CONTENT_WIDTH : width;
  const room = FULL_WIDTH - stringWidth(prefix[0]) - used - tag[1].length;
  if (room >= TIME_ROOM) return null;
  return themed ? themedHeader(themed) : tightHeader(tight[1]);
}

function parseThreadHeader(text) {
  let m = BRACKET_RE.exec(text);
  if (m) return { user: m[1], bracket: true };
  m = THEMED_RE.exec(text);
  if (m) return themedHeader(m);
  m = TIGHT_RE.exec(text);
  if (m) {
    // The "推" before the time is only dropped when there was no room for it.
    if (!m[3] && (m[4][0] !== '#' || m[2].length > 3)) return null;
    return tightHeader(m[1]);
  }
  return parseHeaderWithoutTime(text);
}

const isBlank = (text) => /^ *$/.test(text);

function isContinuation(text, header) {
  if (header.bracket) return text[0] === '│';
  const { prefix, indent } = header;
  if (prefix && (text.startsWith(prefix) || text.trimEnd() === prefix.trimEnd())) {
    return true;
  }
  // "→" takes two cells but is one character, hence indent - 1.
  if (prefix && text[0] === '→') {
    return isBlank(text.slice(1, indent - 1));
  }
  return !isBlank(text) && isBlank(text.slice(0, indent)) && text[indent] !== ' ';
}

const NOT_COMMENT = Object.freeze({ user: null, isHeader: false, state: null });

/**
 * Feed the next row of an article.
 * @param {object|null} state - `state` of the previous result, null at the start
 * @param {string} text
 * @returns {{ user: string|null, isHeader: boolean, state: object|null, blankBefore?: boolean }}
 *   `user` is the author of the comment this row belongs to, null if none.
 *   `blankBefore` tells that the previous blank row was part of the comment too.
 */
export function nextCommentRow(state, text) {
  if (!text) return NOT_COMMENT;
  const classic = CLASSIC_RE.exec(text);
  if (classic) return { user: classic[1], isHeader: true, state: null };

  const header = parseThreadHeader(text);
  if (header) {
    return { user: header.user, isHeader: true, state: { header, blank: false } };
  }
  if (!state) return NOT_COMMENT;

  if (isBlank(text) && !state.blank && !state.header.bracket) {
    // Either an empty line inside the comment or its end; the next row tells.
    return { user: null, isHeader: false, state: { ...state, blank: true } };
  }
  if (!isContinuation(text, state.header)) return NOT_COMMENT;
  return {
    user: state.header.user,
    isHeader: false,
    state: { ...state, blank: false },
    ...(state.blank ? { blankBefore: true } : {}),
  };
}
