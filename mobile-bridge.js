/* ============================================================
   101 MATİK — MOBILE & NATIVE BRIDGE LAYER
   Supports: Web (PWA), Capacitor (Android/iOS), Native WebViews
   ============================================================ */

(function (global) {
    'use strict';

    const APP_VERSION = '2.1.0';
    let wakeLockSentinel = null;

    function detectPlatform() {
        const ua = navigator.userAgent || '';
        const cap = global.Capacitor;
        if (cap && typeof cap.getPlatform === 'function') {
            const p = cap.getPlatform();
            if (p === 'android' || p === 'ios') return p + '-capacitor';
        }
        if (global.AndroidBridge || /; wv\)/i.test(ua)) return 'android-webview';
        if (global.webkit && global.webkit.messageHandlers && global.webkit.messageHandlers.okeyBridge) {
            return 'ios-webview';
        }
        if (/Android/i.test(ua)) return 'android-web';
        if (/iPhone|iPad|iPod/i.test(ua)) return 'ios-web';
        return 'desktop-web';
    }

    function getDeviceLabel() {
        const ua = navigator.userAgent || '';
        if (/Android/i.test(ua)) return 'Android';
        if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS';
        if (/Windows/i.test(ua)) return 'Windows';
        if (/Mac/i.test(ua)) return 'macOS';
        if (/Linux/i.test(ua)) return 'Linux';
        return 'Cihaz';
    }

    function compareVersions(v1, v2) {
        const a = String(v1 || '0.0.0').split('.').map(n => parseInt(n, 10) || 0);
        const b = String(v2 || '0.0.0').split('.').map(n => parseInt(n, 10) || 0);
        const len = Math.max(a.length, b.length);
        for (let i = 0; i < len; i++) {
            const x = a[i] || 0;
            const y = b[i] || 0;
            if (x > y) return 1;
            if (x < y) return -1;
        }
        return 0;
    }

    const platform = detectPlatform();
    const isNativeApp = platform.includes('capacitor') || platform.includes('webview');

    function postNativeMessage(action, payload) {
        try {
            if (global.AndroidBridge && typeof global.AndroidBridge.postMessage === 'function') {
                global.AndroidBridge.postMessage(JSON.stringify({ action, payload }));
                return true;
            }
            if (global.webkit && global.webkit.messageHandlers && global.webkit.messageHandlers.okeyBridge) {
                global.webkit.messageHandlers.okeyBridge.postMessage({ action, payload });
                return true;
            }
        } catch (err) {
            console.warn('[MobileBridge] Native message failed:', err);
        }
        return false;
    }

    const MobileBridge = {
        version: APP_VERSION,
        platform: platform,
        isNative: isNativeApp,
        deviceLabel: getDeviceLabel(),

        init() {
            document.documentElement.dataset.platform = platform;
            if (isNativeApp) {
                document.documentElement.classList.add('is-native-app');
            }
            this.setupBackButton();
            this.setupVisibilityWakeLock();
        },

        haptic(style) {
            try {
                const capPlugins = global.Capacitor && global.Capacitor.Plugins;
                if (capPlugins && capPlugins.Haptics) {
                    capPlugins.Haptics.impact({ style: style === 'heavy' ? 'HEAVY' : 'LIGHT' }).catch(() => {});
                    return;
                }
                if (navigator.vibrate) {
                    navigator.vibrate(style === 'heavy' ? 28 : 12);
                }
            } catch (_) {}
        },

        async share({ title, text, url }) {
            try {
                const capPlugins = global.Capacitor && global.Capacitor.Plugins;
                if (capPlugins && capPlugins.Share) {
                    await capPlugins.Share.share({ title, text, url });
                    return true;
                }
                if (navigator.share) {
                    await navigator.share({ title, text, url });
                    return true;
                }
            } catch (err) {
                if (err && err.name === 'AbortError') return true;
            }
            return false;
        },

        async requestWakeLock() {
            if (!('wakeLock' in navigator)) return false;
            try {
                if (!wakeLockSentinel) {
                    wakeLockSentinel = await navigator.wakeLock.request('screen');
                    wakeLockSentinel.addEventListener('release', () => {
                        wakeLockSentinel = null;
                    });
                }
                return true;
            } catch (_) {
                return false;
            }
        },

        async releaseWakeLock() {
            try {
                if (wakeLockSentinel) {
                    await wakeLockSentinel.release();
                    wakeLockSentinel = null;
                }
            } catch (_) {}
        },

        setupVisibilityWakeLock() {
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'visible' && document.body.dataset.inGame === '1') {
                    this.requestWakeLock();
                }
            });
        },

        setupBackButton() {
            const capPlugins = global.Capacitor && global.Capacitor.Plugins;
            if (capPlugins && capPlugins.App && typeof capPlugins.App.addListener === 'function') {
                capPlugins.App.addListener('backButton', () => {
                    if (typeof global.handleHardwareBack === 'function') {
                        global.handleHardwareBack();
                    }
                });
            }
        },

        checkForceUpdate(mobileConfig) {
            if (!mobileConfig || !mobileConfig.minVersion) return { required: false };
            const outdated = compareVersions(APP_VERSION, mobileConfig.minVersion) < 0;
            const storeUrl = /iPhone|iPad|iPod/i.test(navigator.userAgent)
                ? (mobileConfig.iosStoreUrl || '')
                : (mobileConfig.androidStoreUrl || mobileConfig.apkUrl || '');
            return {
                required: outdated && !!mobileConfig.forceUpdate,
                hasUpdate: outdated,
                latestVersion: mobileConfig.latestVersion || mobileConfig.minVersion,
                storeUrl: storeUrl,
                message: mobileConfig.updateMessage || 'Yeni bir sürüm mevcut. Daha iyi deneyim için uygulamayı güncelleyin.'
            };
        },

        ads: {
            config: null,
            initPromise: null,
            bannerVisible: false,
            configure(admobConfig) {
                this.config = admobConfig || null;
                if (!isNativeApp || !admobConfig) return;

                const capPlugins = global.Capacitor && global.Capacitor.Plugins;
                if (capPlugins && capPlugins.AdMob && typeof capPlugins.AdMob.initialize === 'function' && !this.initPromise) {
                    this.initPromise = capPlugins.AdMob.initialize({
                        initializeForTesting: !!admobConfig.testMode
                    }).catch(() => {});
                }
                postNativeMessage('admob:configure', admobConfig);
            },
            async ensureInitialized() {
                if (this.initPromise) {
                    try { await this.initPromise; } catch (_) {}
                    return;
                }
                const capPlugins = global.Capacitor && global.Capacitor.Plugins;
                if (capPlugins && capPlugins.AdMob && typeof capPlugins.AdMob.initialize === 'function') {
                    this.initPromise = capPlugins.AdMob.initialize({
                        initializeForTesting: !!(this.config && this.config.testMode)
                    }).catch(() => {});
                    try { await this.initPromise; } catch (_) {}
                }
            },
            async showBanner(position) {
                if (!isNativeApp || !this.config || !this.config.enabled) return false;
                if (this.bannerVisible) return true;
                const capPlugins = global.Capacitor && global.Capacitor.Plugins;
                const isIos = platform.startsWith('ios');
                const adId = isIos ? this.config.iosBannerId : this.config.androidBannerId;
                if (!adId) return false;

                if (capPlugins && capPlugins.AdMob) {
                    await this.ensureInitialized();
                    this.bannerVisible = true;
                    document.body.classList.add('admob-banner-active');
                    capPlugins.AdMob.showBanner({
                        adId: adId,
                        adSize: 'ADAPTIVE_BANNER',
                        position: position === 'top' ? 'TOP_CENTER' : 'BOTTOM_CENTER',
                        margin: 0,
                        isTesting: !!this.config.testMode
                    }).catch(() => {
                        this.bannerVisible = false;
                        document.body.classList.remove('admob-banner-active');
                    });
                    return true;
                }
                this.bannerVisible = true;
                document.body.classList.add('admob-banner-active');
                return postNativeMessage('admob:showBanner', { adId, position: position || 'bottom' });
            },
            hideBanner() {
                if (!isNativeApp) return false;
                this.bannerVisible = false;
                document.body.classList.remove('admob-banner-active');
                const capPlugins = global.Capacitor && global.Capacitor.Plugins;
                if (capPlugins && capPlugins.AdMob) {
                    capPlugins.AdMob.hideBanner().catch(() => {});
                    return true;
                }
                return postNativeMessage('admob:hideBanner', {});
            },
            async showInterstitial() {
                if (!isNativeApp || !this.config || !this.config.enabled) return false;
                const capPlugins = global.Capacitor && global.Capacitor.Plugins;
                const isIos = platform.startsWith('ios');
                const adId = isIos ? this.config.iosInterstitialId : this.config.androidInterstitialId;
                if (!adId) return false;

                if (capPlugins && capPlugins.AdMob) {
                    await this.ensureInitialized();
                    capPlugins.AdMob.prepareInterstitial({
                        adId: adId,
                        isTesting: !!this.config.testMode
                    }).then(() => capPlugins.AdMob.showInterstitial()).catch(() => {});
                    return true;
                }
                return postNativeMessage('admob:showInterstitial', { adId });
            },
            async showRewarded() {
                if (!isNativeApp || !this.config || !this.config.enabled) return false;
                const capPlugins = global.Capacitor && global.Capacitor.Plugins;
                const isIos = platform.startsWith('ios');
                const adId = isIos ? this.config.iosRewardedId : this.config.androidRewardedId;
                if (!adId) return false;

                if (capPlugins && capPlugins.AdMob) {
                    await this.ensureInitialized();
                    capPlugins.AdMob.prepareRewardVideoAd({
                        adId: adId,
                        isTesting: !!this.config.testMode
                    }).then(() => capPlugins.AdMob.showRewardVideoAd()).catch(() => {});
                    return true;
                }
                return postNativeMessage('admob:showRewarded', { adId });
            }
        }
    };

    global.MobileBridge = MobileBridge;
})(window);
