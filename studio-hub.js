/* ============================================================
   101 MATİK — DEV STUDIO HUB RUNTIME CLIENT (studio-hub.js)
   Hub: https://studio.msafakkus.workers.dev | Project: okey-101
   Integrates: /sdk/tracker.js, Handshake, Remote Config, Events & Feedback
   ============================================================ */

(function (global) {
    'use strict';

    const env = global.__STUDIO_HUB_ENV__ || {};
    const BASE_URL = (env.baseUrl || 'https://studio.msafakkus.workers.dev').replace(/\/+$/, '');
    const PROJECT_SLUG = env.projectSlug || 'okey-101';
    const PACKAGE_ID = env.packageId || 'com.okey101.matik';
    const APP_VERSION = (global.MobileBridge && global.MobileBridge.version) || '2.1.0';
    const VERSION_CODE = 3;

    const OFFICIAL_LINKS = {
        project_page: `${BASE_URL}/projects/${PROJECT_SLUG}`,
        privacy_policy: `${BASE_URL}/projects/${PROJECT_SLUG}/privacy-policy`,
        terms: `${BASE_URL}/projects/${PROJECT_SLUG}/terms`,
        account_deletion: `${BASE_URL}/projects/${PROJECT_SLUG}/delete-account`,
        download_hub: `${BASE_URL}/projects/${PROJECT_SLUG}/download`
    };

    const SESSION_STORAGE_KEY = 'studiohub_sid_' + PROJECT_SLUG;
    let sessionId = '';
    try {
        sessionId = sessionStorage.getItem(SESSION_STORAGE_KEY) || '';
        if (!sessionId) {
            sessionId = 'sh_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
            sessionStorage.setItem(SESSION_STORAGE_KEY, sessionId);
        }
    } catch (_) {
        sessionId = 'sh_' + Math.random().toString(36).slice(2, 10);
    }

    let projectKey = (env.projectKey || '').trim();
    let trackerLoaded = false;
    let handshakeSent = false;
    let currentActor = '';
    let remoteConfig = null;
    let featureFlags = {};
    let configListeners = [];

    function isNativeApp() {
        return !!(global.MobileBridge && global.MobileBridge.isNative);
    }

    function getPlatformName() {
        if (!global.MobileBridge) return 'web';
        const p = global.MobileBridge.platform || 'web';
        if (p.startsWith('android-capacitor') || p.startsWith('android-webview')) return 'android';
        if (p.startsWith('ios-capacitor') || p.startsWith('ios-webview')) return 'ios';
        return 'web';
    }

    function getDeviceInfo() {
        const plat = global.MobileBridge ? global.MobileBridge.platform : 'web';
        const label = global.MobileBridge ? global.MobileBridge.deviceLabel : 'Browser';
        const vp = `${window.innerWidth}x${window.innerHeight}`;
        return `${label} (${plat}, ${vp}) — ${navigator.userAgent.slice(0, 120)}`;
    }

    function apiUrl(path) {
        return `${BASE_URL}/api/v1/projects/${encodeURIComponent(PROJECT_SLUG)}${path}`;
    }

    function buildHeaders(includeJson) {
        const h = {};
        if (includeJson) h['Content-Type'] = 'application/json';
        if (projectKey) h['X-Project-Key'] = projectKey;
        return h;
    }

    function loadOfficialTrackerSdk() {
        if (trackerLoaded || !projectKey) return;
        trackerLoaded = true;
        const s = document.createElement('script');
        s.async = true;
        s.src = `${BASE_URL}/sdk/tracker.js`;
        s.setAttribute('data-project', PROJECT_SLUG);
        s.setAttribute('data-key', projectKey);
        s.setAttribute('data-endpoint', BASE_URL);
        s.setAttribute('data-version', APP_VERSION);
        document.head.appendChild(s);
    }

    async function sendHandshake(force) {
        if (!projectKey) return { ok: false, skipped: true, reason: 'missing_project_key' };
        if (handshakeSent && !force) return { ok: true, cached: true };
        handshakeSent = true;
        try {
            const res = await fetch(apiUrl('/handshake'), {
                method: 'POST',
                headers: buildHeaders(true),
                body: JSON.stringify({
                    platform: getPlatformName(),
                    package_id: PACKAGE_ID,
                    app_version: APP_VERSION,
                    version_code: VERSION_CODE,
                    device_info: getDeviceInfo(),
                    sdk: 'studio-hub-web/1.0'
                })
            });
            const data = await res.json().catch(() => ({}));
            return { ok: res.ok, status: res.status, data };
        } catch (err) {
            handshakeSent = false;
            return { ok: false, error: err && err.message ? err.message : 'network_error' };
        }
    }

    async function fetchRemoteConfig() {
        try {
            const res = await fetch(apiUrl(`/config?version_code=${encodeURIComponent(String(VERSION_CODE))}`), {
                method: 'GET',
                headers: buildHeaders(false)
            });
            if (!res.ok) return null;
            const data = await res.json();
            remoteConfig = data;
            featureFlags = (data && data.feature_flags) || {};
            configListeners.forEach((fn) => {
                try { fn(data); } catch (_) {}
            });
            return data;
        } catch (_) {
            return null;
        }
    }

    function sendEvent(eventType, extra) {
        if (!projectKey) return;
        // Delegate standard events to official window.StudioHub if already loaded
        if (global.StudioHub && eventType === 'custom_event') {
            global.StudioHub.track(extra && extra.event_name, extra && extra.metadata);
            return;
        }
        const payload = Object.assign({
            source: isNativeApp() ? 'mobile_sdk' : 'web_sdk',
            event_type: eventType,
            session_id: sessionId,
            actor_label: currentActor,
            path_or_screen: window.location.pathname + window.location.search,
            app_version: APP_VERSION,
            version_code: VERSION_CODE,
            package_id: PACKAGE_ID,
            referrer: document.referrer || ''
        }, extra || {});

        try {
            fetch(apiUrl('/events'), {
                method: 'POST',
                keepalive: true,
                headers: buildHeaders(true),
                body: JSON.stringify(payload)
            }).catch(() => {});
        } catch (_) {}
    }

    function bindLifecycleAndErrorHooks() {
        // If official tracker.js is not loaded (e.g. key injected later), capture session & crashes cleanly
        window.addEventListener('error', (evt) => {
            if (trackerLoaded && !isNativeApp()) return; // tracker.js already sends web_error on web
            sendEvent(isNativeApp() ? 'app_crash' : 'web_error', {
                event_name: isNativeApp() ? 'app_crash' : 'window_error',
                error_message: (evt && evt.message) || 'Uncaught Error',
                error_stack: `${(evt && evt.filename) || ''}:${(evt && evt.lineno) || 0}:${(evt && evt.colno) || 0}`
            });
        });

        window.addEventListener('unhandledrejection', (evt) => {
            if (trackerLoaded && !isNativeApp()) return;
            const reason = evt && evt.reason;
            sendEvent(isNativeApp() ? 'app_crash' : 'web_error', {
                event_name: 'unhandled_rejection',
                error_message: reason && reason.message ? reason.message : String(reason || 'Promise rejected'),
                error_stack: reason && reason.stack ? String(reason.stack).slice(0, 4000) : ''
            });
        });

        window.addEventListener('pagehide', () => {
            if (!trackerLoaded) {
                sendEvent('session_end', { event_name: 'pagehide' });
            }
        });
    }

    const StudioHubClient = {
        BASE_URL,
        PROJECT_SLUG,
        PACKAGE_ID,
        APP_VERSION,
        VERSION_CODE,
        links: OFFICIAL_LINKS,

        getConfig() {
            return remoteConfig;
        },

        getLinks() {
            return (remoteConfig && remoteConfig.links) ? Object.assign({}, OFFICIAL_LINKS, remoteConfig.links) : OFFICIAL_LINKS;
        },

        isFlagEnabled(flagName, defaultValue) {
            if (Object.prototype.hasOwnProperty.call(featureFlags, flagName)) {
                return Boolean(featureFlags[flagName]);
            }
            return defaultValue === undefined ? true : Boolean(defaultValue);
        },

        onConfig(listener) {
            if (typeof listener !== 'function') return;
            configListeners.push(listener);
            if (remoteConfig) {
                try { listener(remoteConfig); } catch (_) {}
            }
        },

        configureKey(newKey) {
            const cleaned = String(newKey || '').trim();
            if (!cleaned || cleaned === projectKey) return;
            projectKey = cleaned;
            loadOfficialTrackerSdk();
            sendHandshake(false);
        },

        init() {
            bindLifecycleAndErrorHooks();
            if (projectKey) {
                loadOfficialTrackerSdk();
                sendHandshake(false);
            }
            fetchRemoteConfig();
        },

        handshake: sendHandshake,
        fetchConfig: fetchRemoteConfig,

        login(actorLabel, meta) {
            currentActor = String(actorLabel || '').trim();
            if (global.StudioHub && typeof global.StudioHub.login === 'function') {
                global.StudioHub.login(currentActor, meta || {});
            } else {
                sendEvent('auth_login', { event_name: 'user_login', actor_label: currentActor, metadata: meta || {} });
            }
        },

        logout(actorLabel, meta) {
            const label = String(actorLabel || currentActor || '').trim();
            if (global.StudioHub && typeof global.StudioHub.logout === 'function') {
                global.StudioHub.logout(label, meta || {});
            } else {
                sendEvent('auth_logout', { event_name: 'user_logout', actor_label: label, metadata: meta || {} });
            }
            currentActor = '';
        },

        track(eventName, meta) {
            if (global.StudioHub && typeof global.StudioHub.track === 'function') {
                global.StudioHub.track(eventName, meta || {});
            } else {
                sendEvent('custom_event', { event_name: String(eventName || 'custom'), metadata: meta || {} });
            }
        },

        reportError(err, meta) {
            const type = isNativeApp() ? 'app_crash' : 'web_error';
            sendEvent(type, {
                event_name: 'manual_error',
                error_message: err && err.message ? err.message : String(err),
                error_stack: err && err.stack ? String(err.stack).slice(0, 4000) : '',
                metadata: meta || {}
            });
        },

        async sendFeedback({ submission_type, contact_email, message }) {
            const payload = {
                submission_type: submission_type === 'bug_report' ? 'bug_report' : 'feedback',
                contact_email: String(contact_email || '').trim(),
                message: String(message || '').trim(),
                app_version: APP_VERSION,
                device_info: getDeviceInfo()
            };
            const res = await fetch(apiUrl('/feedback'), {
                method: 'POST',
                headers: buildHeaders(true),
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => ({}));
            return { ok: res.ok, status: res.status, data };
        }
    };

    global.StudioHubClient = StudioHubClient;
})(window);
