import React from 'preact/compat';
import { _ } from '../../js/i18n.js';

const h = React.createElement;

/** Editable list of strings, styled like the other lists in the settings. */
export class EntryListManager extends React.Component {
  state = { input: '' };

  handleAdd = () => {
    const { entries, parse, onChange } = this.props;
    const next = parse([...entries, this.state.input]);
    if (next.length !== entries.length) onChange?.(next);
    this.setState({ input: '' });
  };

  handleRemove = (index) => {
    this.props.onChange?.(this.props.entries.filter((entry, i) => i !== index));
  };

  handleInputChange = (e) => {
    this.setState({ input: e.target.value });
  };

  handleKeyDown = (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    if (this.canAdd()) this.handleAdd();
  };

  canAdd() {
    return this.props.parse([this.state.input]).length > 0;
  }

  renderEntry(entry, index) {
    return h(
      'div',
      { key: entry, className: 'FontManager__Item' },
      h(
        'div',
        { className: 'FontManager__Item__Info' },
        h('span', { className: 'FontManager__Item__Name' }, entry)
      ),
      h(
        'div',
        { className: 'FontManager__Item__Controls' },
        h(
          'button',
          {
            type: 'button',
            className: 'btn btn-danger btn-xs',
            title: _('options_fontList_remove'),
            'aria-label': `${_('options_fontList_remove')} ${entry}`,
            onClick: () => this.handleRemove(index),
          },
          '✕'
        )
      )
    );
  }

  render() {
    const { entries, title, placeholder, emptyText } = this.props;
    return h(
      'div',
      { className: 'FontManager FontManager--compact' },
      h(
        'div',
        { className: 'FontManager__Toolbar' },
        h('span', { className: 'FontManager__Toolbar__Title' }, title)
      ),
      h(
        'div',
        { className: 'FontManager__List' },
        entries.length === 0
          ? h('div', { className: 'FontManager__Empty' }, emptyText)
          : entries.map((entry, index) => this.renderEntry(entry, index))
      ),
      h(
        'div',
        { className: 'FontManager__AddBox' },
        h('input', {
          type: 'text',
          className: 'form-control FontManager__AddBox__Input',
          value: this.state.input,
          placeholder,
          'aria-label': placeholder,
          onInput: this.handleInputChange,
          onKeyDown: this.handleKeyDown,
        }),
        h(
          'button',
          {
            type: 'button',
            className: 'btn btn-primary btn-sm FontManager__AddBox__Button',
            disabled: !this.canAdd(),
            onClick: this.handleAdd,
          },
          _('options_fontList_add')
        )
      )
    );
  }
}

export default EntryListManager;
