// SPDX-License-Identifier: GPL-3.0-or-later

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {ResultList} from './resultList.js';
import {Sources} from './sources.js';

const OPEN_TIME = 180;
const CLOSE_TIME = 110;
const PROVIDER_DELAY = 120;
const DEFAULT_ACCENT = '#7c5cff';

export class Launcher {
    constructor(settings) {
        this._settings = settings;
        this._interfaceSettings = new Gio.Settings({
            schema_id: 'org.gnome.desktop.interface',
        });
        this._sources = new Sources();
        this._grab = null;
        this._cancellable = null;
        this._searchTimeoutId = 0;

        this._buildActors();
    }

    _buildActors() {
        // Covers the whole screen so that a click anywhere outside closes Glint.
        this._overlay = new St.Widget({
            reactive: true,
            visible: false,
            layout_manager: new Clutter.FixedLayout(),
        });
        this._overlay.add_constraint(new Clutter.BindConstraint({
            source: Main.uiGroup,
            coordinate: Clutter.BindCoordinate.ALL,
        }));
        this._overlay.connect('button-press-event', () => {
            this.close();
            return Clutter.EVENT_STOP;
        });

        this._window = new St.BoxLayout({
            style_class: 'glint-window',
            vertical: true,
            reactive: true,
        });
        this._window.connect('button-press-event', () => Clutter.EVENT_STOP);
        this._overlay.add_child(this._window);

        this._searchIcon = new St.Icon({
            icon_name: 'edit-find-symbolic',
            style_class: 'glint-search-icon',
        });
        this._entry = new St.Entry({
            style_class: 'glint-entry',
            hint_text: 'Search apps, files, settings or the web',
            accessible_name: 'Search',
            primary_icon: this._searchIcon,
            can_focus: true,
            x_expand: true,
        });
        this._entry.clutter_text.connect('text-changed', () => this._onTextChanged());
        this._entry.clutter_text.connect('key-press-event',
            (_actor, event) => this._onKeyPress(event));
        this._window.add_child(this._entry);

        this._list = new ResultList();
        this._list.connect('activated', (_list, item) => this._activate(item));
        this._window.add_child(this._list);

        this._footer = new St.BoxLayout({style_class: 'glint-footer'});
        for (const [key, action] of [
            ['↑ ↓', 'Move'],
            ['Enter', 'Open'],
            ['Ctrl Enter', 'New window'],
            ['Esc', 'Close'],
        ]) {
            this._footer.add_child(new St.Label({text: key, style_class: 'glint-key'}));
            this._footer.add_child(new St.Label({text: action, style_class: 'glint-key-action'}));
        }
        this._window.add_child(this._footer);

        Main.layoutManager.modalDialogGroup.add_child(this._overlay);
    }

    destroy() {
        this._endSearch();
        this._releaseGrab();
        this._sources.destroy();
        this._overlay.destroy();
        this._overlay = null;
        this._settings = null;
        this._interfaceSettings = null;
    }

    toggle() {
        if (this._grab)
            this.close();
        else
            this._open();
    }

    _open() {
        this._overlay.remove_all_transitions();
        this._window.remove_all_transitions();
        this._applyLook();
        this._overlay.opacity = 0;
        this._overlay.show();

        const grab = Main.pushModal(this._overlay, {actionMode: Shell.ActionMode.POPUP});
        // Another client, such as an open menu on X11, may hold the keyboard.
        if ((grab.get_seat_state() & Clutter.GrabState.KEYBOARD) === 0) {
            Main.popModal(grab);
            this._overlay.hide();
            return;
        }
        this._grab = grab;
        Main.layoutManager.connectObject('monitors-changed', () => this.close(), this);

        this._entry.clutter_text.grab_key_focus();
        this._entry.set_text('');
        this._onTextChanged();

        this._window.translation_y = -12;
        this._window.ease({
            translation_y: 0,
            duration: OPEN_TIME,
            mode: Clutter.AnimationMode.EASE_OUT_CUBIC,
        });
        this._overlay.ease({
            opacity: 255,
            duration: OPEN_TIME,
            mode: Clutter.AnimationMode.EASE_OUT_CUBIC,
        });
    }

    close() {
        if (!this._grab)
            return;
        this._endSearch();
        this._releaseGrab();
        this._overlay.ease({
            opacity: 0,
            duration: CLOSE_TIME,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            onComplete: () => this._overlay.hide(),
        });
    }

    _releaseGrab() {
        if (!this._grab)
            return;
        Main.layoutManager.disconnectObject(this);
        Main.popModal(this._grab);
        this._grab = null;
    }

    _applyLook() {
        const theme = this._settings.get_string('theme');
        const light = theme === 'light' || (theme === 'system' &&
            this._interfaceSettings.get_string('color-scheme') === 'prefer-light');
        if (light)
            this._window.add_style_class_name('glint-light');
        else
            this._window.remove_style_class_name('glint-light');

        const color = this._settings.get_string('accent-color');
        const hex = /^#[0-9a-f]{6}$/i.test(color) ? color : DEFAULT_ACCENT;
        const [red, green, blue] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
        this._list.setAccent(red, green, blue);
        this._searchIcon.set_style(`color: ${hex};`);
        this._entry.set_style(`caret-color: ${hex}; selection-background-color: ${hex};`);

        // Sizes set from code are not scaled by St, unlike the ones in CSS.
        const {scaleFactor} = St.ThemeContext.get_for_stage(global.stage);
        const monitor = Main.layoutManager.currentMonitor;
        const width = Math.min(
            this._settings.get_int('width') * scaleFactor, Math.floor(monitor.width * 0.9));
        const top = Math.floor(monitor.height * this._settings.get_int('position') / 100);
        this._window.set_position(monitor.x + Math.floor((monitor.width - width) / 2), monitor.y + top);
        this._window.set_width(width);

        // Leave room for the entry and footer below the chosen top edge.
        const listHeight = Math.floor((monitor.height - top) / scaleFactor) - 170;
        this._list.set_style(`max-height: ${Math.max(120, Math.min(460, listHeight))}px;`);
        this._window.set_style(
            `box-shadow: 0 18px 60px 0 rgba(0, 0, 0, 0.45); border-color: rgba(${red}, ${green}, ${blue}, 0.45);`);
    }

    _onTextChanged() {
        if (!this._grab)
            return;
        this._endSearch();
        this._list.resetSelection();

        const text = this._entry.get_text().trim();
        if (text === '') {
            this._showSections(this._sources.frequentApps());
            return;
        }

        const local = this._sources.searchLocal(text);
        this._showSections([...local.first, ...local.last]);

        // Other processes are only asked once typing pauses.
        this._searchTimeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, PROVIDER_DELAY, () => {
            this._searchTimeoutId = 0;
            this._searchProviders(text, local);
            return GLib.SOURCE_REMOVE;
        });
    }

    _searchProviders(text, local) {
        const cancellable = new Gio.Cancellable();
        this._cancellable = cancellable;
        // GNOME Calculator would only repeat an answer that is already shown.
        const hasAnswer = local.first.some(s => s.id === 'calculator' && s.items.length > 0);
        const providers = this._sources.providers.filter(
            provider => !hasAnswer || provider.id !== 'org.gnome.Calculator.desktop');
        // Filled in provider order, whichever answers first.
        const remote = providers.map(() => null);

        providers.forEach((provider, index) => {
            this._sources.searchProvider(provider, text, cancellable).then(section => {
                if (!section || cancellable.is_cancelled())
                    return;
                remote[index] = section;
                this._showSections([
                    ...local.first, ...remote.filter(s => s !== null), ...local.last,
                ]);
            }).catch(logError);
        });
    }

    _endSearch() {
        if (this._searchTimeoutId)
            GLib.source_remove(this._searchTimeoutId);
        this._searchTimeoutId = 0;
        this._cancellable?.cancel();
        this._cancellable = null;
    }

    _showSections(sections) {
        this._list.setSections(sections);
        this._list.visible = !this._list.isEmpty;
    }

    _onKeyPress(event) {
        const control = (event.get_state() & Clutter.ModifierType.CONTROL_MASK) !== 0;
        switch (event.get_key_symbol()) {
        case Clutter.KEY_Escape:
            this.close();
            return Clutter.EVENT_STOP;
        case Clutter.KEY_Down:
        case Clutter.KEY_Tab:
            this._list.moveSelection(1);
            return Clutter.EVENT_STOP;
        case Clutter.KEY_Up:
        case Clutter.KEY_ISO_Left_Tab:
            this._list.moveSelection(-1);
            return Clutter.EVENT_STOP;
        case Clutter.KEY_Return:
        case Clutter.KEY_KP_Enter:
        case Clutter.KEY_ISO_Enter:
            if (this._list.selectedItem)
                this._activate(this._list.selectedItem, control);
            return Clutter.EVENT_STOP;
        default:
            return Clutter.EVENT_PROPAGATE;
        }
    }

    _activate(item, alternate = false) {
        // Close first: the launched window cannot take focus while we hold the grab.
        this.close();
        Main.overview.hide();
        if (alternate && item.activateAlternate)
            item.activateAlternate();
        else
            item.activate();
    }
}
