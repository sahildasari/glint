// SPDX-License-Identifier: GPL-3.0-or-later

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {ensureActorVisibleInScrollView} from 'resource:///org/gnome/shell/misc/animationUtils.js';

const ICON_SIZE = 28;
const ANSWER_ICON_SIZE = 36;
const SLIDE_TIME = 140;

const ResultRow = GObject.registerClass(
class GlintResultRow extends St.Button {
    _init(item) {
        super._init({
            style_class: item.isAnswer ? 'glint-row glint-answer' : 'glint-row',
            accessible_name: item.title,
            x_expand: true,
        });
        this.item = item;

        const box = new St.BoxLayout({style_class: 'glint-row-box', x_expand: true});
        this.set_child(box);

        const icon = item.createIcon(item.isAnswer ? ANSWER_ICON_SIZE : ICON_SIZE);
        icon.y_align = Clutter.ActorAlign.CENTER;
        box.add_child(icon);

        const title = new St.Label({
            text: item.title,
            style_class: 'glint-title',
            y_align: Clutter.ActorAlign.CENTER,
        });
        const subtitle = new St.Label({
            text: item.subtitle ?? '',
            style_class: 'glint-subtitle',
            y_align: Clutter.ActorAlign.CENTER,
            x_expand: true,
        });
        subtitle.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        box.add_child(title);
        box.add_child(subtitle);

        if (item.hint) {
            box.add_child(new St.Label({
                text: item.hint,
                style_class: 'glint-badge',
                y_align: Clutter.ActorAlign.CENTER,
            }));
        }
    }
});

export const ResultList = GObject.registerClass({
    Signals: {'activated': {param_types: [GObject.TYPE_JSOBJECT]}},
}, class GlintResultList extends St.ScrollView {
    _init() {
        super._init({
            style_class: 'glint-scroll',
            hscrollbar_policy: St.PolicyType.NEVER,
            overlay_scrollbars: true,
            x_expand: true,
        });

        // The highlight is one actor behind the rows, so it can slide between them.
        this._highlight = new St.Widget({
            style_class: 'glint-highlight',
            x_expand: true,
            // BinLayout only honors the alignment of children that expand.
            y_expand: true,
            y_align: Clutter.ActorAlign.START,
            visible: false,
        });
        this._box = new St.BoxLayout({vertical: true, x_expand: true});
        const stack = new St.Widget({
            layout_manager: new Clutter.BinLayout(),
            x_expand: true,
        });
        stack.add_child(this._highlight);
        stack.add_child(this._box);
        const content = new St.BoxLayout({vertical: true, x_expand: true});
        content.add_child(stack);
        this.set_child(content);

        this._rows = [];
        this._selected = null;
        this._userMoved = false;
        this._laterId = 0;
        this.connect('destroy', () => this._cancelLater());
    }

    setAccent(red, green, blue) {
        this._highlight.set_style(
            `background-color: rgba(${red}, ${green}, ${blue}, 0.28);` +
            `border-color: rgba(${red}, ${green}, ${blue}, 0.55);`);
    }

    get isEmpty() {
        return this._rows.length === 0;
    }

    // Forget where the user was. Called when the search text changes.
    resetSelection() {
        this._userMoved = false;
    }

    setSections(sections) {
        const previous = this._userMoved ? this._selected : null;
        const key = previous && `${previous.sectionId}/${previous.item.title}`;

        this._selected = null;
        this._box.destroy_all_children();
        this._rows = [];

        for (const section of sections) {
            if (section.items.length === 0)
                continue;
            this._box.add_child(new St.Label({
                text: section.title,
                style_class: 'glint-section',
            }));
            for (const item of section.items) {
                const row = new ResultRow(item);
                row.sectionId = section.id;
                row.connect('clicked', () => this.emit('activated', item));
                // Motion instead of hover: rows that appear under a resting
                // pointer must not take the selection.
                row.connect('motion-event', () => {
                    if (this._selected !== row) {
                        this._userMoved = true;
                        this._select(row, false);
                    }
                    return Clutter.EVENT_PROPAGATE;
                });
                this._box.add_child(row);
                this._rows.push(row);
            }
        }

        const kept = this._rows.find(row => `${row.sectionId}/${row.item.title}` === key);
        this._select(kept ?? this._rows[0] ?? null, true);
    }

    moveSelection(step) {
        if (this.isEmpty)
            return;
        this._userMoved = true;
        const count = this._rows.length;
        const index = this._rows.indexOf(this._selected);
        this._select(this._rows[(index + step + count) % count], true);
    }

    get selectedItem() {
        return this._selected?.item ?? null;
    }

    _select(row, scroll) {
        this._selected?.remove_style_pseudo_class('selected');
        this._selected = row;
        row?.add_style_pseudo_class('selected');

        // New rows have no position until the next layout pass.
        this._cancelLater();
        this._laterId = global.compositor.get_laters().add(Meta.LaterType.IDLE, () => {
            this._laterId = 0;
            this._moveHighlight(scroll);
            return false;
        });
    }

    _cancelLater() {
        if (this._laterId)
            global.compositor.get_laters().remove(this._laterId);
        this._laterId = 0;
    }

    _moveHighlight(scroll) {
        const row = this._selected;
        if (!row || !this.mapped) {
            this._highlight.hide();
            return;
        }

        const slide = this._highlight.visible;
        this._highlight.show();
        this._highlight.ease({
            translation_y: row.get_allocation_box().y1,
            height: row.height,
            duration: slide ? SLIDE_TIME : 0,
            mode: Clutter.AnimationMode.EASE_OUT_CUBIC,
        });
        if (scroll) {
            // Going back to the first row should also reveal its section title.
            if (row === this._rows[0])
                this.vadjustment.value = 0;
            else
                ensureActorVisibleInScrollView(this, row);
        }
    }
});
