/* ============================================================
   101 MATİK — SHARED API & DATA LAYER (Web + Mobile SDK)
   Firebase Realtime Database Adapter | Normalized Schemas
   ============================================================ */

(function (global) {
    'use strict';

    const FIREBASE_CONFIG = {
        databaseURL: 'https://okey-ef015-default-rtdb.europe-west1.firebasedatabase.app/'
    };

    const ROOM_MAX_AGE_MS = 12 * 60 * 60 * 1000;
    const EMPTY_ROOM_TIMEOUT_MS = 15 * 60 * 1000;
    const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    const DEFAULT_ADISYON_ITEMS = [
        { id: 'cay', name: 'Çay', icon: '🍵', price: 20, qty: 0 },
        { id: 'su', name: 'Su', icon: '💧', price: 15, qty: 0 },
        { id: 'tost', name: 'Tost', icon: '🥪', price: 75, qty: 0 },
        { id: 'kahve', name: 'Kahve', icon: '☕', price: 55, qty: 0 },
        { id: 'soda', name: 'Soda', icon: '🥤', price: 25, qty: 0 },
        { id: 'cips', name: 'Cips', icon: '🥔', price: 40, qty: 0 }
    ];

    const DEFAULT_MONETIZATION_CONFIG = {
        enabled: true,
        showPlaceholderWhenEmpty: false,
        adsense: {
            enabled: false,
            publisherId: '',
            autoAds: false
        },
        admob: {
            enabled: true,
            testMode: true,
            androidAppId: 'ca-app-pub-3940256099942544~3347511713',
            iosAppId: '',
            androidBannerId: 'ca-app-pub-3940256099942544/6300978111',
            iosBannerId: '',
            androidInterstitialId: 'ca-app-pub-3940256099942544/1033173712',
            iosInterstitialId: '',
            androidRewardedId: 'ca-app-pub-3940256099942544/5224354917',
            iosRewardedId: '',
            interstitialEveryRounds: 4
        },
        slots: {
            lobby_top: {
                enabled: false,
                type: 'adsense',
                adSlotId: '',
                format: 'auto',
                sponsorTitle: '',
                sponsorSubtitle: '',
                sponsorUrl: '',
                sponsorImage: '',
                sponsorCta: 'İncele',
                customHtml: ''
            },
            lobby_mid: {
                enabled: false,
                type: 'sponsor',
                adSlotId: '',
                format: 'horizontal',
                sponsorTitle: '',
                sponsorSubtitle: '',
                sponsorUrl: '',
                sponsorImage: '',
                sponsorCta: 'Keşfet',
                customHtml: ''
            },
            game_bottom: {
                enabled: false,
                type: 'adsense',
                adSlotId: '',
                format: 'horizontal',
                sponsorTitle: '',
                sponsorSubtitle: '',
                sponsorUrl: '',
                sponsorImage: '',
                sponsorCta: 'Detay',
                customHtml: ''
            },
            rules_mid: {
                enabled: false,
                type: 'adsense',
                adSlotId: '',
                format: 'auto',
                sponsorTitle: '',
                sponsorSubtitle: '',
                sponsorUrl: '',
                sponsorImage: '',
                sponsorCta: 'İncele',
                customHtml: ''
            }
        }
    };

    const DEFAULT_SITE_CONFIG = {
        brandName: '101 Matik',
        tagline: 'Canlı 101 Okey Skor & Masa Takip Platformu',
        maintenanceMode: false,
        maintenanceMessage: 'Kısa bir bakım çalışması yapıyoruz. Birkaç dakika içinde tekrar buradayız.',
        announcementEnabled: false,
        announcementText: '',
        announcementUrl: '',
        contactEmail: 'destek@101matik.com',
        supportUrl: ''
    };

    const DEFAULT_MOBILE_CONFIG = {
        latestVersion: '2.0.0',
        minVersion: '1.0.0',
        forceUpdate: false,
        updateMessage: 'Yeni özellikler ve hız iyileştirmeleri için uygulamayı güncelleyin.',
        showAppBanner: true,
        androidStoreUrl: '',
        iosStoreUrl: '',
        apkUrl: '101Matik.apk',
        deepLinkScheme: 'okey101://'
    };

    const DEFAULT_SEO_CONFIG = {
        siteUrl: 'https://mskus.github.io/okey-101',
        customDomain: '',
        ga4Id: '',
        googleVerify: '',
        yandexVerify: '',
        bingVerify: ''
    };

    const DEFAULT_STUDIO_HUB_CONFIG = {
        enabled: true,
        baseUrl: 'https://studio.msafakkus.workers.dev',
        projectSlug: 'okey-101',
        projectKey: ''
    };

    function deepMerge(target, source) {
        const out = Array.isArray(target) ? target.slice() : Object.assign({}, target);
        if (!source || typeof source !== 'object') return out;
        Object.keys(source).forEach((key) => {
            const val = source[key];
            if (val && typeof val === 'object' && !Array.isArray(val) && target && typeof target[key] === 'object' && !Array.isArray(target[key])) {
                out[key] = deepMerge(target[key], val);
            } else if (val !== undefined) {
                out[key] = val;
            }
        });
        return out;
    }

    function generateId() {
        return Math.random().toString(36).substring(2, 10) + Date.now().toString(36).substring(2, 6);
    }

    function generateRoomCode() {
        let code = '';
        for (let i = 0; i < 6; i++) {
            code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
        }
        return code;
    }

    function getInitialRound() {
        return {
            p0: { double: false, score: '' },
            p1: { double: false, score: '' },
            p2: { double: false, score: '' },
            p3: { double: false, score: '' },
            winner: '-1',
            winType: 'normal'
        };
    }

    function getInitialAdisyon() {
        return {
            items: JSON.parse(JSON.stringify(DEFAULT_ADISYON_ITEMS)),
            customTotal: 0
        };
    }

    function getDefaultRoomState() {
        return {
            screen: 'setup',
            mode: 'single',
            startTime: null,
            roomName: 'Masa',
            roomCode: '',
            players: ['', '', '', ''],
            totals: [0, 0, 0, 0],
            history: [],
            archives: [],
            currentRound: getInitialRound(),
            adisyon: getInitialAdisyon()
        };
    }

    function normalizeRoomState(raw) {
        const def = getDefaultRoomState();
        if (!raw || typeof raw !== 'object') return def;

        const players = Array.isArray(raw.players) ? raw.players.slice(0, 4) : ['', '', '', ''];
        while (players.length < 4) players.push('');

        const totals = Array.isArray(raw.totals) ? raw.totals.slice(0, 4).map(n => Number(n) || 0) : [0, 0, 0, 0];
        while (totals.length < 4) totals.push(0);

        const cr = raw.currentRound || {};
        const currentRound = {
            p0: { double: !!(cr.p0 && cr.p0.double), score: cr.p0 && cr.p0.score !== undefined && cr.p0.score !== null ? String(cr.p0.score) : '' },
            p1: { double: !!(cr.p1 && cr.p1.double), score: cr.p1 && cr.p1.score !== undefined && cr.p1.score !== null ? String(cr.p1.score) : '' },
            p2: { double: !!(cr.p2 && cr.p2.double), score: cr.p2 && cr.p2.score !== undefined && cr.p2.score !== null ? String(cr.p2.score) : '' },
            p3: { double: !!(cr.p3 && cr.p3.double), score: cr.p3 && cr.p3.score !== undefined && cr.p3.score !== null ? String(cr.p3.score) : '' },
            winner: cr.winner !== undefined && cr.winner !== null ? String(cr.winner) : '-1',
            winType: cr.winType || 'normal'
        };

        const adisyon = raw.adisyon && Array.isArray(raw.adisyon.items)
            ? {
                items: raw.adisyon.items.map(it => ({
                    id: it.id || generateId(),
                    name: it.name || 'Ürün',
                    icon: it.icon || '🍽️',
                    price: Number(it.price) || 0,
                    qty: Math.max(0, Number(it.qty) || 0)
                })),
                customTotal: Number(raw.adisyon.customTotal) || 0
            }
            : getInitialAdisyon();

        return {
            screen: raw.screen === 'game' ? 'game' : 'setup',
            mode: raw.mode === 'team' ? 'team' : 'single',
            startTime: raw.startTime || null,
            roomName: raw.roomName || 'Masa',
            roomCode: raw.roomCode || '',
            players: players,
            totals: totals,
            history: Array.isArray(raw.history) ? raw.history : (raw.history ? Object.values(raw.history) : []),
            archives: Array.isArray(raw.archives) ? raw.archives : (raw.archives ? Object.values(raw.archives) : []),
            currentRound: currentRound,
            adisyon: adisyon
        };
    }

    let dbInstance = null;

    function getDb() {
        if (!dbInstance) {
            if (!firebase.apps || firebase.apps.length === 0) {
                firebase.initializeApp(FIREBASE_CONFIG);
            }
            dbInstance = firebase.database();
        }
        return dbInstance;
    }

    async function sha256Hex(text) {
        if (global.crypto && global.crypto.subtle) {
            const data = new TextEncoder().encode(String(text));
            const hashBuf = await global.crypto.subtle.digest('SHA-256', data);
            return Array.from(new Uint8Array(hashBuf))
                .map(b => b.toString(16).padStart(2, '0'))
                .join('');
        }
        // Fallback deterministic hash for non-secure contexts
        let h = 2166136261;
        const str = String(text);
        for (let i = 0; i < str.length; i++) {
            h ^= str.charCodeAt(i);
            h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24);
        }
        return 'fnv_' + (h >>> 0).toString(16);
    }

    function isSafeUrl(url) {
        if (!url) return false;
        const trimmed = String(url).trim();
        if (!trimmed) return false;
        // Allow safe relative paths like "101Matik.apk"
        if (/^[a-zA-Z0-9._\-/]+$/.test(trimmed) && !trimmed.startsWith('//')) return true;
        try {
            const parsed = new URL(trimmed, window.location.href);
            return parsed.protocol === 'https:' || parsed.protocol === 'http:';
        } catch (_) {
            return false;
        }
    }

    function isRoomExpired(roomData, nowMs) {
        const now = nowMs || Date.now();
        const meta = roomData && roomData.meta;
        if (!meta) return false;
        const created = Number(meta.createdAt) || 0;
        if (created && now - created > ROOM_MAX_AGE_MS) return true;

        const onlineCount = roomData.onlineUsers ? Object.keys(roomData.onlineUsers).length : 0;
        if (onlineCount === 0) {
            const lastActive = Number(meta.lastActiveAt) || created;
            if (lastActive && now - lastActive >= EMPTY_ROOM_TIMEOUT_MS) {
                return true;
            }
        }
        return false;
    }

    const Okey101API = {
        FIREBASE_CONFIG,
        ROOM_MAX_AGE_MS,
        EMPTY_ROOM_TIMEOUT_MS,
        DEFAULT_ADISYON_ITEMS,
        DEFAULT_MONETIZATION_CONFIG,
        DEFAULT_SITE_CONFIG,
        DEFAULT_MOBILE_CONFIG,
        DEFAULT_SEO_CONFIG,
        DEFAULT_STUDIO_HUB_CONFIG,

        getDb,
        generateId,
        generateRoomCode,
        getInitialRound,
        getInitialAdisyon,
        getDefaultRoomState,
        normalizeRoomState,
        deepMerge,
        sha256Hex,
        isSafeUrl,
        isRoomExpired,

        async createRoom({ name, password, mode, createdBy }) {
            const db = getDb();
            const roomId = generateId();
            const code = generateRoomCode();
            const initialState = getDefaultRoomState();
            initialState.players[0] = createdBy || '';
            initialState.roomName = name;
            initialState.roomCode = code;
            initialState.mode = mode === 'team' ? 'team' : 'single';

            const trimmedPass = password ? String(password).trim() : '';
            const passwordHash = trimmedPass ? await sha256Hex(`room:${roomId}:${trimmedPass}`) : null;
            const now = Date.now();

            const roomData = {
                meta: {
                    name: name,
                    code: code,
                    mode: initialState.mode,
                    hasPassword: !!passwordHash,
                    passwordHash: passwordHash,
                    createdAt: now,
                    lastActiveAt: now,
                    createdBy: createdBy || 'Misafir'
                },
                state: initialState
            };

            await db.ref('lobiler/' + roomId).set(roomData);
            await db.ref('roomCodes/' + code).set({
                roomId: roomId,
                createdAt: Date.now()
            }).catch(() => {});

            return { roomId, code, roomData };
        },

        async verifyRoomPassword(roomId, plainPassword) {
            const db = getDb();
            const snap = await db.ref('lobiler/' + roomId + '/meta').once('value');
            const meta = snap.val();
            if (!meta) return false;
            const trimmed = String(plainPassword || '').trim();
            if (meta.passwordHash) {
                const candidate = await sha256Hex(`room:${roomId}:${trimmed}`);
                return candidate === meta.passwordHash;
            }
            if (meta.password) {
                return String(meta.password) === trimmed;
            }
            return true;
        },

        async resolveRoomByCodeOrId(input) {
            const db = getDb();
            const cleaned = String(input || '').trim();
            if (!cleaned) return null;

            // 1. Try 6-char uppercase code lookup
            const upper = cleaned.toUpperCase();
            if (/^[A-Z0-9]{6}$/.test(upper)) {
                const codeSnap = await db.ref('roomCodes/' + upper).once('value');
                if (codeSnap.exists() && codeSnap.val().roomId) {
                    const rid = codeSnap.val().roomId;
                    const roomSnap = await db.ref('lobiler/' + rid).once('value');
                    if (roomSnap.exists()) {
                        return { roomId: rid, data: roomSnap.val() };
                    }
                }
            }

            // 2. Direct roomId lookup
            const directSnap = await db.ref('lobiler/' + cleaned).once('value');
            if (directSnap.exists()) {
                return { roomId: cleaned, data: directSnap.val() };
            }

            // 3. Fallback scan by meta.code
            const allSnap = await db.ref('lobiler').once('value');
            const all = allSnap.val() || {};
            for (const [rid, data] of Object.entries(all)) {
                if (data && data.meta && String(data.meta.code || '').toUpperCase() === upper) {
                    return { roomId: rid, data };
                }
            }
            return null;
        },

        async deleteRoom(roomId) {
            const db = getDb();
            const snap = await db.ref('lobiler/' + roomId + '/meta/code').once('value');
            const code = snap.val();
            await db.ref('lobiler/' + roomId).remove();
            if (code) {
                await db.ref('roomCodes/' + code).remove().catch(() => {});
            }
        },

        async getAppConfig() {
            const db = getDb();
            try {
                const snap = await db.ref('config').once('value');
                const val = snap.val() || {};
                const merged = {
                    monetization: deepMerge(DEFAULT_MONETIZATION_CONFIG, val.monetization),
                    site: deepMerge(DEFAULT_SITE_CONFIG, val.site),
                    mobile: deepMerge(DEFAULT_MOBILE_CONFIG, val.mobile),
                    seo: deepMerge(DEFAULT_SEO_CONFIG, val.seo),
                    studioHub: deepMerge(DEFAULT_STUDIO_HUB_CONFIG, val.studioHub)
                };
                try {
                    localStorage.setItem('okey_cached_config', JSON.stringify(merged));
                } catch (_) {}
                return merged;
            } catch (_) {
                try {
                    const cached = JSON.parse(localStorage.getItem('okey_cached_config') || 'null');
                    if (cached) {
                        if (!cached.seo) cached.seo = deepMerge(DEFAULT_SEO_CONFIG, {});
                        if (!cached.studioHub) cached.studioHub = deepMerge(DEFAULT_STUDIO_HUB_CONFIG, {});
                        return cached;
                    }
                } catch (_) {}
                return {
                    monetization: deepMerge(DEFAULT_MONETIZATION_CONFIG, {}),
                    site: deepMerge(DEFAULT_SITE_CONFIG, {}),
                    mobile: deepMerge(DEFAULT_MOBILE_CONFIG, {}),
                    seo: deepMerge(DEFAULT_SEO_CONFIG, {}),
                    studioHub: deepMerge(DEFAULT_STUDIO_HUB_CONFIG, {})
                };
            }
        },

        subscribeAppConfig(callback) {
            const db = getDb();
            const ref = db.ref('config');
            ref.on('value', (snap) => {
                const val = snap.val() || {};
                const merged = {
                    monetization: deepMerge(DEFAULT_MONETIZATION_CONFIG, val.monetization),
                    site: deepMerge(DEFAULT_SITE_CONFIG, val.site),
                    mobile: deepMerge(DEFAULT_MOBILE_CONFIG, val.mobile),
                    seo: deepMerge(DEFAULT_SEO_CONFIG, val.seo),
                    studioHub: deepMerge(DEFAULT_STUDIO_HUB_CONFIG, val.studioHub)
                };
                try {
                    localStorage.setItem('okey_cached_config', JSON.stringify(merged));
                } catch (_) {}
                callback(merged);
            });
            return () => ref.off();
        },

        trackAdEvent(slotId, eventType) {
            if (!slotId || (eventType !== 'impressions' && eventType !== 'clicks')) return;
            try {
                const db = getDb();
                const dayKey = new Date().toISOString().slice(0, 10);
                db.ref(`analytics/ads/totals/${slotId}/${eventType}`).transaction(v => (v || 0) + 1);
                db.ref(`analytics/ads/daily/${dayKey}/${eventType}`).transaction(v => (v || 0) + 1);
            } catch (_) {}
        }
    };

    global.Okey101API = Okey101API;
})(window);
