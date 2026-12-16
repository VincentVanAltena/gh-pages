/*
 * Maps (MapLibre) for Publii - browser part.
 * Finds all .publii-map elements, reads the JSON configuration the plugin placed next to the
 * element while rendering, and turns it into a MapLibre map.
 *
 * For your own scripts:
 *   PubliiMaps.onReady(function (map, element, config) { ... });
 *   document.addEventListener('publii-map:ready', function (e) { e.detail.map ... });
 *   element.__story  (goTo, next, prev, play, pause)     element.__time  (set, setRange, play, pause)
 */
(function () {
    'use strict';

    var CARTO = 'https://basemaps.cartocdn.com/gl/';
    var OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
    var ESRI_ATTR = 'Tiles &copy; Esri';

    var STYLE_URLS = {
        'liberty': 'https://tiles.openfreemap.org/styles/liberty',
        'bright': 'https://tiles.openfreemap.org/styles/bright',
        'positron-ofm': 'https://tiles.openfreemap.org/styles/positron',
        'positron': CARTO + 'positron-gl-style/style.json',
        'positron-nolabels': CARTO + 'positron-nolabels-gl-style/style.json',
        'voyager': CARTO + 'voyager-gl-style/style.json',
        'voyager-nolabels': CARTO + 'voyager-nolabels-gl-style/style.json',
        'dark-matter': CARTO + 'dark-matter-gl-style/style.json',
        'dark-matter-nolabels': CARTO + 'dark-matter-nolabels-gl-style/style.json'
    };

    var RASTER_STYLES = {
        'osm': { tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], attribution: OSM_ATTR, maxzoom: 19 },
        'opentopomap': {
            tiles: ['https://a.tile.opentopomap.org/{z}/{x}/{y}.png'],
            attribution: 'Map data: &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, ' +
                '<a href="https://viewfinderpanoramas.org">SRTM</a> | Map style: &copy; <a href="https://opentopomap.org">OpenTopoMap</a> ' +
                '(<a href="https://creativecommons.org/licenses/by-sa/3.0/">CC-BY-SA</a>)',
            maxzoom: 17
        },
        'hot-osm': {
            tiles: ['https://a.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png'],
            attribution: OSM_ATTR + ', tile style by <a href="https://www.hotosm.org/">Humanitarian OpenStreetMap Team</a>, ' +
                'hosted by <a href="https://openstreetmap.fr/">OpenStreetMap France</a>',
            maxzoom: 19
        },
        'esri-satellite': {
            tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
            attribution: ESRI_ATTR + ' &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP and the GIS User Community',
            maxzoom: 19
        },
        'esri-topo': {
            tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}'],
            attribution: ESRI_ATTR + ' &mdash; Esri, DeLorme, NAVTEQ, TomTom, Intermap, iPC, USGS, FAO, NPS, NRCAN, GeoBase, Kadaster NL, Ordnance Survey and the GIS User Community',
            maxzoom: 19
        }
    };

    var registry = { maps: [], callbacks: [] };

    window.PubliiMaps = {
        maps: registry.maps,
        onReady: function (fn) {
            registry.callbacks.push(fn);
            registry.maps.forEach(function (m) { fn(m.map, m.element, m.config); });
        },
        // Helpers that the map editor also uses, so the preview and the site are identical
        util: {
            resolveStyle: function (key) { return resolveStyle(key); },
            popupContent: function (f, cfg) { return popupContent(f, cfg); },
            hasPopupContent: function (f, cfg) { return hasPopupContent(f, cfg); },
            makePopup: function (cfg, extra) { return makePopup(cfg, extra); },
            popupSettings: function (cfg) { return popupSettings(cfg); },
            lite: function (str) { return lite(str); },
            mapMarkdownUrls: function (str, fn) { return mapMarkdownUrls(str, fn); },
            start: function (el, cfg) { return start(el, cfg); }
        }
    };

    /* ------------------------------------------------------------------ */
    function resolveStyle(key) {
        if (STYLE_URLS[key]) {
            return STYLE_URLS[key];
        }

        if (RASTER_STYLES[key]) {
            var r = RASTER_STYLES[key];
            return {
                version: 8,
                sources: { base: { type: 'raster', tiles: r.tiles, tileSize: 256, attribution: r.attribution, maxzoom: r.maxzoom } },
                layers: [{ id: 'base', type: 'raster', source: 'base' }]
            };
        }

        return key; // your own https URL to a style.json
    }

    // Minimal line icons (one color, inherits the text color); no emoji or font glyphs.
    var ICON_PATHS = {
        play: '<path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/>',
        pause: '<path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor" stroke="none"/>',
        prev: '<path d="M15 5l-7 7 7 7"/>',
        next: '<path d="M9 5l7 7-7 7"/>',
        close: '<path d="M6 6l12 12M18 6L6 18"/>',
        menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
        home: '<path d="M4 11l8-7 8 7M6 10v9h12v-9"/>',
        time: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'
    };

    function setIcon(node, name) {
        node.innerHTML = '<svg class="pm-ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + ICON_PATHS[name] + '</svg>';
        return node;
    }

    function make(tag, className, text) {
        var node = document.createElement(tag);

        if (className) { node.className = className; }
        if (text !== undefined) { node.textContent = text; }

        return node;
    }

    function esc(s) {
        return String(s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    /* Inline markup for descriptions: **bold**, [text](link), ![alt](image) and the literal \n line break.
       A small scanner instead of regular expressions, so paths with spaces, parentheses, <angle brackets>
       and an optional "title" work. Everything that is not markup is escaped. */
    function findClosing(str, from, open, close) {
        var depth = 1;
        for (var i = from; i < str.length; i++) {
            var c = str.charAt(i);
            if (c === '\\') { i++; continue; }
            if (c === open) { depth++; }
            else if (c === close) { depth--; if (depth === 0) { return i; } }
        }
        return -1;
    }

    // str.charAt(at) must be '[' ; returns { label, target, end } for "[label](target)" or null
    function bracketPair(str, at) {
        var close = findClosing(str, at + 1, '[', ']');
        if (close < 0 || str.charAt(close + 1) !== '(') { return null; }
        var end = findClosing(str, close + 2, '(', ')');
        if (end < 0) { return null; }
        return { label: str.slice(at + 1, close), target: str.slice(close + 2, end), end: end + 1 };
    }

    // "url", "<url with spaces>", "url \"title\"" -> { url, title }; spaces in the url become %20
    function parseTarget(target) {
        var t = String(target).trim(), url = t, title = '', m;

        if (t.charAt(0) === '<' && t.indexOf('>') > 0) {
            var e = t.indexOf('>');
            url = t.slice(1, e);
            m = t.slice(e + 1).trim().match(/^(?:"([^"]*)"|'([^']*)')$/);
            if (m) { title = m[1] || m[2] || ''; }
        } else {
            m = t.match(/^(.*?)\s+(?:"([^"]*)"|'([^']*)')$/);
            if (m) { url = m[1]; title = m[2] || m[3] || ''; }
        }

        return { url: url.trim().replace(/\s/g, '%20'), title: title };
    }

    function inlineMarkup(str, allowLinks) {
        var out = '';
        var i = 0;

        while (i < str.length) {
            var ch = str.charAt(i);
            var pair;

            if (ch === '!' && str.charAt(i + 1) === '[' && (pair = bracketPair(str, i + 1))) {
                var img = parseTarget(pair.target);
                if (isSafeUrl(img.url)) {
                    out += '<img class="pm-inline-img" src="' + esc(img.url) + '" alt="' + esc(pair.label) + '"' + (img.title ? ' title="' + esc(img.title) + '"' : '') + ' loading="lazy">';
                }
                i = pair.end;
                continue;
            }

            if (ch === '[' && allowLinks && (pair = bracketPair(str, i))) {
                var link = parseTarget(pair.target);
                var text = inlineMarkup(pair.label, false);
                out += isSafeUrl(link.url)
                    ? '<a href="' + esc(link.url) + '"' + (/^https?:/i.test(link.url) ? ' target="_blank" rel="noopener"' : '') + '>' + text + '</a>'
                    : text;
                i = pair.end;
                continue;
            }

            if (ch === '*' && str.charAt(i + 1) === '*') {
                var close = str.indexOf('**', i + 2);
                if (close > i + 2) {
                    out += '<strong>' + inlineMarkup(str.slice(i + 2, close), allowLinks) + '</strong>';
                    i = close + 2;
                    continue;
                }
            }

            if (ch === '\\' && str.charAt(i + 1) === 'n') {
                out += '<br>';
                i += 2;
                continue;
            }

            out += esc(ch);
            i++;
        }

        return out;
    }

    function lite(str) { return inlineMarkup(String(str), true); }

    // Rewrites the URLs of [text](url) and ![alt](url) in a description with fn(url, isImage); fn may return null to drop it.
    function mapMarkdownUrls(str, fn) {
        str = String(str);
        var out = '';
        var i = 0;

        while (i < str.length) {
            var isImage = str.charAt(i) === '!' && str.charAt(i + 1) === '[';
            var open = isImage ? i + 1 : (str.charAt(i) === '[' ? i : -1);
            var pair = open > -1 ? bracketPair(str, open) : null;

            if (pair) {
                var target = parseTarget(pair.target);
                var url = fn(target.url, isImage);
                var label = isImage ? pair.label : mapMarkdownUrls(pair.label, fn);

                if (url === null) { out += isImage ? '' : label; }
                else { out += (isImage ? '!' : '') + '[' + label + '](' + url + (target.title ? ' "' + target.title + '"' : '') + ')'; }

                i = pair.end;
                continue;
            }

            out += str.charAt(i);
            i++;
        }

        return out;
    }

    // In Publii's preview (file://) images and links are file:// addresses; never on a real site.
    function isSafeUrl(u) {
        u = String(u || '').trim();
        if (/^\s*(javascript|data|vbscript):/i.test(u)) { return false; }
        return /^(https?:\/\/|\/|\.\.?\/|mailto:|tel:|#)/i.test(u) || (window.location.protocol === 'file:' && /^file:\/\//i.test(u));
    }

    var DEFAULT_POPUP = {
        order: ['image', 'title', 'desc', 'fields', 'link'],
        width: 280, imageHeight: 160, radius: 6,
        bg: '#ffffff', color: '#222222', accent: '#1d4ed8',
        button: 'link', label: 'More information', close: true, gallery: 'carousel', imageFit: 'cover'
    };

    function popupSettings(cfg) {
        var p = Object.assign({}, DEFAULT_POPUP, (cfg && cfg.popup) || {});
        if (!p.label) { p.label = (cfg && cfg.i18n && cfg.i18n.moreInfo) || DEFAULT_POPUP.label; }
        return p;
    }

    // All images of an object: the main image plus the extra ones
    function imageList(f) {
        var list = [];
        var extra = f.images;

        if (f.image && isSafeUrl(f.image)) { list.push({ src: f.image }); }

        if (typeof extra === 'string') {
            try { extra = JSON.parse(extra); } catch (e) { extra = []; }
        }

        (Array.isArray(extra) ? extra : []).forEach(function (it) {
            if (it && it.src && isSafeUrl(it.src)) { list.push({ src: it.src, caption: it.caption || '' }); }
        });

        return list;
    }

    function galleryText(cfg) {
        return Object.assign({ images: 'Images', prev: 'Previous image', next: 'Next image', image: 'Image', of: 'of', enlarge: 'Enlarge image', close: 'Close' },
            (cfg && cfg.i18n && cfg.i18n.gallery) || {});
    }

    function openLightbox(imgs, start, T) {
        var host = document.fullscreenElement || document.body;
        var previous = document.activeElement;
        var index = start;
        var box = make('div', 'pm-lightbox');
        box.setAttribute('role', 'dialog');
        box.setAttribute('aria-modal', 'true');
        box.setAttribute('aria-label', T.images);

        var img = make('img', 'pm-lb-img');
        var caption = make('div', 'pm-lb-caption');
        var counter = make('div', 'pm-lb-count');
        counter.setAttribute('aria-live', 'polite');
        var closeBtn = setIcon(make('button', 'pm-lb-close'), 'close');
        closeBtn.type = 'button';
        closeBtn.setAttribute('aria-label', T.close);
        var prevBtn = setIcon(make('button', 'pm-lb-prev'), 'prev');
        var nextBtn = setIcon(make('button', 'pm-lb-next'), 'next');
        prevBtn.type = nextBtn.type = 'button';
        prevBtn.setAttribute('aria-label', T.prev);
        nextBtn.setAttribute('aria-label', T.next);

        [img, caption, counter, closeBtn].forEach(function (n) { box.appendChild(n); });
        if (imgs.length > 1) { box.appendChild(prevBtn); box.appendChild(nextBtn); }

        function show(i) {
            index = (i + imgs.length) % imgs.length;
            img.src = imgs[index].src;
            img.alt = imgs[index].caption || '';
            caption.textContent = imgs[index].caption || '';
            caption.style.display = imgs[index].caption ? '' : 'none';
            counter.textContent = imgs.length > 1 ? (T.image + ' ' + (index + 1) + ' ' + T.of + ' ' + imgs.length) : '';
        }

        function close() {
            document.removeEventListener('keydown', onKey, true);
            if (box.parentNode) { box.parentNode.removeChild(box); }
            if (previous && previous.focus) { try { previous.focus(); } catch (e) {} }
        }

        function onKey(e) {
            if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
            else if (e.key === 'ArrowRight' && imgs.length > 1) { e.preventDefault(); show(index + 1); }
            else if (e.key === 'ArrowLeft' && imgs.length > 1) { e.preventDefault(); show(index - 1); }
            else if (e.key === 'Tab') {
                var focusable = [closeBtn].concat(imgs.length > 1 ? [prevBtn, nextBtn] : []);
                var pos = focusable.indexOf(document.activeElement);
                e.preventDefault();
                focusable[(pos + (e.shiftKey ? -1 : 1) + focusable.length) % focusable.length].focus();
            }
        }

        closeBtn.addEventListener('click', close);
        prevBtn.addEventListener('click', function () { show(index - 1); });
        nextBtn.addEventListener('click', function () { show(index + 1); });
        box.addEventListener('click', function (e) { if (e.target === box) { close(); } });
        document.addEventListener('keydown', onKey, true);

        show(index);
        host.appendChild(box);
        closeBtn.focus();
        return box;
    }

    function buildGallery(imgs, P, cfg, first) {
        var T = galleryText(cfg);
        var fit = P.imageFit === 'contain' ? 'contain' : 'cover';

        if (P.gallery === 'grid') {
            var grid = make('div', 'pm-gallery pm-grid' + (first ? ' pm-first' : ''));
            grid.style.gridTemplateColumns = 'repeat(' + (imgs.length <= 4 ? 2 : 3) + ', 1fr)';
            grid.setAttribute('role', 'group');
            grid.setAttribute('aria-label', T.images);
            imgs.forEach(function (it, i) {
                var btn = make('button', 'pm-thumb');
                btn.type = 'button';
                btn.setAttribute('aria-label', T.enlarge + (it.caption ? ': ' + it.caption : ' ' + (i + 1)));
                var im = make('img');
                im.src = it.src; im.alt = ''; im.loading = 'lazy';
                im.draggable = false;
                im.style.objectFit = fit;
                im.style.height = Math.max(60, Math.min(130, Math.round(P.imageHeight / 2))) + 'px';
                btn.appendChild(im);
                btn.addEventListener('click', function (e) { e.preventDefault(); openLightbox(imgs, i, T); });
                grid.appendChild(btn);
            });
            return grid;
        }

        var box = make('div', 'pm-gallery pm-carousel' + (first ? ' pm-first' : ''));
        box.style.height = P.imageHeight + 'px';
        box.setAttribute('role', 'group');
        box.setAttribute('aria-roledescription', 'carousel');
        box.setAttribute('aria-label', T.images);
        box.tabIndex = 0;

        var slides = imgs.map(function (it, i) {
            var fig = make('figure', 'pm-slide');
            var im = make('img');
            im.src = it.src; im.alt = it.caption || ''; im.loading = i === 0 ? 'eager' : 'lazy';
            im.draggable = false;   // otherwise the browser drags the picture itself instead of swiping
            im.style.objectFit = fit;
            im.title = T.enlarge;
            im.addEventListener('click', function () { openLightbox(imgs, i, T); });
            fig.appendChild(im);
            if (it.caption) { fig.appendChild(make('figcaption', '', it.caption)); }
            box.appendChild(fig);
            return fig;
        });

        var dots = make('div', 'pm-gal-dots');
        var live = make('span', 'pm-sr', '');
        live.setAttribute('aria-live', 'polite');
        var current = 0;

        function show(i) {
            current = (i + slides.length) % slides.length;
            slides.forEach(function (fig, k) { fig.hidden = k !== current; });
            Array.prototype.forEach.call(dots.children, function (d, k) { d.setAttribute('aria-current', k === current ? 'true' : 'false'); });
            live.textContent = T.image + ' ' + (current + 1) + ' ' + T.of + ' ' + slides.length;
        }

        imgs.forEach(function (it, i) {
            var d = make('button', 'pm-gal-dot');
            d.type = 'button';
            d.setAttribute('aria-label', T.image + ' ' + (i + 1));
            d.addEventListener('click', function (e) { e.stopPropagation(); show(i); });
            dots.appendChild(d);
        });

        var prev = setIcon(make('button', 'pm-gal-prev'), 'prev');
        var next = setIcon(make('button', 'pm-gal-next'), 'next');
        prev.type = next.type = 'button';
        prev.setAttribute('aria-label', T.prev);
        next.setAttribute('aria-label', T.next);
        prev.addEventListener('click', function (e) { e.stopPropagation(); show(current - 1); });
        next.addEventListener('click', function (e) { e.stopPropagation(); show(current + 1); });

        box.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowRight') { e.preventDefault(); show(current + 1); }
            else if (e.key === 'ArrowLeft') { e.preventDefault(); show(current - 1); }
        });

        // A drag inside the carousel is a swipe: it must not pan the map, and must not end in a click.
        var startX = null;
        var swiped = false;
        ['mousedown', 'touchstart'].forEach(function (ev) { box.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true }); });
        box.addEventListener('pointerdown', function (e) { startX = e.clientX; swiped = false; });
        box.addEventListener('pointercancel', function () { startX = null; });
        box.addEventListener('pointerup', function (e) {
            if (startX === null) { return; }
            var dx = e.clientX - startX;
            startX = null;
            if (Math.abs(dx) > 40) { swiped = true; show(current + (dx < 0 ? 1 : -1)); }
        });
        box.addEventListener('click', function (e) {
            if (swiped) { swiped = false; e.stopPropagation(); e.preventDefault(); }
        }, true);

        [prev, next, dots, live].forEach(function (n) { box.appendChild(n); });
        show(0);
        return box;
    }

    // "Label: value; Label: value" -> [[label, value], ...]
    function parseFields(s) {
        return String(s || '').split(';').map(function (part) {
            var i = part.indexOf(':');
            return i < 1 ? null : [part.slice(0, i).trim(), part.slice(i + 1).trim()];
        }).filter(function (p) { return p && p[0] && p[1]; });
    }

    function blockHasContent(block, f) {
        if (block === 'image') { return imageList(f).length > 0; }
        if (block === 'title') { return !!f.title; }
        if (block === 'desc') { return !!f.desc; }
        if (block === 'fields') { return parseFields(f.fields).length > 0; }
        if (block === 'link') { return !!(f.link && isSafeUrl(f.link)); }
        return false;
    }

    function hasPopupContent(f, cfg) {
        return popupSettings(cfg).order.some(function (b) { return blockHasContent(b, f); });
    }

    function popupContent(f, cfg) {
        var P = popupSettings(cfg);
        var box = make('div', 'publii-map-popup');
        var first = true;

        P.order.forEach(function (block) {
            if (!blockHasContent(block, f)) { return; }

            if (block === 'image') {
                var pics = imageList(f);

                if (pics.length === 1) {
                    var img = make('img', 'publii-map-popup-img' + (first ? ' pm-first' : ''));
                    img.src = pics[0].src;
                    img.alt = pics[0].caption || '';
                    img.loading = 'lazy';
                    img.style.height = P.imageHeight + 'px';
                    img.style.objectFit = P.imageFit === 'contain' ? 'contain' : 'cover';
                    img.style.cursor = 'zoom-in';
                    img.title = galleryText(cfg).enlarge;
                    img.addEventListener('click', function () { openLightbox(pics, 0, galleryText(cfg)); });
                    box.appendChild(img);
                } else {
                    box.appendChild(buildGallery(pics, P, cfg, first));
                }
            } else if (block === 'title') {
                box.appendChild(make('strong', 'publii-map-popup-title', f.title));
            } else if (block === 'desc') {
                var d = make('div', 'publii-map-popup-desc');
                d.innerHTML = lite(f.desc);
                box.appendChild(d);
            } else if (block === 'fields') {
                var dl = make('dl', 'publii-map-popup-fields');
                parseFields(f.fields).forEach(function (pair) {
                    dl.appendChild(make('dt', '', pair[0]));
                    dl.appendChild(make('dd', '', pair[1]));
                });
                box.appendChild(dl);
            } else if (block === 'link') {
                var a = make('a', 'publii-map-popup-link pm-btn-' + P.button, f.linklabel || P.label);
                a.href = f.link;
                box.appendChild(a);
            }

            first = false;
        });

        return box;
    }

    // Creates a popup with the styling from the popup builder (colors via CSS variables)
    function makePopup(cfg, extra) {
        var P = popupSettings(cfg);
        var popup = new maplibregl.Popup(Object.assign({
            maxWidth: P.width + 'px', closeButton: P.close !== false, focusAfterOpen: false, className: 'publii-map-popup-root'
        }, extra || {}));

        popup.on('open', function () {
            var node = popup.getElement();
            if (!node) { return; }
            node.style.setProperty('--pm-bg', P.bg);
            node.style.setProperty('--pm-color', P.color);
            node.style.setProperty('--pm-accent', P.accent);
            node.style.setProperty('--pm-radius', P.radius + 'px');
            node.style.setProperty('--pm-maxh', P.maxHeight > 0 ? P.maxHeight + 'px' : 'none');
        });

        return popup;
    }

    function toFeatureCollection(data) {
        if (!data || typeof data !== 'object') { return { type: 'FeatureCollection', features: [] }; }
        if (data.type === 'FeatureCollection') { return data; }
        if (data.type === 'Feature') { return { type: 'FeatureCollection', features: [data] }; }
        if (data.type && data.coordinates) {
            return { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: data }] };
        }
        return { type: 'FeatureCollection', features: [] };
    }

    function extendByCoords(bounds, coords) {
        if (typeof coords[0] === 'number') {
            bounds.extend([coords[0], coords[1]]);
            return;
        }
        for (var i = 0; i < coords.length; i++) { extendByCoords(bounds, coords[i]); }
    }

    /* ------------------------------------------------------------------ */
    function fail(el, cfg) {
        el.innerHTML = '';
        el.appendChild(make('p', 'publii-map-failed', cfg.i18n.mapError));
    }

    function setup(el) {
        var holder = el.nextElementSibling;
        var cfg;

        if (!holder || !/publii-map-config/.test(holder.className)) {
            return;
        }

        try {
            cfg = JSON.parse(holder.textContent);
        } catch (e) {
            return;
        }

        if (cfg.warnings && cfg.warnings.length && window.console) {
            console.warn('[Publii Maps] ' + (el.getAttribute('data-map-id') || '') + ':\n' + cfg.warnings.join('\n'));
        }

        if (cfg.clickToLoad) {
            var box = make('div', 'publii-map-placeholder');
            box.appendChild(make('p', '', cfg.i18n.consent));
            var btn = make('button', 'publii-map-load', cfg.i18n.loadMap);
            btn.type = 'button';
            btn.addEventListener('click', function () { start(el, cfg); });
            box.appendChild(btn);
            el.appendChild(box);
            return;
        }

        if ('IntersectionObserver' in window) {
            var io = new IntersectionObserver(function (entries) {
                if (entries.some(function (e) { return e.isIntersecting; })) {
                    io.disconnect();
                    start(el, cfg);
                }
            }, { rootMargin: '300px' });
            io.observe(el);
        } else {
            start(el, cfg);
        }
    }

    /* ------------------------------------------------------------------ */
    function start(el, cfg) {
        if (el.__started) { return el.__map; }
        el.__started = true;

        if (!window.maplibregl) {
            fail(el, cfg);
            return null;
        }

        el.innerHTML = '';
        if (cfg.ui) {
            el.style.setProperty('--pm-ui-bg', cfg.ui.bg);
            el.style.setProperty('--pm-ui-color', cfg.ui.color);
            el.style.setProperty('--pm-ui-accent', cfg.ui.accent);
        }

        var P = popupSettings(cfg);
        var rotates = cfg.pitch > 0 || cfg.bearing !== 0 || !!cfg.buildings3d || !!cfg.terrain;
        var map;

        try {
            map = new maplibregl.Map({
                container: el,
                style: resolveStyle(cfg.style),
                center: cfg.center || cfg.defaults.center,
                zoom: cfg.zoom !== null && cfg.zoom !== undefined ? cfg.zoom : cfg.defaults.zoom,
                pitch: cfg.pitch,
                bearing: cfg.bearing,
                maxPitch: 85,
                cooperativeGestures: !!cfg.gestures,
                dragRotate: rotates,
                locale: cfg.i18n.locale || {},
                attributionControl: { compact: true }
            });
        } catch (e) {
            fail(el, cfg);
            return null;
        }

        el.__map = map;

        // Deferred work (animation frames, timers, fetches) must not touch a map that was removed (editor preview, page changes)
        var destroyed = false;
        var cleanups = [];
        map.on('remove', function () { destroyed = true; cleanups.forEach(function (fn) { try { fn(); } catch (e) {} }); });

        if (!rotates) { map.touchZoomRotate.disableRotation(); }

        if (cfg.projection === 'globe') {
            // the projection is part of the style state, so set it every time a style has loaded
            map.on('style.load', function () { try { map.setProjection({ type: 'globe' }); } catch (e) {} });
        }

        var styleOk = false;
        map.on('styledata', function () { styleOk = true; });
        map.on('error', function () { if (!styleOk) { fail(el, cfg); } });

        addControls(map, el, cfg, rotates);

        var bounds = new maplibregl.LngLatBounds();
        var markerEntries = [];   // { marker, f }   (without clustering)
        var filterControl = null;
        var markerFeatures = [];  // all markers: { f, idx }
        var cluster = null;       // clustering state
        var story = null;         // story-map
        var storyOn = !!(cfg.story && cfg.story.enabled);
        var stopNo = {};          // feature index -> stop number (from 1)
        var markerByIdx = {};     // feature index -> marker
        var vectorRecs = [];      // { feat, getter, year } for lines and polygons
        var geoRecs = [];         // { id, fc } for GeoJSON sources
        var vectors = { type: 'FeatureCollection', features: [] };
        if (storyOn) {
            var stopCounter = 0;
            (cfg.features || []).forEach(function (f, i) { if (!f.skip) { stopCounter++; stopNo[i] = stopCounter; } });
        }

        /* ---- Filters (category and chosen fields) and time slider: one central visibility check ---- */
        var filterDefs = {};      // key (lowercase) -> { key, label, values: {}, hidden: {} }
        var filterKeys = [];
        function addFilterDef(key, label) {
            if (filterDefs[key]) { return; }
            filterDefs[key] = { key: key, label: label, values: {}, hidden: {} };
            filterKeys.push(key);
        }
        if (cfg.categories) { addFilterDef('category', cfg.i18n.categories); }
        (cfg.filterFields || []).forEach(function (name) {
            var key = String(name).toLowerCase();
            var label = key === 'year' ? ((cfg.time && cfg.time.labels && cfg.time.labels.year) || 'Year') : (key === 'category' ? cfg.i18n.categories : name);
            addFilterDef(key, label);
        });

        function norm(v) {
            if (v === undefined || v === null || typeof v === 'object') { return undefined; }
            v = String(v).trim();
            return v === '' ? undefined : v;
        }
        function fieldMap(f) {
            if (!f.__fm) {
                f.__fm = {};
                parseFields(f.fields).forEach(function (p) { f.__fm[p[0].toLowerCase()] = p[1]; });
            }
            return f.__fm;
        }
        function featureGetter(f) {
            return function (key) {
                if (key === 'category') { return norm(f.category); }
                if (key === 'year') { return norm(f.year); }
                return norm(fieldMap(f)[key]);
            };
        }
        function propsGetter(props) {
            var fm = null;
            return function (key) {
                var k;
                for (k in props) { if (Object.prototype.hasOwnProperty.call(props, k) && k.toLowerCase() === key) { return norm(props[k]); } }
                if (props.fields) {
                    if (!fm) { fm = {}; parseFields(props.fields).forEach(function (p) { fm[p[0].toLowerCase()] = p[1]; }); }
                    return norm(fm[key]);
                }
                return undefined;
            };
        }
        function parseYear(v) {
            if (v === undefined || v === null || v === '') { return null; }
            if (typeof v === 'number') { return isFinite(v) ? { from: Math.floor(v), to: Math.floor(v) } : null; }
            var m = String(v).trim().match(/^(-?\d{1,5})(?:\s*-\s*(-?\d{1,5}))?$/);
            if (!m) { return null; }
            var a = parseInt(m[1], 10), b = m[2] !== undefined ? parseInt(m[2], 10) : a;
            return { from: Math.min(a, b), to: Math.max(a, b) };
        }

        var yearLo = Infinity, yearHi = -Infinity;
        function noteYear(raw) {
            var y = parseYear(raw);
            if (!y) { return; }
            if (y.from < yearLo) { yearLo = y.from; }
            if (y.to > yearHi) { yearHi = y.to; }
        }
        var time = null;          // time slider state (see createTime)
        function timePasses(raw) {
            if (!time || time.hidden) { return true; }
            var y = parseYear(raw);
            if (!y) { return time.undated === 'show'; }
            if (time.mode === 'cumulative') { return y.from <= time.to; }
            if (time.mode === 'active') { return y.from <= time.to && y.to >= time.to; }
            return y.from <= time.to && y.to >= time.from;
        }
        function passes(getter, yearRaw) {
            for (var i = 0; i < filterKeys.length; i++) {
                var d = filterDefs[filterKeys[i]];
                var v = getter(d.key);
                if (v !== undefined && d.hidden[v]) { return false; }
            }
            return timePasses(yearRaw);
        }

        function registerValues(getter) {
            var added = false;
            filterKeys.forEach(function (key) {
                var v = getter(key);
                if (v !== undefined && !filterDefs[key].values[v]) { filterDefs[key].values[v] = true; added = true; }
            });
            return added;
        }
        function filterSections() {
            return filterKeys.map(function (key) {
                var d = filterDefs[key];
                return { key: key, label: d.label, values: Object.keys(d.values).sort(function (x, y) { return x.localeCompare(y, undefined, { numeric: true }); }) };
            });
        }
        function refreshFilterControl() { if (filterControl) { filterControl.update(filterSections()); } }

        var applyQueued = false;
        function applyVisibility() {
            if (destroyed) { return; }
            markerEntries.forEach(function (m) {
                m.marker.getElement().style.display = passes(featureGetter(m.f), m.f.year) ? '' : 'none';
            });

            if (cluster) { cluster.refresh(); }

            vectorRecs.forEach(function (r) { r.feat.properties.__vis = passes(r.getter, r.year) ? 1 : 0; });
            if (vectorRecs.length && map.getSource('pm-features')) { map.getSource('pm-features').setData(vectors); }

            geoRecs.forEach(function (g) {
                g.fc.features.forEach(function (ft) { ft.properties.__vis = passes(propsGetter(ft.properties), ft.properties.year) ? 1 : 0; });
                if (map.getSource(g.id)) { map.getSource(g.id).setData(g.fc); }
            });
        }
        function scheduleApply() {
            if (applyQueued) { return; }
            applyQueued = true;
            (window.requestAnimationFrame || setTimeout)(function () { applyQueued = false; if (!destroyed) { applyVisibility(); } });
        }

        function fit() {
            if (destroyed || !cfg.fit || bounds.isEmpty()) { return; }

            var sw = bounds.getSouthWest();
            var ne = bounds.getNorthEast();

            if (sw.lng === ne.lng && sw.lat === ne.lat) {
                map.jumpTo({ center: sw, zoom: cfg.zoom !== null && cfg.zoom !== undefined ? cfg.zoom : 13 });
                return;
            }

            var pad = Math.max(0, Math.min(40, Math.floor(Math.min(el.clientWidth, el.clientHeight) / 4)));
            var padding = { top: pad, right: pad, bottom: pad, left: pad };
            if (story) { var ins = story.insets(); padding.left += ins.left; padding.bottom += ins.bottom; }
            map.fitBounds(bounds, { padding: padding, maxZoom: 16, duration: 0, pitch: cfg.pitch, bearing: cfg.bearing });
        }

        /* A marker (DOM) with popup and keyboard support */
        function buildMarker(f, o) {
            o = o || {};
            var color = f.color || cfg.look.markerColor;
            var marker;
            var popupOffset;

            if (f.icon) {
                var icon = make('div', 'publii-map-icon', f.icon);
                icon.style.background = color;
                marker = new maplibregl.Marker({ element: icon });
                popupOffset = 20;
            } else if (o.number) {
                var badge = make('div', 'publii-map-icon publii-map-num', String(o.number));
                badge.style.background = f.color || P.accent;
                marker = new maplibregl.Marker({ element: badge });
            } else {
                marker = new maplibregl.Marker({ color: color });
            }

            marker.setLngLat(f.c);

            if (!o.noPopup && hasPopupContent(f, cfg)) {
                var extra = popupOffset ? { offset: popupOffset } : {};
                marker.setPopup(makePopup(cfg, extra).setDOMContent(popupContent(f, cfg)));
            }

            var node = marker.getElement();
            node.setAttribute('tabindex', '0');
            node.setAttribute('role', 'button');
            node.setAttribute('aria-label', f.title || 'Marker');
            node.addEventListener('keydown', function (ev) {
                if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault();
                    if (o.onClick) { o.onClick(); } else { marker.togglePopup(); }
                }
            });

            if (o.onClick) { node.addEventListener('click', function (e) { e.stopPropagation(); o.onClick(); }); }

            return marker;
        }

        /* Features: markers, lines and polygons */
        (cfg.features || []).forEach(function (f, idx) {
            registerValues(featureGetter(f));
            noteYear(f.year);

            if (f.t === 'marker') {
                bounds.extend(f.c);
                markerFeatures.push({ f: f, idx: idx });

                if (!cfg.cluster) {
                    var inStory = storyOn && stopNo[idx];
                    var marker = buildMarker(f, inStory ? {
                        noPopup: true, number: (cfg.story.numbers && !f.icon) ? stopNo[idx] : 0,
                        onClick: function () { if (story) { story.goTo(stopNo[idx] - 1, true); } }
                    } : {});
                    marker.addTo(map);
                    markerByIdx[idx] = marker;
                    if (f.open && !storyOn && hasPopupContent(f, cfg)) { marker.togglePopup(); }
                    markerEntries.push({ marker: marker, f: f });
                }
            } else {
                var coords = f.t === 'polygon' ? [f.c] : f.c;
                var feat = {
                    type: 'Feature',
                    properties: {
                        color: f.color || null, title: f.title || null, desc: f.desc || null, image: f.image || null,
                        link: f.link || null, fields: f.fields || null, linklabel: f.linklabel || null, category: f.category || null,
                        images: f.images && f.images.length ? JSON.stringify(f.images) : null, year: f.year || null,
                        width: f.width || null, dash: f.dash || null, opacity: f.opacity === undefined ? null : f.opacity,
                        fill: f.fill || null, fillopacity: f.fillopacity === undefined ? null : f.fillopacity, __vis: 1
                    },
                    geometry: { type: f.t === 'polygon' ? 'Polygon' : 'LineString', coordinates: coords }
                };

                vectors.features.push(feat);
                vectorRecs.push({ feat: feat, getter: featureGetter(f), year: f.year });
                extendByCoords(bounds, f.c);
            }
        });

        if (filterKeys.length) {
            var onlyCategory = filterKeys.length === 1 && filterKeys[0] === 'category';
            if (cfg.filterStyle === 'list') {
                filterControl = new FilterControl(onlyCategory ? cfg.i18n.categories : (cfg.i18n.filters || 'Filters'), function (key, value, visible) {
                    filterDefs[key].hidden[value] = !visible;
                    applyVisibility();
                });
            } else {
                filterControl = new FilterDropdownControl(function (key, hiddenMap) {
                    filterDefs[key].hidden = hiddenMap;
                    applyVisibility();
                }, cfg.i18n.all || 'All');
            }
            map.addControl(filterControl, (storyOn || (cfg.time && cfg.time.enabled)) ? 'top-right' : 'top-left');
            refreshFilterControl();
        }

        time = cfg.time && cfg.time.enabled ? createTime() : null;
        if (time) { applyVisibility(); }
        else if (cfg.time && cfg.time.enabled && window.console && !cfg.geojson.length) {
            console.warn('[Publii Maps] The time slider needs at least one object with a year (or a first and last year).');
        }

        story = storyOn ? createStory() : null;
        if (story) { el.__story = story.api; }
        if (time) { time.layout(); }

        /* Clustering: groups as HTML markers (no fonts needed) */
        if (cfg.cluster && markerFeatures.length) {
            cluster = createClusterer();
        }

        function createClusterer() {
            var SRC = 'pm-cluster';
            var shown = {};
            var queued = false;

            function visiblePoints() {
                return {
                    type: 'FeatureCollection',
                    features: markerFeatures.filter(function (m) { return passes(featureGetter(m.f), m.f.year); }).map(function (m) {
                        return { type: 'Feature', properties: { idx: m.idx }, geometry: { type: 'Point', coordinates: m.f.c } };
                    })
                };
            }

            function clusterElement(count, id, lngLat) {
                var size = Math.min(54, 30 + Math.round(Math.log(count + 1) * 6));
                var node = make('div', 'publii-map-cluster', String(count));
                node.style.width = node.style.height = size + 'px';
                node.style.background = cfg.look.markerColor;
                node.setAttribute('role', 'button');
                node.setAttribute('tabindex', '0');
                node.setAttribute('aria-label', count + ' ' + (cfg.i18n.clusterLabel || 'locations'));

                function zoomIn() {
                    var src = map.getSource(SRC);
                    var result = src.getClusterExpansionZoom(id);
                    var go = function (zoom) { map.easeTo({ center: lngLat, zoom: zoom + 0.5 }); };
                    if (result && typeof result.then === 'function') { result.then(go); } else { src.getClusterExpansionZoom(id, function (err, z) { if (!err) { go(z); } }); }
                }

                node.addEventListener('click', function (e) { e.stopPropagation(); zoomIn(); });
                node.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); zoomIn(); } });

                return new maplibregl.Marker({ element: node }).setLngLat(lngLat);
            }

            function update() {
                queued = false;
                if (destroyed || !map.getSource(SRC) || !map.isSourceLoaded(SRC)) { return; }

                var seen = {};

                map.querySourceFeatures(SRC).forEach(function (ft) {
                    var p = ft.properties;
                    var key = p.cluster ? 'c' + p.cluster_id : 'p' + p.idx;

                    if (seen[key]) { return; }
                    seen[key] = true;

                    if (!shown[key]) {
                        var lngLat = ft.geometry.coordinates.slice();

                        if (p.cluster) {
                            shown[key] = clusterElement(p.point_count, p.cluster_id, lngLat);
                        } else {
                            var entry = markerFeatures.filter(function (m) { return m.idx === p.idx; })[0];
                            if (!entry) { return; }
                            shown[key] = buildMarker(entry.f);
                            if (entry.f.open && !cluster.openedOnce[p.idx] && hasPopupContent(entry.f, cfg) && map.getBounds().contains(entry.f.c)) {
                                cluster.openedOnce[p.idx] = true;
                                shown[key].addTo(map);
                                shown[key].togglePopup();
                                return;
                            }
                        }

                        shown[key].addTo(map);
                    }
                });

                Object.keys(shown).forEach(function (key) {
                    if (!seen[key]) { shown[key].remove(); delete shown[key]; }
                });
            }

            function schedule() {
                if (queued) { return; }
                queued = true;
                (window.requestAnimationFrame || setTimeout)(function () { if (!destroyed) { update(); } });
            }

            map.on('load', function () {
                map.addSource(SRC, {
                    type: 'geojson', data: visiblePoints(), cluster: true,
                    clusterRadius: cfg.clusterRadius || 50, clusterMaxZoom: 16
                });
                // Without a layer MapLibre does not load the source tiles; this layer is invisible.
                map.addLayer({ id: 'pm-cluster-probe', type: 'circle', source: SRC, paint: { 'circle-radius': 1, 'circle-opacity': 0 } });
                map.on('render', schedule);
                map.on('sourcedata', function (e) { if (e.sourceId === SRC && e.isSourceLoaded) { schedule(); } });
                map.on('idle', update);
            });

            return {
                openedOnce: {},
                refresh: function () {
                    var src = map.getSource(SRC);
                    if (!src) { return; }
                    Object.keys(shown).forEach(function (key) { shown[key].remove(); delete shown[key]; });
                    src.setData(visiblePoints());
                }
            };
        }

        /* Time slider: shows objects based on their year */
        function createTime() {
            var T = cfg.time, L = T.labels || {};

            function span() {
                var a = T.min !== null ? T.min : yearLo, b = T.max !== null ? T.max : yearHi;
                if (!isFinite(a) || !isFinite(b)) { return null; }
                a = Math.floor(a); b = Math.ceil(b);
                return { min: a, max: b <= a ? a + 1 : b };
            }
            var sp = span();
            if (!sp) { return null; }

            var state = { mode: T.mode, undated: T.undated, from: sp.min, to: sp.max };
            if (T.mode === 'active') { state.to = sp.min; }
            if (T.start !== null) { state.to = Math.max(sp.min, Math.min(sp.max, T.start)); }
            if (T.mode === 'active') { state.from = state.to; }

            var wrap = make('div', 'publii-map-time');
            var inner = make('div', 'pm-time-inner');
            inner.setAttribute('role', 'group');
            inner.setAttribute('aria-label', L.slider || 'Time slider');
            ['mousedown', 'touchstart', 'dblclick', 'wheel', 'contextmenu'].forEach(function (ev) {
                inner.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true });
            });

            var playBtn = null;
            if (T.mode !== 'range' && T.play !== false) {
                playBtn = setIcon(make('button', 'pm-time-play'), 'play');
                playBtn.setAttribute('data-state', 'paused');
                playBtn.type = 'button';
                playBtn.setAttribute('aria-label', L.play || 'Play');
                inner.appendChild(playBtn);
            }

            var main = make('div', 'pm-time-main');
            var head = make('div', 'pm-time-head');
            var out = make('output', 'pm-time-value');
            out.setAttribute('aria-live', 'polite');
            head.appendChild(make('span', 'pm-time-title', L.year || 'Year'));
            head.appendChild(out);
            main.appendChild(head);

            // visitors can hide the slider (the objects are then all shown) and bring it back with a small button
            var hideBtn = null, showBtn = null;
            if (T.toggle !== false) {
                hideBtn = setIcon(make('button', 'pm-time-hide'), 'close');
                hideBtn.type = 'button';
                hideBtn.setAttribute('aria-label', L.hide || 'Hide time slider');
                hideBtn.title = L.hide || 'Hide time slider';
                showBtn = setIcon(make('button', 'pm-time-show'), 'time');
                showBtn.type = 'button';
                showBtn.setAttribute('aria-label', L.show || 'Show time slider');
                showBtn.title = L.show || 'Show time slider';
                showBtn.hidden = true;
                wrap.appendChild(showBtn);
            }

            function slider(label) {
                var input = make('input', 'pm-time-input');
                input.type = 'range';
                input.setAttribute('aria-label', label);
                return input;
            }
            var inFrom = T.mode === 'range' ? slider(L.from || 'From') : null;
            var inTo = slider(T.mode === 'range' ? (L.to || 'To') : (L.year || 'Year'));
            var sliders = make('div', 'pm-time-sliders' + (inFrom ? ' pm-time-two' : ''));
            if (inFrom) { sliders.appendChild(inFrom); }
            sliders.appendChild(inTo);
            main.appendChild(sliders);

            var ends = make('div', 'pm-time-ends');
            var endMin = make('span', '', '');
            var endMax = make('span', '', '');
            ends.appendChild(endMin); ends.appendChild(endMax);
            main.appendChild(ends);
            inner.appendChild(main);
            if (hideBtn) { inner.appendChild(hideBtn); }
            wrap.appendChild(inner);
            el.appendChild(wrap);

            function fmt(v) { return Number.isInteger(v) ? String(v) : String(Math.round(v * 10) / 10); }

            function render() {
                [inFrom, inTo].forEach(function (inp) {
                    if (!inp) { return; }
                    inp.min = sp.min; inp.max = sp.max; inp.step = T.step;
                });
                if (inFrom) { inFrom.value = state.from; }
                inTo.value = state.to;
                out.textContent = state.mode === 'range' ? fmt(state.from) + ' – ' + fmt(state.to) : fmt(state.to);
                endMin.textContent = fmt(sp.min);
                endMax.textContent = fmt(sp.max);
            }

            function changed() {
                render();
                scheduleApply();
                el.dispatchEvent(new CustomEvent('publii-map:time', { bubbles: true, detail: { from: state.from, to: state.to } }));
            }

            var timer = null;
            function pause() {
                clearInterval(timer);
                timer = null;
                if (playBtn) { setIcon(playBtn, 'play'); playBtn.setAttribute('data-state', 'paused'); playBtn.setAttribute('aria-label', L.play || 'Play'); }
            }
            function setTo(v) {
                state.to = Math.max(sp.min, Math.min(sp.max, v));
                if (state.mode === 'active') { state.from = state.to; }
                changed();
            }
            function play() {
                if (state.to >= sp.max) { setTo(sp.min); }
                setIcon(playBtn, 'pause');
                playBtn.setAttribute('data-state', 'playing');
                playBtn.setAttribute('aria-label', L.pause || 'Pause');
                timer = setInterval(function () {
                    setTo(Math.min(sp.max, state.to + T.step));
                    if (state.to >= sp.max) { pause(); }
                }, T.interval * 1000);
            }

            function setHidden(h) {
                if (h) { pause(); }
                state.hidden = !!h;
                inner.hidden = !!h;
                if (showBtn) { showBtn.hidden = !h; }
                wrap.classList.toggle('pm-time-collapsed', !!h);
                scheduleApply();
                el.dispatchEvent(new CustomEvent('publii-map:timevisibility', { bubbles: true, detail: { hidden: !!h } }));
            }
            if (hideBtn) {
                hideBtn.addEventListener('click', function () { setHidden(true); showBtn.focus(); });
                showBtn.addEventListener('click', function () { setHidden(false); if (playBtn) { playBtn.focus(); } else { inTo.focus(); } });
            }

            cleanups.push(function () { clearInterval(timer); });
            if (playBtn) { playBtn.addEventListener('click', function () { if (timer) { pause(); } else { play(); } }); }
            inTo.addEventListener('input', function () {
                pause();
                state.to = parseFloat(inTo.value);
                if (state.mode === 'active') { state.from = state.to; }
                if (state.mode === 'range' && state.from > state.to) { state.from = state.to; }
                changed();
            });
            if (inFrom) {
                inFrom.addEventListener('input', function () {
                    state.from = parseFloat(inFrom.value);
                    if (state.from > state.to) { state.to = state.from; }
                    changed();
                });
            }

            state.layout = function () {
                var ins = story ? story.insets() : { left: 0, bottom: 0 };
                wrap.style.left = (ins.left + 10) + 'px';
                wrap.style.bottom = (ins.bottom ? ins.bottom + 6 : 26) + 'px';
            };
            state.refresh = function () {
                var next = span();
                if (!next) { return; }
                var atMax = state.to >= sp.max;
                sp = next;
                if (atMax && state.mode === 'cumulative') { state.to = sp.max; }
                state.to = Math.max(sp.min, Math.min(sp.max, state.to));
                state.from = Math.max(sp.min, Math.min(state.to, state.from));
                render();
                scheduleApply();
            };

            if (window.ResizeObserver) { new ResizeObserver(state.layout).observe(el); }
            state.layout();
            render();
            if (T.toggle !== false && T.hidden) { setHidden(true); }

            el.__time = {
                hide: function () { setHidden(true); }, show: function () { setHidden(false); },
                get hidden() { return !!state.hidden; },
                set: function (v) { pause(); setTo(v); },
                setRange: function (a, b) { pause(); state.from = a; state.to = b; changed(); },
                play: play, pause: pause,
                get from() { return state.from; }, get to() { return state.to; }, get min() { return sp.min; }, get max() { return sp.max; }
            };
            return state;
        }

        /* Story map: menu, flying from location to location, autoplay */
        function createStory() {
            var S = cfg.story, L = S.labels || {};
            var stops = [];
            (cfg.features || []).forEach(function (f, idx) { if (!f.skip) { stops.push({ f: f, idx: idx }); } });
            if (!stops.length) { return null; }

            var firstIndex = S.overview ? -1 : 0;
            var active = null, playing = false, timer = null, hlData = null;
            var items = [];
            var allBounds = new maplibregl.LngLatBounds();
            stops.forEach(function (st) { if (st.f.t === 'marker') { allBounds.extend(st.f.c); } else { extendByCoords(allBounds, st.f.c); } });

            var root = make('div', 'publii-map-story pm-side');
            root.style.setProperty('--pm-bg', P.bg);
            root.style.setProperty('--pm-color', P.color);
            root.style.setProperty('--pm-accent', P.accent);
            root.style.setProperty('--pm-radius', P.radius + 'px');
            root.setAttribute('role', 'region');
            root.setAttribute('aria-label', S.title || L.overview || 'Story');
            ['mousedown', 'touchstart', 'dblclick', 'wheel', 'contextmenu'].forEach(function (ev) {
                root.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true });
            });

            if (S.title || S.text) {
                var head = make('div', 'pm-story-head');
                if (S.title) { head.appendChild(make('strong', 'pm-story-title', S.title)); }
                if (S.text) { head.appendChild(make('p', 'pm-story-text', S.text)); }
                root.appendChild(head);
            }

            var list = make('ol', 'pm-story-list');
            // the title is already in the menu button, so not repeated in the content
            var bodyCfg = Object.assign({}, cfg, { popup: Object.assign({}, P, { order: P.order.filter(function (b) { return b !== 'title'; }) }) });

            function addItem(index, label, stop) {
                var li = make('li', 'pm-story-item');
                var btn = make('button', 'pm-story-btn');
                btn.type = 'button';
                btn.setAttribute('aria-expanded', 'false');
                var badge = make('span', 'pm-story-num', index < 0 ? '' : String(index + 1));
                if (index < 0) { setIcon(badge, 'home'); }
                btn.appendChild(badge);
                btn.appendChild(make('span', 'pm-story-name', label));
                li.appendChild(btn);

                if (stop) {
                    var body = make('div', 'pm-story-body');
                    body.appendChild(popupContent(stop.f, bodyCfg));
                    li.appendChild(body);
                }

                btn.addEventListener('click', function () {
                    goTo(index, true);
                    if (root.classList.contains('pm-open')) { root.classList.remove('pm-open'); menuBtn.setAttribute('aria-expanded', 'false'); }
                });
                list.appendChild(li);
                items.push({ index: index, li: li, btn: btn });
            }

            if (S.overview) { addItem(-1, S.title || L.overview || 'Overview', null); }
            stops.forEach(function (st, i) { addItem(i, st.f.title || ((L.stop || 'Stop') + ' ' + (i + 1)), st); });
            root.appendChild(list);

            var bar = make('div', 'pm-story-bar');
            var prevBtn = setIcon(make('button', 'pm-story-prev'), 'prev');
            var count = make('span', 'pm-story-count', '');
            var playBtn = setIcon(make('button', 'pm-story-play'), 'play');
            playBtn.setAttribute('data-state', 'paused');
            var menuBtn = setIcon(make('button', 'pm-story-menu'), 'menu');
            var nextBtn = setIcon(make('button', 'pm-story-next'), 'next');
            [prevBtn, playBtn, menuBtn, nextBtn].forEach(function (b) { b.type = 'button'; });
            prevBtn.setAttribute('aria-label', L.prev || 'Previous');
            nextBtn.setAttribute('aria-label', L.next || 'Next');
            playBtn.setAttribute('aria-label', L.play || 'Play');
            menuBtn.setAttribute('aria-label', L.menu || 'Menu');
            menuBtn.setAttribute('aria-expanded', 'false');
            count.setAttribute('aria-live', 'polite');
            [prevBtn, count, playBtn, menuBtn, nextBtn].forEach(function (n) { if (n === playBtn && S.play === false) { return; } bar.appendChild(n); });
            root.appendChild(bar);
            el.appendChild(root);

            function layout() {
                var narrow = S.layout === 'bottom' || el.clientWidth < 620;
                root.classList.toggle('pm-bottom', narrow);
                root.classList.toggle('pm-side', !narrow);
            }
            layout();
            if (window.ResizeObserver) { new ResizeObserver(layout).observe(el); }

            function insets() {
                return root.classList.contains('pm-bottom') ? { left: 0, bottom: root.offsetHeight + 10 } : { left: root.offsetWidth + 10, bottom: 0 };
            }
            function padding(extra) { var i = insets(); return { top: extra, right: extra, bottom: extra + i.bottom, left: extra + i.left }; }

            function boundsCamera(base, b, maxZoom) {
                var sw = b.getSouthWest(), ne = b.getNorthEast();
                if (sw.lng === ne.lng && sw.lat === ne.lat) { return Object.assign(base, { center: [sw.lng, sw.lat], zoom: S.zoom, padding: padding(0) }); }
                var cam = map.cameraForBounds(b, { padding: padding(40), maxZoom: maxZoom });
                if (!cam) { var c = b.getCenter(); return Object.assign(base, { center: [c.lng, c.lat], zoom: 10, padding: padding(0) }); }
                var cc = cam.center;
                return Object.assign(base, { center: cc.lng !== undefined ? [cc.lng, cc.lat] : cc, zoom: cam.zoom });
            }

            function cameraFor(index) {
                var base = { pitch: cfg.pitch, bearing: cfg.bearing };
                if (index < 0) {
                    if (cfg.center && !cfg.fit) {
                        return Object.assign(base, { center: cfg.center, zoom: cfg.zoom !== null && cfg.zoom !== undefined ? cfg.zoom : cfg.defaults.zoom, padding: padding(0) });
                    }
                    return boundsCamera(base, allBounds, 15);
                }
                var f = stops[index].f;
                if (f.pitch !== undefined) { base.pitch = f.pitch; }
                if (f.bearing !== undefined) { base.bearing = f.bearing; }
                if (f.t === 'marker') { return Object.assign(base, { center: f.c, zoom: f.zoom !== undefined ? f.zoom : S.zoom, padding: padding(0) }); }
                var b = new maplibregl.LngLatBounds();
                extendByCoords(b, f.c);
                var cam = boundsCamera(base, b, 17);
                if (f.zoom !== undefined) { cam.zoom = f.zoom; }
                return cam;
            }

            function move(cam) {
                var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                var mode = reduce ? 'jump' : S.animation;
                var o = Object.assign({ essential: true }, cam);
                if (mode === 'jump') { map.jumpTo(o); }
                else if (mode === 'ease') { map.easeTo(Object.assign(o, { duration: Math.round(2000 / S.speed) })); }
                else { map.flyTo(Object.assign(o, { speed: S.speed, curve: 1.6 })); }
                return mode;
            }

            function highlight(f) {
                hlData = { type: 'FeatureCollection', features: [] };
                if (f && f.t !== 'marker') {
                    hlData.features.push({ type: 'Feature', properties: {}, geometry: f.t === 'polygon' ? { type: 'Polygon', coordinates: [f.c] } : { type: 'LineString', coordinates: f.c } });
                }
                if (!destroyed && map.getSource && map.getSource('pm-story-hl')) { map.getSource('pm-story-hl').setData(hlData); }
            }

            function armTimer(mode) {
                clearTimeout(timer);
                var delay = S.interval * 1000 + (mode === 'jump' ? 0 : 2200 / S.speed);
                timer = setTimeout(function () {
                    if (!playing) { return; }
                    var cur = active === null ? -1 : active;
                    goTo(cur + 1 >= stops.length ? firstIndex : cur + 1, false);
                }, delay);
            }

            cleanups.push(function () { playing = false; clearTimeout(timer); });

            function pause() {
                playing = false;
                clearTimeout(timer);
                setIcon(playBtn, 'play');
                playBtn.setAttribute('data-state', 'paused');
                playBtn.setAttribute('aria-label', L.play || 'Play');
            }
            function play() {
                playing = true;
                setIcon(playBtn, 'pause');
                playBtn.setAttribute('data-state', 'playing');
                playBtn.setAttribute('aria-label', L.pause || 'Pause');
                armTimer('fly');
            }

            function show(index) {
                active = index;
                items.forEach(function (it) {
                    var on = it.index === index;
                    it.li.classList.toggle('active', on);
                    it.btn.setAttribute('aria-expanded', on ? 'true' : 'false');
                    if (on) { it.btn.setAttribute('aria-current', 'step'); } else { it.btn.removeAttribute('aria-current'); }
                    if (on) { list.scrollTop = Math.max(0, it.li.offsetTop - list.offsetTop - 4); }
                });
                count.textContent = index < 0 ? (L.overview || 'Overview') : ((L.stop || 'Stop') + ' ' + (index + 1) + ' ' + (L.of || 'of') + ' ' + stops.length);
                prevBtn.disabled = index <= firstIndex;
                nextBtn.disabled = index >= stops.length - 1;
                Object.keys(markerByIdx).forEach(function (k) { markerByIdx[k].getElement().classList.remove('publii-map-active'); });
                var cur = index >= 0 ? stops[index] : null;
                if (cur && markerByIdx[cur.idx]) { markerByIdx[cur.idx].getElement().classList.add('publii-map-active'); }
                highlight(cur ? cur.f : null);
            }

            function goTo(index, user, focus) {
                if (user) { pause(); }
                index = Math.max(firstIndex, Math.min(stops.length - 1, index));
                show(index);
                var mode = move(cameraFor(index));
                if (focus) { var it = items.filter(function (x) { return x.index === index; })[0]; if (it) { it.btn.focus(); } }
                if (playing) { armTimer(mode); }
                el.dispatchEvent(new CustomEvent('publii-map:story', { bubbles: true, detail: { index: index, feature: index >= 0 ? stops[index].f : null } }));
            }

            function step(delta, user, focus) { goTo((active === null ? -1 : active) + delta, user, focus); }

            prevBtn.addEventListener('click', function () { step(-1, true); });
            nextBtn.addEventListener('click', function () { step(1, true); });
            playBtn.addEventListener('click', function () { if (playing) { pause(); } else { play(); } });
            menuBtn.addEventListener('click', function () {
                var open = root.classList.toggle('pm-open');
                menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
            });
            root.addEventListener('keydown', function (e) {
                var k = e.key;
                if (k === 'ArrowDown' || k === 'ArrowRight') { e.preventDefault(); step(1, true, true); }
                else if (k === 'ArrowUp' || k === 'ArrowLeft') { e.preventDefault(); step(-1, true, true); }
                else if (k === 'Home') { e.preventDefault(); goTo(firstIndex, true, true); }
                else if (k === 'End') { e.preventDefault(); goTo(stops.length - 1, true, true); }
            });

            if (S.overview) {
                show(-1);
            } else {
                count.textContent = (L.stop || 'Stop') + ' – ' + stops.length;
                prevBtn.disabled = true;
            }

            return {
                insets: insets,
                api: { goTo: function (i) { goTo(i, true); }, next: function () { step(1, true); }, prev: function () { step(-1, true); }, play: play, pause: pause, count: stops.length, get index() { return active; } },
                goTo: goTo,
                onLoad: function () {
                    map.addSource('pm-story-hl', { type: 'geojson', data: hlData || { type: 'FeatureCollection', features: [] } });
                    map.addLayer({ id: 'pm-story-hl-line', type: 'line', source: 'pm-story-hl', layout: { 'line-join': 'round', 'line-cap': 'round' },
                        paint: { 'line-color': P.accent, 'line-width': cfg.look.lineWidth + 6, 'line-opacity': 0.45 } });
                },
                ready: function () { if (S.autoplay && !cfg.preview) { play(); } }
            };
        }

        /* Vector layers: lines, polygons and GeoJSON */
        function addVectorLayers(prefix, sourceId, defaultColor) {
            var colorExpr = ['coalesce', ['get', 'color'], defaultColor || cfg.look.lineColor];
            var polyMatch = ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false];
            var lineMatch = ['match', ['geometry-type'], ['LineString', 'MultiLineString', 'Polygon', 'MultiPolygon'], true, false];
            var pointMatch = ['match', ['geometry-type'], ['Point', 'MultiPoint'], true, false];

            var widthExpr = ['coalesce', ['get', 'width'], cfg.look.lineWidth];
            var lineOpacity = ['coalesce', ['get', 'opacity'], 1];
            var dashKind = ['coalesce', ['get', 'dash'], 'solid'];
            // line-dasharray cannot be data-driven, so there is one layer per line style
            var DASHES = [
                { k: 'solid', arr: null, cap: 'round' },
                { k: 'dashed', arr: [3, 2], cap: 'butt' },
                { k: 'long-dash', arr: [8, 3], cap: 'butt' },
                { k: 'dotted', arr: [0.01, 2.2], cap: 'round' },
                { k: 'dash-dot', arr: [3, 3, 0.01, 3], cap: 'round' }
            ];

            var defs = [
                { id: prefix + '-fill', type: 'fill', base: polyMatch,
                  paint: { 'fill-color': ['coalesce', ['get', 'fill'], colorExpr], 'fill-opacity': ['coalesce', ['get', 'fillopacity'], cfg.look.fillOpacity] } }
            ];
            DASHES.forEach(function (d) {
                var paint = { 'line-color': colorExpr, 'line-width': widthExpr, 'line-opacity': lineOpacity };
                if (d.arr) { paint['line-dasharray'] = d.arr; }
                defs.push({ id: prefix + '-line' + (d.k === 'solid' ? '' : '-' + d.k), type: 'line', base: ['all', lineMatch, ['==', dashKind, d.k]],
                    layout: { 'line-join': 'round', 'line-cap': d.cap }, paint: paint });
            });
            defs.push({ id: prefix + '-point', type: 'circle', base: pointMatch,
                  paint: { 'circle-color': ['coalesce', ['get', 'color'], defaultColor || cfg.look.markerColor],
                           'circle-radius': 7, 'circle-stroke-width': 2, 'circle-stroke-color': '#ffffff' } });

            defs.forEach(function (d) {
                map.addLayer({ id: d.id, type: d.type, source: sourceId, filter: ['all', d.base, ['!=', ['get', '__vis'], 0]], layout: d.layout || {}, paint: d.paint });
                bindPopup(d.id);
            });
        }

        function bindPopup(layerId) {
            map.on('click', layerId, function (e) {
                var p = (e.features && e.features[0] && e.features[0].properties) || {};
                var f = {
                    title: p.title || p.name, desc: p.desc || p.description,
                    image: p.image, images: p.images, link: p.link || p.url, fields: p.fields, linklabel: p.linklabel
                };

                if (!hasPopupContent(f, cfg)) { return; }

                makePopup(cfg).setLngLat(e.lngLat).setDOMContent(popupContent(f, cfg)).addTo(map);
            });

            map.on('mouseenter', layerId, function () { map.getCanvas().style.cursor = 'pointer'; });
            map.on('mouseleave', layerId, function () { map.getCanvas().style.cursor = ''; });
        }

        function addGeojson(src, index) {
            function ready(data) {
                if (destroyed) { return; }
                var fc = toFeatureCollection(data);
                var changed = false;

                fc.features.forEach(function (feat) {
                    feat.properties = feat.properties || {};
                    if (src.category && !feat.properties.category) { feat.properties.category = src.category; }
                    if (registerValues(propsGetter(feat.properties))) { changed = true; }
                    noteYear(feat.properties.year);
                    feat.properties.__vis = passes(propsGetter(feat.properties), feat.properties.year) ? 1 : 0;
                    if (feat.geometry && feat.geometry.coordinates) { extendByCoords(bounds, feat.geometry.coordinates); }
                });

                var id = 'pm-gj-' + index;
                map.addSource(id, { type: 'geojson', data: fc });
                geoRecs.push({ id: id, fc: fc });
                addVectorLayers(id, id, src.color);
                if (changed) { refreshFilterControl(); }
                if (time) { time.refresh(); } else if (cfg.time && cfg.time.enabled) { time = createTime(); if (time) { applyVisibility(); } }
                fit();
            }

            if (src.data) {
                ready(src.data);
            } else if (src.url) {
                fetch(src.url).then(function (r) { return r.json(); }).then(ready).catch(function () {
                    if (window.console) { console.warn('[Publii Maps] GeoJSON could not be loaded: ' + src.url); }
                });
            }
        }

        /* 3D: reliëf en gebouwen */
        function addTerrain() {
            try {
                map.addSource('pm-dem', {
                    type: 'raster-dem', encoding: 'terrarium', tileSize: 256, maxzoom: 15,
                    tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
                    attribution: 'Terrain: <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Terrain Tiles</a>'
                });
                map.setTerrain({ source: 'pm-dem', exaggeration: cfg.exaggeration || 1.3 });
            } catch (e) {
                if (window.console) { console.warn('[Publii Maps] terrain could not be added', e); }
            }
        }

        function addBuildings() {
            var layers = (map.getStyle() || {}).layers || [];
            var source = null;
            var firstSymbol;

            layers.forEach(function (l) {
                if (!source && l['source-layer'] === 'building' && l.source) { source = l.source; }
                if (!firstSymbol && l.type === 'symbol') { firstSymbol = l.id; }
            });

            if (!source) {
                if (window.console) { console.warn('[Publii Maps] 3D buildings need a vector map style (e.g. OpenFreeMap or CARTO).'); }
                return;
            }

            try {
                map.addLayer({
                    id: 'pm-3d-buildings', type: 'fill-extrusion', source: source, 'source-layer': 'building', minzoom: 14,
                    paint: {
                        'fill-extrusion-color': '#d9d4cb',
                        'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8],
                        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
                        'fill-extrusion-opacity': 0.85
                    }
                }, firstSymbol);
            } catch (e) {
                if (window.console) { console.warn('[Publii Maps] 3D buildings could not be added', e); }
            }
        }

        map.on('load', function () {
            if (vectors.features.length) {
                map.addSource('pm-features', { type: 'geojson', data: vectors });
                addVectorLayers('pm-features', 'pm-features');
            }

            (cfg.geojson || []).forEach(addGeojson);

            if (cfg.terrain) { addTerrain(); }
            if (cfg.buildings3d) { addBuildings(); }
            if (story) { story.onLoad(); }

            fit();
            applyVisibility();

            if (story) { story.ready(); }

            var record = { map: map, element: el, config: cfg };

            if (!cfg.preview) { registry.maps.push(record); }

            registry.callbacks.forEach(function (fn) { if (!cfg.preview) { fn(map, el, cfg); } });
            el.dispatchEvent(new CustomEvent('publii-map:ready', { bubbles: true, detail: record }));
        });

        // Position early; with markers only the style is sometimes ready later.
        fit();

        return map;
    }

    function addControls(map, el, cfg, rotates) {
        var c = cfg.controls || {};

        try {
            if (c.zoom) {
                map.addControl(new maplibregl.NavigationControl({ showCompass: !!rotates, visualizePitch: true }), 'top-right');
            }
            if (c.fullscreen && maplibregl.FullscreenControl) {
                map.addControl(new maplibregl.FullscreenControl({ container: el }), 'top-right');
            }
            if (c.geolocate) {
                map.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: false }), 'top-right');
            }
            if (c.scale) {
                map.addControl(new maplibregl.ScaleControl({ maxWidth: 100, unit: 'metric' }), 'bottom-left');
            }
        } catch (e) {
            if (window.console) { console.warn('[Publii Maps] controls could not be added', e); }
        }
    }

    /* Filters as dropdowns: one compact button per field, values in a checkbox list that opens below it */
    function FilterDropdownControl(onSet, allLabel) {
        this._onSet = onSet;
        this._all = allLabel;
        this._sections = [];
        this._hidden = {};      // key -> { value: true }
        this._open = null;
        this._parts = {};
    }

    FilterDropdownControl.prototype.onAdd = function () {
        var self = this;
        this._container = make('div', 'maplibregl-ctrl publii-map-filters');
        this._container.style.display = 'none';
        this._outside = function (e) { if (self._open && !self._container.contains(e.target)) { self._close(); } };
        this._esc = function (e) { if (e.key === 'Escape' && self._open) { var k = self._open; self._close(); if (self._parts[k]) { self._parts[k].btn.focus(); } } };
        document.addEventListener('click', this._outside);
        document.addEventListener('keydown', this._esc);
        this.update(this._sections);
        return this._container;
    };

    FilterDropdownControl.prototype.onRemove = function () {
        document.removeEventListener('click', this._outside);
        document.removeEventListener('keydown', this._esc);
        if (this._container && this._container.parentNode) { this._container.parentNode.removeChild(this._container); }
    };

    FilterDropdownControl.prototype._close = function () {
        var k = this._open;
        this._open = null;
        if (k && this._parts[k]) { this._parts[k].list.hidden = true; this._parts[k].btn.setAttribute('aria-expanded', 'false'); }
    };

    FilterDropdownControl.prototype._summary = function (sec) {
        var hidden = this._hidden[sec.key] || {};
        var off = sec.values.filter(function (v) { return hidden[v]; }).length;
        var text = off === 0 ? this._all : (off === sec.values.length ? '–' : (sec.values.length - off) + ' / ' + sec.values.length);
        return sec.label + ': ' + text;
    };

    FilterDropdownControl.prototype.update = function (sections) {
        var self = this;
        this._sections = sections;

        if (!this._container) { return; }

        var shown = sections.filter(function (sec) { return sec.values.length >= 2; });
        this._container.style.display = shown.length ? '' : 'none';
        this._container.innerHTML = '';
        this._parts = {};

        shown.forEach(function (sec) {
            var hidden = self._hidden[sec.key] = self._hidden[sec.key] || {};
            var wrap = make('div', 'pm-fd');
            var btn = make('button', 'pm-fd-btn', self._summary(sec));
            btn.type = 'button';
            btn.setAttribute('aria-haspopup', 'true');
            btn.setAttribute('aria-expanded', self._open === sec.key ? 'true' : 'false');
            var list = make('div', 'pm-fd-list');
            list.hidden = self._open !== sec.key;
            list.setAttribute('role', 'group');
            list.setAttribute('aria-label', sec.label);

            var boxes = [];
            var allLabel = make('label', 'pm-fd-item pm-fd-all');
            var allBox = make('input');
            allBox.type = 'checkbox';
            allLabel.appendChild(allBox);
            allLabel.appendChild(document.createTextNode(' ' + self._all));
            list.appendChild(allLabel);

            function sync() {
                var off = sec.values.filter(function (v) { return hidden[v]; }).length;
                allBox.checked = off === 0;
                allBox.indeterminate = off > 0 && off < sec.values.length;
                boxes.forEach(function (b) { b.box.checked = !hidden[b.value]; });
                btn.textContent = self._summary(sec);
            }

            sec.values.forEach(function (value) {
                var label = make('label', 'pm-fd-item');
                var box = make('input');
                box.type = 'checkbox';
                box.addEventListener('change', function () {
                    if (box.checked) { delete hidden[value]; } else { hidden[value] = true; }
                    sync();
                    self._onSet(sec.key, Object.assign({}, hidden));
                });
                label.appendChild(box);
                label.appendChild(document.createTextNode(' ' + value));
                list.appendChild(label);
                boxes.push({ value: value, box: box });
            });

            allBox.addEventListener('change', function () {
                sec.values.forEach(function (v) { if (allBox.checked) { delete hidden[v]; } else { hidden[v] = true; } });
                sync();
                self._onSet(sec.key, Object.assign({}, hidden));
            });

            btn.addEventListener('click', function (e) {
                e.stopPropagation();
                var open = list.hidden;
                self._close();
                if (open) { list.hidden = false; btn.setAttribute('aria-expanded', 'true'); self._open = sec.key; }
            });

            wrap.appendChild(btn);
            wrap.appendChild(list);
            self._container.appendChild(wrap);
            self._parts[sec.key] = { btn: btn, list: list };
            sync();
        });
    };

    /* Filter (category and chosen fields) as a MapLibre control, checkbox panel */
    function FilterControl(label, onToggle) {
        this._label = label;
        this._onToggle = onToggle;
        this._sections = [];
        this._state = {};
    }

    FilterControl.prototype.onAdd = function () {
        var self = this;
        this._container = make('div', 'maplibregl-ctrl publii-map-cats');
        this._button = make('button', 'publii-map-cats-toggle', this._label);
        this._button.type = 'button';
        this._button.setAttribute('aria-expanded', 'false');
        this._list = make('div', 'publii-map-cats-list');
        this._list.hidden = true;

        this._button.addEventListener('click', function () {
            var open = self._list.hidden;
            self._list.hidden = !open;
            self._button.setAttribute('aria-expanded', open ? 'true' : 'false');
        });

        this._container.appendChild(this._button);
        this._container.appendChild(this._list);
        this._container.style.display = 'none';
        this.update(this._sections);

        return this._container;
    };

    FilterControl.prototype.onRemove = function () {
        if (this._container && this._container.parentNode) { this._container.parentNode.removeChild(this._container); }
    };

    FilterControl.prototype.update = function (sections) {
        var self = this;
        this._sections = sections;

        if (!this._container) { return; }

        var shown = sections.filter(function (sec) { return sec.values.length >= 2; });
        var headings = shown.length > 1 || (shown.length === 1 && shown[0].key !== 'category');

        this._container.style.display = shown.length ? '' : 'none';
        this._list.innerHTML = '';

        shown.forEach(function (sec) {
            if (headings) { self._list.appendChild(make('div', 'publii-map-cats-heading', sec.label)); }

            sec.values.forEach(function (value) {
                var id = sec.key + '\u0000' + value;
                var label = make('label', 'publii-map-cats-item');
                var box = make('input');
                box.type = 'checkbox';
                box.checked = self._state[id] !== false;
                box.addEventListener('change', function () {
                    self._state[id] = box.checked;
                    self._onToggle(sec.key, value, box.checked);
                });
                label.appendChild(box);
                label.appendChild(document.createTextNode(' ' + value));
                self._list.appendChild(label);
            });
        });
    };

    /* ------------------------------------------------------------------ */
    function boot() {
        Array.prototype.forEach.call(document.querySelectorAll('.publii-map'), setup);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
