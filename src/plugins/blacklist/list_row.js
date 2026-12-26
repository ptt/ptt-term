/**
 * Matching rules for rows of a PTT article list.
 *
 * The column layout and the "is this really an article row" guard are ported
 * from abccbaandy/PttChrome (GPL-2.0, src/js/comment_parse.js), reworked to
 * read terminal cells directly so that double-width characters (e.g. the old
 * cursor mark, or the star of pinned articles) never shift the columns.
 *
 * Row layout (pttbbs mbbsd/bbs.c readdoent), in cells:
 *   0-6 number or star, 8 type, 9-10 push count, 11-15 date, 17-28 author, 30- title
 */

export const DATE_COL = 11;
export const AUTHOR_COL = 17;
export const AUTHOR_COL_END = 29;

const USER_ID_RE = /^[A-Za-z][0-9A-Za-z]{1,11}$/;
const DATE_RE = /^[ \d]\d\/\d\d$/;
const TITLE_MARK_RE = /^(?:R:|[□轉鎖ˇ])\s*/;

export function isValidUserId(id) {
  return typeof id === 'string' && USER_ID_RE.test(id);
}

/** Text of cells [start, end). Trail cells of double-width characters are skipped. */
export function cellsToText(line, start = 0, end = line ? line.length : 0) {
  if (!line) return '';
  let text = '';
  for (let col = start; col < end && col < line.length; ++col) {
    const cell = line[col];
    if (!cell) {
      text += ' ';
    } else if (!cell.isDBCSTrail && cell.ch !== '') {
      text += cell.ch;
    }
  }
  return text;
}

/**
 * Parse one screen line as an article list row.
 *
 * Page state alone cannot be trusted here: other full screen pages opened from
 * a list may keep the LIST state, so every row must prove its shape by itself.
 * @returns {{ author: string, title: string } | null}
 */
export function parseArticleRow(line) {
  if (!line || line.length <= AUTHOR_COL_END) return null;
  if (!DATE_RE.test(cellsToText(line, DATE_COL, DATE_COL + 5))) return null;
  if (!/[\d★]/.test(cellsToText(line, 0, 7))) return null;
  // Deleted articles have "-" as author, system posts may have any string.
  const author = cellsToText(line, AUTHOR_COL, AUTHOR_COL_END).trim();
  if (!isValidUserId(author)) return null;
  const title = cellsToText(line, AUTHOR_COL_END).trim().replace(TITLE_MARK_RE, '');
  return { author, title };
}
