// SPDX-License-Identifier: GPL-3.0-or-later

import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

const THEMES = [['system', 'Follow system'], ['dark', 'Dark'], ['light', 'Light']];

export default class GlintPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const page = new Adw.PreferencesPage();
        page.add(this._shortcutGroup(settings));
        page.add(this._lookGroup(settings));
        page.add(this._webGroup());
        window.add(page);
    }

    _shortcutGroup(settings) {
        const group = new Adw.PreferencesGroup({title: 'Shortcut'});
        const row = new Adw.ActionRow({
            title: 'Open Glint',
            subtitle: 'Click, then press the new shortcut. Esc cancels.',
            activatable: true,
        });
        const label = new Gtk.ShortcutLabel({valign: Gtk.Align.CENTER});
        const reset = new Gtk.Button({
            icon_name: 'edit-undo-symbolic',
            tooltip_text: 'Reset to default',
            valign: Gtk.Align.CENTER,
            css_classes: ['flat'],
        });
        row.add_suffix(label);
        row.add_suffix(reset);
        group.add(row);

        const superKey = new Adw.SwitchRow({
            title: 'Open with the Super key',
            subtitle: 'Replaces opening the overview',
        });
        settings.bind('use-super-key', superKey, 'active', Gio.SettingsBindFlags.DEFAULT);
        group.add(superKey);

        const update = () => {
            label.accelerator = settings.get_strv('toggle-shortcut')[0] ?? '';
        };
        settings.connect('changed::toggle-shortcut', update);
        update();
        reset.connect('clicked', () => settings.reset('toggle-shortcut'));
        row.connect('activated', () => this._captureShortcut(row, settings));
        return group;
    }

    _captureShortcut(row, settings) {
        const dialog = new Adw.Window({
            transient_for: row.get_root(),
            modal: true,
            resizable: false,
            default_width: 360,
            default_height: 200,
            content: new Adw.StatusPage({
                title: 'Press a shortcut',
                description: 'Include Ctrl, Alt or Super, or use a function key.',
            }),
        });
        const keys = new Gtk.EventControllerKey({
            propagation_phase: Gtk.PropagationPhase.CAPTURE,
        });
        keys.connect('key-pressed', (_controller, keyval, _keycode, state) => {
            const mask = state & Gtk.accelerator_get_default_mod_mask();
            if (keyval === Gdk.KEY_Escape && mask === 0) {
                dialog.close();
                return Gdk.EVENT_STOP;
            }
            // The shortcut works everywhere, so a plain letter would stop that
            // letter from being typed in any app.
            const isFunctionKey = keyval >= Gdk.KEY_F1 && keyval <= Gdk.KEY_F35;
            const hasModifier = (mask & ~Gdk.ModifierType.SHIFT_MASK) !== 0;
            if (!Gtk.accelerator_valid(keyval, mask) || !(isFunctionKey || hasModifier))
                return Gdk.EVENT_STOP;
            settings.set_strv('toggle-shortcut', [Gtk.accelerator_name(keyval, mask)]);
            dialog.close();
            return Gdk.EVENT_STOP;
        });
        dialog.add_controller(keys);
        dialog.present();
    }

    _lookGroup(settings) {
        const group = new Adw.PreferencesGroup({title: 'Look'});

        const theme = new Adw.ComboRow({
            title: 'Theme',
            model: Gtk.StringList.new(THEMES.map(([, label]) => label)),
            selected: THEMES.findIndex(([value]) => value === settings.get_string('theme')),
        });
        theme.connect('notify::selected', () =>
            settings.set_string('theme', THEMES[theme.selected][0]));
        group.add(theme);

        const color = new Gdk.RGBA();
        color.parse(settings.get_string('accent-color'));
        const button = new Gtk.ColorDialogButton({
            dialog: new Gtk.ColorDialog({with_alpha: false}),
            rgba: color,
            valign: Gtk.Align.CENTER,
        });
        button.connect('notify::rgba', () => {
            const {red, green, blue} = button.rgba;
            const hex = [red, green, blue]
                .map(c => Math.round(c * 255).toString(16).padStart(2, '0')).join('');
            settings.set_string('accent-color', `#${hex}`);
        });
        const accent = new Adw.ActionRow({
            title: 'Accent color',
            subtitle: 'Text cursor and selected text',
            activatable_widget: button,
        });
        accent.add_suffix(button);
        group.add(accent);

        const width = Adw.SpinRow.new_with_range(480, 960, 20);
        width.title = 'Width';
        width.subtitle = 'Pixels';
        settings.bind('width', width, 'value', Gio.SettingsBindFlags.DEFAULT);
        group.add(width);

        const position = Adw.SpinRow.new_with_range(5, 40, 1);
        position.title = 'Distance from the top';
        position.subtitle = 'Percent of the screen height';
        settings.bind('position', position, 'value', Gio.SettingsBindFlags.DEFAULT);
        group.add(position);
        return group;
    }

    _webGroup() {
        const group = new Adw.PreferencesGroup({
            title: 'Web shortcuts',
            description: 'Start your search with one of these, for example “w penguins”.',
        });
        for (const [prefix, name] of [
            ['d', 'DuckDuckGo'], ['g', 'Google'], ['yt', 'YouTube'],
            ['w', 'Wikipedia'], ['gh', 'GitHub'], ['m', 'OpenStreetMap'],
        ]) {
            const row = new Adw.ActionRow({title: name});
            row.add_suffix(new Gtk.Label({label: prefix, css_classes: ['monospace', 'dim-label']}));
            group.add(row);
        }
        return group;
    }
}
