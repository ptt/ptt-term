import { PttSite } from './ptt.js';

/**
 * PTT2 Site Profile.
 *
 * Page state detection (footer captions) is shared with PttSite.
 */
export class Ptt2Site extends PttSite {
  constructor() {
    super();
    this.name = 'ptt2';
    this.hasWeb = false;
    this.min_cols = 20;
  }

  get hasWeb() {
    return this._hasWeb !== undefined ? this._hasWeb : false;
  }

  set hasWeb(val) {
    this._hasWeb = Boolean(val);
  }
}
