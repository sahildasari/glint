// SPDX-License-Identifier: GPL-3.0-or-later

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as ParentalControlsManager from 'resource:///org/gnome/shell/misc/parentalControlsManager.js';
import * as SystemActions from 'resource:///org/gnome/shell/misc/systemActions.js';
import * as RemoteSearch from 'resource:///org/gnome/shell/ui/remoteSearch.js';

import {calculate} from './calculator.js';
import {parseWebSearch} from './webSearch.js';

const MAX_APPS = 5;
const MAX_FREQUENT_APPS = 6;
const MAX_REMOTE_RESULTS = 3;

function copyText(text) {
    St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD, text);
}

function iconFactory(iconName) {
    return size => new St.Icon({icon_name: iconName, icon_size: size});
}

function firstLine(text) {
    return text?.split('\n')[0] ?? '';
}

function appItem(app) {
    return {
        title: app.get_name(),
        subtitle: firstLine(app.get_description()),
        hint: app.state === Shell.AppState.RUNNING ? 'Running' : '',
        createIcon: size => app.create_icon_texture(size),
        activate: () => app.activate(),
        activateAlternate: () => {
            if (app.can_open_new_window())
                app.open_new_window(-1);
            else
                app.activate();
        },
    };
}

// Every source returns sections of the form {id, title, items}. An item has
// title, subtitle, hint, createIcon(size) and activate().
export class Sources {
    constructor() {
        this._parentalControls = ParentalControlsManager.getDefault();
        this._systemActions = SystemActions.getDefault();
        this._searchSettings = new Gio.Settings({
            schema_id: 'org.gnome.desktop.search-providers',
        });
        this._providers = null;

        // Providers are loaded on first use and again after anything changed.
        const invalidate = () => (this._providers = null);
        this._searchSettings.connectObject('changed', invalidate, this);
        Shell.AppSystem.get_default().connectObject('installed-changed', invalidate, this);
    }

    destroy() {
        this._searchSettings.disconnectObject(this);
        Shell.AppSystem.get_default().disconnectObject(this);
        this._providers = null;
    }

    get providers() {
        this._providers ??= RemoteSearch.loadRemoteSearchProviders(this._searchSettings);
        return this._providers;
    }

    frequentApps() {
        const apps = Shell.AppUsage.get_default().get_most_used()
            .filter(app => this._shouldShow(app))
            .slice(0, MAX_FREQUENT_APPS);
        return [{id: 'frequent', title: 'Most used', items: apps.map(appItem)}];
    }

    // Results that are available immediately, without asking another process.
    searchLocal(text) {
        const web = parseWebSearch(text);
        const webSection = {
            id: 'web',
            title: 'Web',
            items: [{
                title: `Search ${web.name} for “${web.query}”`,
                createIcon: iconFactory('web-browser-symbolic'),
                activate: () => Gio.AppInfo.launch_default_for_uri(
                    web.uri, global.create_app_launch_context(0, -1)),
            }],
        };

        const sections = [
            {id: 'calculator', title: 'Calculator', items: this._calculatorItems(text)},
            {id: 'apps', title: 'Apps', items: this._searchApps(text).map(appItem)},
            {id: 'actions', title: 'System', items: this._actionItems(text)},
        ];
        // An explicit prefix means the web search is what the user wants.
        if (web.explicit)
            return {first: [webSection, ...sections], last: []};
        return {first: sections, last: [webSection]};
    }

    async searchProvider(provider, text, cancellable) {
        const terms = text.split(/\s+/);
        const ids = await provider.getInitialResultSet(terms, cancellable);
        if (cancellable.is_cancelled() || ids.length === 0)
            return null;

        const metas = await provider.getResultMetas(
            provider.filterResults(ids, MAX_REMOTE_RESULTS), cancellable);
        if (cancellable.is_cancelled())
            return null;

        const items = metas.filter(meta => meta.id && meta.name).map(meta => ({
            title: meta.name,
            subtitle: firstLine(meta.description),
            createIcon: size => meta.createIcon(size) ??
                new St.Icon({gicon: provider.appInfo.get_icon(), icon_size: size}),
            activate: () => {
                provider.activateResult(meta.id, terms);
                if (meta.clipboardText)
                    copyText(meta.clipboardText);
            },
        }));
        return {id: provider.id, title: provider.appInfo.get_name(), items};
    }

    _shouldShow(app) {
        const info = app.get_app_info();
        return info !== null && info.should_show() &&
            this._parentalControls.shouldShowApp(info);
    }

    _searchApps(text) {
        const appSystem = Shell.AppSystem.get_default();
        const usage = Shell.AppUsage.get_default();
        const needle = GLib.utf8_casefold(text, -1);
        const startsWithText = app =>
            GLib.utf8_casefold(app.get_name(), -1).startsWith(needle);

        // The search returns groups from best to worst match. Within a group,
        // apps whose name starts with the text win, then the most used ones.
        return Shell.AppSystem.search(text)
            .flatMap(group => group
                .map(id => appSystem.lookup_app(id))
                .filter(app => app && this._shouldShow(app))
                .sort((a, b) => startsWithText(b) - startsWithText(a) ||
                    usage.compare(a.get_id(), b.get_id())))
            .slice(0, MAX_APPS);
    }

    _calculatorItems(text) {
        const answer = calculate(text);
        if (answer === null)
            return [];
        return [{
            title: answer,
            subtitle: `${text} =`,
            hint: 'Copy',
            isAnswer: true,
            createIcon: iconFactory('accessories-calculator-symbolic'),
            activate: () => copyText(answer),
        }];
    }

    _actionItems(text) {
        return this._systemActions.getMatchingActions(text.split(/\s+/)).map(id => ({
            title: this._systemActions.getName(id),
            createIcon: iconFactory(this._systemActions.getIconName(id)),
            activate: () => this._systemActions.activateAction(id),
        }));
    }
}
