import St from 'gi://St';
import Clutter from 'gi://Clutter';
import Pango from 'gi://Pango';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {languageFlag, matchesLanguage} from './language-data.js';

// Owns its popup, search state and signals; selection always returns the schema index.
export class LanguagePicker {
    constructor(manager, _, localizeName, onSelect, orderOptions = options => ({frequent: [], all: options}), onRemove = () => {}) {
        this._autoLabel = _('Auto (detect)');
        this._removeLabel = _('Remove from frequently used');
        this._localizeName = localizeName;
        this._onSelect = onSelect;
        this._onRemove = onRemove;
        this._orderOptions = orderOptions;
        this._options = [];
        this._signals = [];
        this._rowSignals = [];
        this.rows = [];
        this.button = new St.Button({style_class: 'translate-lang-label',
            reactive: true, can_focus: true, track_hover: true, x_expand: true});
        const content = new St.BoxLayout({style_class: 'translate-language-button-content', x_expand: true});
        this.flag = new St.Label({style_class: 'translate-language-flag', y_align: Clutter.ActorAlign.CENTER});
        this.name = new St.Label({x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        this.name.clutter_text.set_ellipsize(Pango.EllipsizeMode.END);
        content.add_child(this.flag);
        content.add_child(this.name);
        content.add_child(new St.Icon({icon_name: 'pan-down-symbolic', icon_size: 14}));
        this.button.set_child(content);
        this.menu = new PopupMenu.PopupMenu(this.button, 0.36, St.Side.TOP);
        this.menu.actor.add_style_class_name('translate-language-menu');
        Main.uiGroup.add_child(this.menu.actor);
        this.menu.actor.hide();
        manager.addMenu(this.menu);
        const item = new PopupMenu.PopupBaseMenuItem({reactive: false, can_focus: false});
        const body = new St.BoxLayout({vertical: true, x_expand: true, style_class: 'translate-language-body'});
        this.searchEntry = new St.Entry({hint_text: _('Search language…'),
            style_class: 'translate-language-search', can_focus: true, x_expand: true});
        this.searchEntry.set_primary_icon(new St.Icon({icon_name: 'edit-find-symbolic', icon_size: 16}));
        body.add_child(this.searchEntry);
        this.frequentGroup = new St.BoxLayout({vertical: true, style_class: 'translate-language-frequent', visible: false});
        this.frequentGroup.add_child(new St.Label({text: _('Frequently used'), style_class: 'translate-language-heading'}));
        this.frequentList = new St.BoxLayout({vertical: true, style_class: 'translate-language-rows'});
        this.frequentGroup.add_child(this.frequentList);
        this.frequentGroup.add_child(new St.Widget({style_class: 'translate-language-divider'}));
        body.add_child(this.frequentGroup);
        body.add_child(new St.Label({text: _('All languages'), style_class: 'translate-language-heading'}));
        this.scroll = new St.ScrollView({style_class: 'translate-language-list',
            hscrollbar_policy: St.PolicyType.NEVER, vscrollbar_policy: St.PolicyType.AUTOMATIC});
        this.list = new St.BoxLayout({vertical: true, x_expand: true, style_class: 'translate-language-rows'});
        this.scroll.add_child(this.list);
        body.add_child(this.scroll);
        this.empty = new St.Label({text: _('No languages found'),
            style_class: 'translate-language-empty', visible: false});
        body.add_child(this.empty);
        item.add_child(body);
        this.menu.addMenuItem(item);
        this._connect(this.button, 'clicked', () => this.menu.toggle());
        this._connect(this.searchEntry.clutter_text, 'text-changed', () => this._filter());
        this._connect(this.searchEntry.clutter_text, 'activate', () => {
            const row = this.rows.find(value => value.button.visible && (!value.frequent || this.frequentGroup.visible));
            if (row) this._select(row.option);
        });
        this._connect(this.menu.actor, 'key-press-event', (actor, event) => this._onKey(event));
        this._connect(this.menu, 'open-state-changed', (menu, open) => {
            if (open) {
                this.button.add_style_pseudo_class('active');
                this.searchEntry.set_text('');
                this.setOptions(this._options);
                this._filter();
                this.searchEntry.grab_key_focus();
            } else {
                this.button.remove_style_pseudo_class('active');
            }
        });
    }

    _connect(object, signal, callback) {
        this._signals.push([object, object.connect(signal, callback)]);
    }

    setOptions(options) {
        this._options = options;
        for (const [object, id] of this._rowSignals) object.disconnect(id);
        this._rowSignals = [];
        this.list.destroy_all_children();
        this.frequentList.destroy_all_children();
        this.rows = [];
        const groups = this._orderOptions(options);
        for (const {option, frequent} of [
            ...groups.frequent.map(option => ({option, frequent: true})),
            ...groups.all.map(option => ({option, frequent: false})),
        ]) {
            const button = new St.Button({style_class: 'translate-language-option',
                reactive: true, can_focus: true, track_hover: true, x_expand: true});
            const line = new St.BoxLayout({style_class: 'translate-language-option-content', x_expand: true});
            const auto = option.code === 'AUTO';
            const nativeName = auto ? this._autoLabel : option.native;
            const localized = auto ? this._autoLabel : this._localizeName(option.name);
            line.add_child(new St.Label({text: auto ? '✧' : languageFlag(option),
                style_class: 'translate-language-flag', y_align: Clutter.ActorAlign.CENTER}));
            const name = new St.Label({text: nativeName, y_align: Clutter.ActorAlign.CENTER});
            name.clutter_text.set_ellipsize(Pango.EllipsizeMode.END);
            line.add_child(name);
            const detail = new St.Label({text: !auto && localized !== nativeName ? `(${localized})` : '',
                style_class: 'translate-language-detail', x_expand: true, y_align: Clutter.ActorAlign.CENTER});
            detail.clutter_text.set_ellipsize(Pango.EllipsizeMode.END);
            line.add_child(detail);
            const check = new St.Icon({icon_name: 'object-select-symbolic', icon_size: 16,
                y_align: Clutter.ActorAlign.CENTER, opacity: 0});
            line.add_child(check);
            button.set_child(line);
            button.accessible_name = `${nativeName} ${localized}`;
            this._rowSignals.push([button, button.connect('clicked', () => this._select(option))]);
            let container = button;
            let removeButton = null;
            if (frequent) {
                // Sibling buttons prevent the cross from activating language selection.
                container = new St.BoxLayout({style_class: 'translate-language-frequent-row', x_expand: true});
                container.add_child(button);
                removeButton = new St.Button({style_class: 'translate-language-remove',
                    reactive: true, can_focus: true, track_hover: true, y_align: Clutter.ActorAlign.CENTER,
                    accessible_name: `${this._removeLabel}: ${nativeName}`,
                    child: new St.Icon({icon_name: 'window-close-symbolic', icon_size: 12})});
                this._rowSignals.push([removeButton, removeButton.connect('clicked', () => this._remove(option))]);
                container.add_child(removeButton);
            }
            (frequent ? this.frequentList : this.list).add_child(container);
            this.rows.push({option, button, container, removeButton, check, localized, frequent});
        }
        this.setSelected(this._selectedCode);
        this._filter();
    }

    setSelected(code) {
        this._selectedCode = code;
        const selected = this.rows.find(row => row.option.code === code);
        if (selected) {
            const auto = code === 'AUTO';
            this.flag.text = auto ? '✧' : languageFlag(selected.option);
            this.displayName = auto ? this._autoLabel : selected.option.native;
            this.name.text = this.displayName;
            this.button.accessible_name = this.displayName;
        }
        for (const row of this.rows) {
            const active = row.option.code === code;
            row.check.opacity = active ? 255 : 0;
            if (active) row.button.add_style_pseudo_class('checked');
            else row.button.remove_style_pseudo_class('checked');
        }
    }

    _filter() {
        const query = this.searchEntry.get_text();
        for (const row of this.rows) {
            row.button.visible = matchesLanguage(row.option, query, row.localized);
            row.container.visible = row.button.visible;
        }
        this.empty.visible = !this.rows.some(row => row.button.visible);
        this.frequentGroup.visible = this.rows.some(row => row.frequent && row.button.visible);
        this.scroll.set_style(this.frequentGroup.visible ? 'max-height: 180px;' : '');
    }

    _select(option) {
        this.menu.close();
        this._onSelect(option);
        if (!this._destroyed) this.button.grab_key_focus();
    }

    _remove(option) {
        const adjustment = this.scroll.vadjustment ?? this.scroll.vscroll?.adjustment;
        const position = adjustment?.value ?? 0;
        this._onRemove(option);
        this.setOptions(this._options);
        if (adjustment) adjustment.value = position;
        this.searchEntry.grab_key_focus();
    }

    _onKey(event) {
        const key = event.get_key_symbol();
        if (key === Clutter.KEY_Escape) {
            this.menu.close();
            this.button.grab_key_focus();
            return Clutter.EVENT_STOP;
        }
        if (key !== Clutter.KEY_Up && key !== Clutter.KEY_Down) return Clutter.EVENT_PROPAGATE;
        const visible = this.rows.filter(row => row.button.visible && (!row.frequent || this.frequentGroup.visible));
        if (!visible.length) return Clutter.EVENT_STOP;
        const focus = global.stage.get_key_focus();
        const index = visible.findIndex(row => row.button === focus || (focus && row.container.contains(focus)));
        const next = key === Clutter.KEY_Down ? Math.min(index + 1, visible.length - 1) : index - 1;
        if (next < 0) this.searchEntry.grab_key_focus();
        else {
            visible[next].button.grab_key_focus();
            const adjustment = this.scroll.vadjustment ?? this.scroll.vscroll?.adjustment;
            if (adjustment && !visible[next].frequent) {
                const box = visible[next].button.get_allocation_box();
                if (box.y1 < adjustment.value) adjustment.value = box.y1;
                else if (box.y2 > adjustment.value + adjustment.page_size)
                    adjustment.value = box.y2 - adjustment.page_size;
            }
        }
        return Clutter.EVENT_STOP;
    }

    destroy() {
        if (this._destroyed) return;
        this._destroyed = true;
        for (const [object, id] of this._signals) object.disconnect(id);
        for (const [object, id] of this._rowSignals) object.disconnect(id);
        this._signals = [];
        this._rowSignals = [];
        this.rows = [];
        this.menu.destroy();
    }
}
