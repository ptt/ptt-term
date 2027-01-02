import React from "react";
import cx from "classnames";
import { _, getActiveLocale } from "../../js/i18n";
import {
  DEFAULT_PREFS,
  FONT_WEIGHT_OPTIONS,
  getActiveFontWeight,
  normalizeFontSymbol,
  normalizeFontWeight,
} from "../../js/pref";
import {
  PRESET_CJK_FONTS,
  PRESET_ASCII_FONTS,
  SYMBOL_FONT_OPTIONS,
  classifyLocalFonts,
  filterAvailableFonts,
  formatFontOptionLabels,
  getAsciiLetterSpacingEm,
  getAutoCjkFontName,
  getFontStyleSlots,
  getLocalizedFontName,
  hasCjkGlyphs,
  isFontAvailable,
  resolveFontStacks,
} from "../../js/font_util";
import "./FontManager.css";

export class FontManager extends React.Component {
  customInputRef = React.createRef();

  state = {
    customTarget: null, // "fontCjk" | "fontAscii" | null
    customFontName: "",
    deviceCjkFonts: [],
    deviceAsciiFonts: [],
    deviceLocalizedNames: {},
    deviceTotalCount: 0,
    isQuerying: false,
    hasQueried: false,
    queryError: null,
  };

  getSlotValues() {
    return {
      fontCjk:
        typeof this.props.fontCjk === "string"
          ? this.props.fontCjk.trim()
          : DEFAULT_PREFS.fontCjk,
      fontAscii:
        typeof this.props.fontAscii === "string"
          ? this.props.fontAscii.trim()
          : DEFAULT_PREFS.fontAscii,
      fontSymbol: normalizeFontSymbol(this.props.fontSymbol),
      fontWeight: normalizeFontWeight(this.props.fontWeight),
    };
  }

  emitSlotsChange(patch) {
    const current = this.getSlotValues();
    const next = {
      fontCjk:
        patch.fontCjk !== undefined ? patch.fontCjk.trim() : current.fontCjk,
      fontAscii:
        patch.fontAscii !== undefined
          ? patch.fontAscii.trim()
          : current.fontAscii,
      fontSymbol:
        patch.fontSymbol !== undefined
          ? normalizeFontSymbol(patch.fontSymbol)
          : current.fontSymbol,
    };
    const stacks = resolveFontStacks(next);
    if (this.props.onSlotsChange) {
      this.props.onSlotsChange({ ...next, fontFace: stacks.fontFace });
    } else if (this.props.onChange) {
      this.props.onChange(stacks.fontFace);
    }
  }

  handleSlotSelectChange = (slotKey) => (e) => {
    const val = e.target.value;
    if (val === "__custom__") {
      this.setState(
        {
          customTarget: slotKey,
          customFontName: "",
          queryError: null,
        },
        () => {
          if (this.customInputRef.current) {
            this.customInputRef.current.focus();
          }
        }
      );
      return;
    }
    this.setState({ queryError: null });
    this.emitSlotsChange({ [slotKey]: val });
  };

  handleApplyCustom = () => {
    const { customTarget, customFontName } = this.state;
    const target = (customFontName || "").trim().replace(/^['"]|['"]$/g, "");
    if (!customTarget || !target) return;
    if (!isFontAvailable(target)) {
      this.setState({
        queryError: _("options_fontList_notFound", [target]),
      });
      return;
    }
    if (customTarget === "fontCjk" && !hasCjkGlyphs(target)) {
      this.setState({
        queryError: _("options_fontCjk_noCjkGlyphs", [target]),
      });
      return;
    }
    this.emitSlotsChange({ [customTarget]: target });
    this.setState({
      customTarget: null,
      customFontName: "",
      queryError: null,
    });
  };

  handleCancelCustom = () => {
    this.setState({
      customTarget: null,
      customFontName: "",
      queryError: null,
    });
  };

  handleCustomKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      this.handleApplyCustom();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      this.handleCancelCustom();
    }
  };

  handleQueryLocalFonts = async () => {
    if (typeof window === "undefined" || !("queryLocalFonts" in window)) {
      return;
    }
    this.setState({ isQuerying: true, queryError: null });
    try {
      const fonts = await window.queryLocalFonts();
      const { cjkFonts, asciiFonts, localizedNames, totalCount } =
        await classifyLocalFonts(fonts);
      this.setState({
        deviceCjkFonts: cjkFonts,
        deviceAsciiFonts: asciiFonts,
        deviceLocalizedNames: localizedNames || {},
        deviceTotalCount: totalCount,
        hasQueried: true,
        isQuerying: false,
      });
    } catch (err) {
      console.warn("queryLocalFonts error:", err);
      this.setState({
        isQuerying: false,
        queryError: err.name === "AbortError" ? null : err.message || "Failed",
      });
    }
  };

  handleStyleSelect = (slots) => {
    this.handleCancelCustom();
    this.emitSlotsChange(slots);
  };

  handleRestoreDefault = () => {
    this.setState({
      customTarget: null,
      customFontName: "",
      queryError: null,
    });
    this.emitSlotsChange({
      fontCjk: DEFAULT_PREFS.fontCjk,
      fontAscii: DEFAULT_PREFS.fontAscii,
      fontSymbol: DEFAULT_PREFS.fontSymbol,
    });
    if (this.props.onWeightChange) {
      this.props.onWeightChange(getActiveFontWeight(DEFAULT_PREFS));
    }
  };

  renderFontSelect({
    slotKey,
    id,
    label,
    value,
    defaultOptionLabel,
    extraTopOptions = [],
    presetFonts,
    deviceFonts = [],
    canQueryLocalFonts,
  }) {
    const { customTarget, customFontName, deviceLocalizedNames } = this.state;
    const isCustom = customTarget === slotKey;
    const locale = getActiveLocale();
    const labelOpts = { locale, localFontNames: deviceLocalizedNames };
    const availPresets = filterAvailableFonts(presetFonts).filter(
      (f) => !extraTopOptions.some((o) => o.value === f)
    );
    const presetSet = new Set(availPresets.map((f) => f.toLowerCase()));
    const extraDeviceFonts = deviceFonts.filter(
      (f) =>
        !presetSet.has(f.toLowerCase()) &&
        !extraTopOptions.some((o) => o.value.toLowerCase() === f.toLowerCase())
    );
    const knownValues = new Set([
      "",
      ...extraTopOptions.map((o) => o.value),
      ...availPresets,
      ...extraDeviceFonts,
    ]);
    const hasCustomSavedValue = Boolean(value) && !knownValues.has(value);
    const optionLabels = formatFontOptionLabels(
      [
        ...(hasCustomSavedValue ? [value] : []),
        ...availPresets,
        ...extraDeviceFonts,
      ],
      labelOpts
    );
    const sortLocale = locale.startsWith("zh") ? "zh-TW" : undefined;
    const sortedExtraDeviceFonts = [...extraDeviceFonts].sort((a, b) =>
      (optionLabels.get(a) || a).localeCompare(
        optionLabels.get(b) || b,
        sortLocale,
        { sensitivity: "base" }
      )
    );

    return (
      <div className="FontManager__Field">
        <label className="control-label FontManager__Label" htmlFor={id}>
          {label}
        </label>
        {isCustom ? (
          <div className="FontManager__AddBox">
            <input
              id={id}
              ref={this.customInputRef}
              type="text"
              aria-label={_("options_fontList_customPlaceholder")}
              className="form-control FontManager__AddBox__Input"
              value={customFontName}
              onChange={(e) =>
                this.setState({
                  customFontName: e.target.value,
                  queryError: null,
                })
              }
              onKeyDown={this.handleCustomKeyDown}
              placeholder={_("options_fontList_customPlaceholder")}
            />
            <button
              type="button"
              className="btn btn-primary btn-sm FontManager__AddBox__Button"
              disabled={!customFontName.trim()}
              onClick={this.handleApplyCustom}
            >
              {_("options_fontList_add")}
            </button>
            <button
              type="button"
              className="btn btn-default btn-sm FontManager__AddBox__Button"
              onClick={this.handleCancelCustom}
            >
              {_("options_fontList_backToSelect")}
            </button>
          </div>
        ) : (
          <select
            id={id}
            aria-label={label}
            className="form-control FontManager__Select"
            value={value}
            onChange={this.handleSlotSelectChange(slotKey)}
          >
            {extraTopOptions.map((opt) => (
              <option key={`top-${opt.value}`} value={opt.value}>
                {opt.label}
              </option>
            ))}
            <option value="">{defaultOptionLabel}</option>
            {hasCustomSavedValue && (
              <option value={value}>{optionLabels.get(value) || value}</option>
            )}
            {!canQueryLocalFonts && (
              <option value="__custom__">
                {_("options_fontList_customOption")}
              </option>
            )}
            <optgroup label={_("options_fontList_presetGroup")}>
              {availPresets.map((f) => (
                <option key={`preset-${f}`} value={f}>
                  {optionLabels.get(f) || f}
                </option>
              ))}
            </optgroup>
            {sortedExtraDeviceFonts.length > 0 && (
              <optgroup
                label={`${_("options_fontList_deviceGroup")} (${sortedExtraDeviceFonts.length})`}
              >
                {sortedExtraDeviceFonts.map((f) => (
                  <option key={`device-${f}`} value={f}>
                    {optionLabels.get(f) || f}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        )}
      </div>
    );
  }

  render() {
    const {
      deviceCjkFonts,
      deviceAsciiFonts,
      deviceLocalizedNames,
      deviceTotalCount,
      isQuerying,
      hasQueried,
      queryError,
    } = this.state;
    const { fontCjk, fontAscii, fontSymbol, fontWeight } = this.getSlotValues();
    const canQueryLocalFonts =
      typeof window !== "undefined" && "queryLocalFonts" in window;
    const locale = getActiveLocale();

    const stacks = resolveFontStacks({ fontCjk, fontAscii, fontSymbol });
    const asciiLsEm = getAsciiLetterSpacingEm(stacks.asciiFont);
    const asciiLs = asciiLsEm ? `${asciiLsEm}em` : "0px";

    const cjkStyle = { fontFamily: stacks.cjkFont };
    const asciiStyle = {
      fontFamily: stacks.asciiFont,
      letterSpacing: asciiLs,
    };
    const symStyle = { fontFamily: stacks.symbolFont };

    const styleSlots = getFontStyleSlots();
    const autoCjkName = getAutoCjkFontName();
    const autoCjkDisplay = autoCjkName
      ? getLocalizedFontName(autoCjkName, {
          locale,
          localFontNames: deviceLocalizedNames,
        })
      : "";
    const autoCjkLabel = autoCjkDisplay
      ? _("options_fontCjk_autoNamed", [autoCjkDisplay])
      : _("options_fontCjk_auto");

    return (
      <div className="FontManager">
        <div
          className="FontManager__PreviewBox"
          style={{ fontWeight }}
          aria-label={_("options_fontPreview")}
        >
          <div className="FontManager__PreviewRow">
            <span style={symStyle}>★</span>
            <span style={asciiStyle}>[</span>
            <span style={cjkStyle}>討論</span>
            <span style={asciiStyle}>] </span>
            <span style={cjkStyle}>字型預覽</span>
            <span style={asciiStyle}> Agjpqy 0123</span>
          </div>
          <div className="FontManager__PreviewRow FontManager__PreviewRow--highlight">
            <span style={symStyle}>┌─</span>
            <span style={cjkStyle}>中英混排</span>
            <span style={asciiStyle}> (g/y/[]) </span>
            <span style={symStyle}>★─┐</span>
          </div>
        </div>

        {styleSlots && (
          <div className="FontManager__Field">
            <label
              className="control-label FontManager__Label"
              id="fontStyleLabel"
            >
              {_("options_fontStyle")}
            </label>
            <div
              className="PrefModal__Segmented"
              role="radiogroup"
              aria-labelledby="fontStyleLabel"
            >
              {["sans", "serif"].map((style) => {
                const slots = styleSlots[style];
                const isActive =
                  fontCjk === slots.fontCjk &&
                  fontAscii === slots.fontAscii &&
                  fontSymbol === slots.fontSymbol;
                return (
                  <button
                    key={style}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    className={cx("PrefModal__SegmentedBtn", {
                      "PrefModal__SegmentedBtn--active": isActive,
                    })}
                    onClick={() => this.handleStyleSelect(slots)}
                  >
                    {_(`options_fontStyle_${style}`)}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {this.renderFontSelect({
          slotKey: "fontCjk",
          id: "fontCjkInput",
          label: _("options_fontCjk"),
          value: fontCjk,
          defaultOptionLabel: autoCjkLabel,
          presetFonts: PRESET_CJK_FONTS,
          deviceFonts: deviceCjkFonts,
          canQueryLocalFonts,
        })}

        {this.renderFontSelect({
          slotKey: "fontAscii",
          id: "fontAsciiInput",
          label: _("options_fontAscii"),
          value: fontAscii,
          defaultOptionLabel: _("options_fontAscii_followCjk"),
          extraTopOptions: [
            {
              value: "PieTTY BBS Mono",
              label: _("options_fontAscii_piettyBbsMono"),
            },
            {
              value: "Sarasa TWBBS",
              label: _("options_fontAscii_sarasaTwbbs"),
            },
          ],
          presetFonts: PRESET_ASCII_FONTS,
          deviceFonts: deviceAsciiFonts,
          canQueryLocalFonts,
        })}

        <div className="FontManager__Field">
          <label
            className="control-label FontManager__Label"
            id="fontSymbolLabel"
          >
            {_("options_fontSymbol")}
          </label>
          <div
            className="PrefModal__Segmented"
            role="radiogroup"
            aria-labelledby="fontSymbolLabel"
          >
            {SYMBOL_FONT_OPTIONS.map((opt) => {
              const isActive = fontSymbol === opt;
              const optLabel =
                opt === "none"
                  ? _("options_fontSymbol_none")
                  : getLocalizedFontName(opt, { locale });
              return (
                <button
                  key={opt}
                  type="button"
                  role="radio"
                  aria-checked={isActive}
                  className={cx("PrefModal__SegmentedBtn", {
                    "PrefModal__SegmentedBtn--active": isActive,
                  })}
                  onClick={() => this.emitSlotsChange({ fontSymbol: opt })}
                >
                  {optLabel}
                </button>
              );
            })}
          </div>
        </div>

        {this.props.onWeightChange && (
          <div className="FontManager__Field" id="fontWeight">
            <label
              className="control-label FontManager__Label"
              id="fontWeightLabel"
            >
              {_("options_fontWeight")}
            </label>
            <div
              className="PrefModal__Segmented"
              role="radiogroup"
              aria-labelledby="fontWeightLabel"
            >
              {FONT_WEIGHT_OPTIONS.map((w) => {
                const isActive = fontWeight === w;
                return (
                  <button
                    key={w}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    className={cx("PrefModal__SegmentedBtn", {
                      "PrefModal__SegmentedBtn--active": isActive,
                    })}
                    onClick={() => this.props.onWeightChange(w)}
                  >
                    {_(`options_fontWeight_${w}`)}
                  </button>
                );
              })}
            </div>
            <span
              className="help-block"
              style={{
                fontSize: "12px",
                opacity: 0.7,
                marginTop: "4px",
                display: "block",
              }}
            >
              {_("options_fontWeight_desc")}
            </span>
          </div>
        )}

        <div className="FontManager__Actions">
          {canQueryLocalFonts && (
            <button
              type="button"
              className="btn btn-default btn-xs"
              onClick={this.handleQueryLocalFonts}
              disabled={isQuerying}
              title={
                hasQueried
                  ? `${_("options_fontList_queried")} (${deviceTotalCount})`
                  : _("options_fontList_queryDevice")
              }
            >
              {isQuerying
                ? _("options_fontList_querying")
                : hasQueried
                  ? `✓ ${_("options_fontList_queried")} (${deviceTotalCount})`
                  : _("options_fontList_queryDevice")}
            </button>
          )}
          <button
            type="button"
            className="btn btn-default btn-xs"
            onClick={this.handleRestoreDefault}
            title={_("options_fontList_restoreDefault")}
          >
            {_("options_fontList_restoreDefault")}
          </button>
        </div>

        {queryError && (
          <div className="FontManager__Status FontManager__Status--error">
            {queryError}
          </div>
        )}
      </div>
    );
  }
}

export default FontManager;
