// SPDX-License-Identifier: GPL-3.0-or-later
// Glint is a fork of Spotlight by itsnin (https://github.com/itsnin/spotlight).

import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {Launcher} from './lib/launcher.js';

export default class GlintExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._launcher = new Launcher(this._settings);

        // POPUP is the mode Glint itself runs in, so the shortcut also closes it.
        Main.wm.addKeybinding(
            'toggle-shortcut',
            this._settings,
            Meta.KeyBindingFlags.IGNORE_AUTOREPEAT,
            Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW | Shell.ActionMode.POPUP,
            () => this._launcher.toggle());

        this._a11ySettings = new Gio.Settings({
            schema_id: 'org.gnome.desktop.a11y.keyboard',
        });
        this._overviewHandlerId = 0;
        this._settings.connectObject('changed::use-super-key',
            () => this._updateSuperKey(), this);
        this._updateSuperKey();
    }

    disable() {
        Main.wm.removeKeybinding('toggle-shortcut');
        this._settings.disconnectObject(this);
        this._releaseSuperKey();
        this._a11ySettings = null;
        this._launcher.destroy();
        this._launcher = null;
        this._settings = null;
    }

    _updateSuperKey() {
        this._releaseSuperKey();
        if (!this._settings.get_boolean('use-super-key'))
            return;

        // GNOME Shell opens the overview from its own handler for this signal.
        this._overviewHandlerId = GObject.signal_handler_find(
            global.display, {signalId: 'overlay-key'});
        if (this._overviewHandlerId)
            GObject.signal_handler_block(global.display, this._overviewHandlerId);

        global.display.connectObject('overlay-key', () => {
            // With sticky keys, tapping Super starts a key combination.
            if (!this._a11ySettings.get_boolean('stickykeys-enable'))
                this._launcher.toggle();
        }, this);
        // Not allowed in POPUP mode by default, so Super could not close Glint.
        Main.wm.allowKeybinding('overlay-key',
            Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW | Shell.ActionMode.POPUP);
    }

    _releaseSuperKey() {
        global.display.disconnectObject(this);
        if (!this._overviewHandlerId)
            return;
        GObject.signal_handler_unblock(global.display, this._overviewHandlerId);
        this._overviewHandlerId = 0;
        Main.wm.allowKeybinding('overlay-key',
            Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW);
    }
}
