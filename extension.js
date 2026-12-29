// SPDX-License-Identifier: GPL-3.0-or-later
// Glint is a fork of Spotlight by itsnin (https://github.com/itsnin/spotlight).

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
    }

    disable() {
        Main.wm.removeKeybinding('toggle-shortcut');
        this._launcher.destroy();
        this._launcher = null;
        this._settings = null;
    }
}
