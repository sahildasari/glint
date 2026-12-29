// SPDX-License-Identifier: GPL-3.0-or-later

const ENGINES = {
    d: {name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q='},
    g: {name: 'Google', url: 'https://www.google.com/search?q='},
    yt: {name: 'YouTube', url: 'https://www.youtube.com/results?search_query='},
    w: {name: 'Wikipedia', url: 'https://en.wikipedia.org/w/index.php?search='},
    gh: {name: 'GitHub', url: 'https://github.com/search?q='},
    m: {name: 'OpenStreetMap', url: 'https://www.openstreetmap.org/search?query='},
};

/**
 * Splits "yt some music" into an engine and a query.
 *
 * @param {string} text - what the user typed
 * @returns {{name: string, query: string, uri: string, explicit: boolean}}
 */
export function parseWebSearch(text) {
    const match = /^(\S+)\s+(\S.*)$/.exec(text);
    const prefix = match?.[1].toLowerCase();
    const explicit = match !== null && Object.hasOwn(ENGINES, prefix);
    const engine = explicit ? ENGINES[prefix] : ENGINES.d;
    const query = explicit ? match[2] : text;
    return {
        name: engine.name,
        query,
        uri: engine.url + encodeURIComponent(query),
        explicit,
    };
}
