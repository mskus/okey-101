/* ============================================================
   101 MATİK — MOBILE & NATIVE BRIDGE LAYER
   Supports: Web (PWA), Capacitor (Android/iOS), Native WebViews
   ============================================================ */

(function (global) {
    'use strict';

    const APP_VERSION = '2.2.0';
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
            bannerListenerBound: false,
            interstitialReady: false,
            interstitialLoading: false,
            lastInterstitialAt: 0,
            MIN_INTERSTITIAL_COOLDOWN_MS: 90000,

            configure(admobConfig) {
                this.config = admobConfig || null;
                if (!isNativeApp || !admobConfig) return;

                const capPlugins = global.Capacitor && global.Capacitor.Plugins;
                if (capPlugins && capPlugins.AdMob) {
                    if (!this.initPromise && typeof capPlugins.AdMob.initialize === 'function') {
                        this.initPromise = this._initWithConsent(capPlugins.AdMob, admobConfig);
                    }
                    if (!this.bannerListenerBound && typeof capPlugins.AdMob.addListener === 'function') {
                        this.bannerListenerBound = true;
                        try {
                            capPlugins.AdMob.addListener('bannerAdSizeChanged', (info) => {
                                if (info && info.height > 0) {
                                    document.body.style.setProperty('--admob-banner-h', `${Math.ceil(info.height) + 4}px`);
                                }
                            });
                            capPlugins.AdMob.addListener('interstitialAdDismissed', () => {
                                this.interstitialReady = false;
                                this.preloadInterstitial();
                            });
                            capPlugins.AdMob.addListener('interstitialAdFailedToLoad', () => {
                                this.interstitialReady = false;
                                this.interstitialLoading = false;
                            });
                        } catch (_) {}
                    }
                }
                postNativeMessage('admob:configure', admobConfig);
                if (admobConfig.enabled) {
                    this.preloadInterstitial();
                }
            },

            async _initWithConsent(admobPlugin, admobConfig) {
                try {
                    await admobPlugin.initialize({
                        initializeForTesting: !!admobConfig.testMode
                    });
                    if (typeof admobPlugin.requestConsentInfo === 'function') {
                        const info = await admobPlugin.requestConsentInfo({
                            debugGeography: admobConfig.testMode ? 1 : 0
                        }).catch(() => null);
                        if (info && info.isConsentFormAvailable && info.status === 'REQUIRED' && typeof admobPlugin.showConsentForm === 'function') {
                            await admobPlugin.showConsentForm().catch(() => {});
                        }
                    }
                } catch (_) {}
            },

            async ensureInitialized() {
                if (this.initPromise) {
                    try { await this.initPromise; } catch (_) {}
                    return;
                }
                const capPlugins = global.Capacitor && global.Capacitor.Plugins;
                if (capPlugins && capPlugins.AdMob && typeof capPlugins.AdMob.initialize === 'function') {
                    this.initPromise = this._initWithConsent(capPlugins.AdMob, this.config || { testMode: false });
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
                if (!this.bannerVisible) return true;
                this.bannerVisible = false;
                document.body.classList.remove('admob-banner-active');
                document.body.style.removeProperty('--admob-banner-h');
                const capPlugins = global.Capacitor && global.Capacitor.Plugins;
                if (capPlugins && capPlugins.AdMob) {
                    capPlugins.AdMob.hideBanner().catch(() => {});
                    return true;
                }
                return postNativeMessage('admob:hideBanner', {});
            },

            async preloadInterstitial() {
                if (!isNativeApp || !this.config || !this.config.enabled) return false;
                if (this.interstitialReady || this.interstitialLoading) return true;
                const capPlugins = global.Capacitor && global.Capacitor.Plugins;
                const isIos = platform.startsWith('ios');
                const adId = isIos ? this.config.iosInterstitialId : this.config.androidInterstitialId;
                if (!adId || !capPlugins || !capPlugins.AdMob) return false;

                this.interstitialLoading = true;
                try {
                    await this.ensureInitialized();
                    await capPlugins.AdMob.prepareInterstitial({
                        adId: adId,
                        isTesting: !!this.config.testMode
                    });
                    this.interstitialReady = true;
                } catch (_) {
                    this.interstitialReady = false;
                } finally {
                    this.interstitialLoading = false;
                }
                return this.interstitialReady;
            },

            async showInterstitial() {
                if (!isNativeApp || !this.config || !this.config.enabled) return false;
                const now = Date.now();
                if (now - this.lastInterstitialAt < this.MIN_INTERSTITIAL_COOLDOWN_MS) {
                    return false;
                }
                const capPlugins = global.Capacitor && global.Capacitor.Plugins;
                const isIos = platform.startsWith('ios');
                const adId = isIos ? this.config.iosInterstitialId : this.config.androidInterstitialId;
                if (!adId) return false;

                if (capPlugins && capPlugins.AdMob) {
                    if (!this.interstitialReady) {
                        // Preload for next natural break instead of surprising the user mid-action
                        this.preloadInterstitial();
                        return false;
                    }
                    this.interstitialReady = false;
                    this.lastInterstitialAt = now;
                    capPlugins.AdMob.showInterstitial().catch(() => {
                        this.preloadInterstitial();
                    });
                    return true;
                }
                this.lastInterstitialAt = now;
                return postNativeMessage('admob:showInterstitial', { adId });
            },

            async showRewarded() {
                if (!isNativeApp || !this.config || !this.config.enabled) return false;
                const capPlugins = global.Capacitor && global.Capacitor.Plugins;
                const isIos = platform.startsWith('ios');
                const adId = isIos ? this.config.iosRewardedId : this.config.androidRewardedId;
                if (!adId) return false;

                if (capPlugins && capPlugins.AdMob) {
                    try {
                        await this.ensureInitialized();
                        await capPlugins.AdMob.prepareRewardVideoAd({
                            adId: adId,
                            isTesting: !!this.config.testMode
                        });
                        await capPlugins.AdMob.showRewardVideoAd();
                        return true;
                    } catch (_) {
                        return false;
                    }
                }
                return postNativeMessage('admob:showRewarded', { adId });
            }
        }
    };

    global.MobileBridge = MobileBridge;
})(window);
