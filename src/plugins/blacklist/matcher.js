import { isValidUserId, parseArticleRow } from './list_row.js';

/** Accepts an array, or text separated by newlines. Drops blanks and duplicates. */
export function parseEntries(value) {
  const raw = Array.isArray(value) ? value : String(value ?? '').split(/\r?\n/);
  const seen = new Set();
  const entries = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const entry = item.trim();
    const key = entry.toLowerCase();
    if (!entry || seen.has(key)) continue;
    seen.add(key);
    entries.push(entry);
  }
  return entries;
}

export function parseUserEntries(value) {
  return parseEntries(value).filter(isValidUserId);
}

export function addEntry(entries, entry) {
  return parseEntries([...entries, entry]);
}

export function removeEntry(entries, entry) {
  const key = entry.trim().toLowerCase();
  return entries.filter((item) => item.toLowerCase() !== key);
}

/** User ids match exactly, title keywords match anywhere. Both ignore case. */
export class BlacklistMatcher {
  constructor(users, titles) {
    this.users = parseUserEntries(users);
    this.titles = parseEntries(titles);
    this._userKeys = new Set(this.users.map((user) => user.toLowerCase()));
    this._titleKeys = this.titles.map((title) => title.toLowerCase());
  }

  get isEmpty() {
    return this.users.length === 0 && this.titles.length === 0;
  }

  hasUser(user) {
    return Boolean(user) && this._userKeys.has(user.toLowerCase());
  }

  /** @returns {string|null} what made the article match: its author or a keyword */
  matchArticleRow(line) {
    const article = parseArticleRow(line);
    if (!article) return null;
    if (this.hasUser(article.author)) return article.author;
    const title = article.title.toLowerCase();
    const index = this._titleKeys.findIndex((key) => title.includes(key));
    return index === -1 ? null : this.titles[index];
  }
}
