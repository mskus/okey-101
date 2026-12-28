/* ============================================================
   101 MATİK — MONETIZATION & AD MANAGER
   Supports: Google AdSense, Direct Sponsors, Custom HTML, AdMob
   ============================================================ */

(function (global) {
    'use strict';

    const CONSENT_KEY = 'okey_cookie_consent_v1';
    let monetizationConfig = null;
    let adsenseScriptLoaded = false;
    let roundCounterSinceInterstitial = 0;

    function escapeAttr(str) {
        if (str == null) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function isSafeUrl(url) {
        if (!url) return false;
        try {
            const parsed = new URL(url, window.location.href);
            return parsed.protocol === 'https:' || parsed.protocol === 'http:';
        } catch (_) {
            return false;
        }
    }

    function getConsent() {
        return localStorage.getItem(CONSENT_KEY); // 'accepted' | 'essential' | null
    }

    function setConsent(value) {
        localStorage.setItem(CONSENT_KEY, value);
        hideConsentBanner();
        if (monetizationConfig) {
            applyConfig(monetizationConfig);
            refreshAllSlots();
        }
    }

    function ensureAdSenseScript(publisherId) {
        if (adsenseScriptLoaded || !publisherId) return;
        const cleanId = String(publisherId).trim();
        if (!/^ca-pub-\d{10,20}$/.test(cleanId)) return;

        adsenseScriptLoaded = true;
        const script = document.createElement('script');
        script.async = true;
        script.crossOrigin = 'anonymous';
        script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(cleanId)}`;
        document.head.appendChild(script);
    }

    function applyConfig(cfg) {
        monetizationConfig = cfg;

        if (global.MobileBridge && cfg && cfg.admob) {
            global.MobileBridge.ads.configure(cfg.admob);
        }

        if (!cfg || !cfg.enabled) {
            if (global.MobileBridge && global.MobileBridge.isNative) {
                global.MobileBridge.ads.hideBanner();
            }
            return;
        }

        // If native app: use AdMob only (never Web AdSense in WebView)
        if (global.MobileBridge && global.MobileBridge.isNative) {
            if (cfg.admob && cfg.admob.enabled) {
                global.MobileBridge.ads.showBanner('bottom');
            } else {
                global.MobileBridge.ads.hideBanner();
            }
            return;
        }

        // Web AdSense script injection
        if (cfg.adsense && cfg.adsense.enabled && cfg.adsense.publisherId) {
            ensureAdSenseScript(cfg.adsense.publisherId);
        }
    }

    function renderSlot(containerEl, slotKey) {
        if (!containerEl) return;
        const cfg = monetizationConfig;

        if (!cfg || !cfg.enabled) {
            containerEl.innerHTML = '';
            containerEl.hidden = true;
            return;
        }

        // Native AdMob mode hides web banner containers to avoid double ads
        if (global.MobileBridge && global.MobileBridge.isNative && cfg.admob && cfg.admob.enabled) {
            containerEl.innerHTML = '';
            containerEl.hidden = true;
            return;
        }

        const slot = cfg.slots && cfg.slots[slotKey];
        if (!slot || !slot.enabled) {
            if (cfg.showPlaceholderWhenEmpty) {
                containerEl.hidden = false;
                containerEl.innerHTML = `
                    <div class="ad-slot-placeholder">
                        <span class="ad-badge">Reklam Alanı</span>
                        <span class="ad-placeholder-text">${escapeAttr(slotKey)} — Admin panelden yapılandırılabilir</span>
                    </div>
                `;
            } else {
                containerEl.innerHTML = '';
                containerEl.hidden = true;
            }
            return;
        }

        // 1. Google AdSense Slot
        if (slot.type === 'adsense') {
            const pubId = cfg.adsense && cfg.adsense.publisherId ? String(cfg.adsense.publisherId).trim() : '';
            const slotId = slot.adSlotId ? String(slot.adSlotId).trim() : '';
            if (!cfg.adsense || !cfg.adsense.enabled || !pubId || !slotId) {
                containerEl.innerHTML = '';
                containerEl.hidden = true;
                return;
            }

            ensureAdSenseScript(pubId);
            containerEl.hidden = false;
            const format = escapeAttr(slot.format || 'auto');
            containerEl.innerHTML = `
                <div class="ad-unit-box">
                    <span class="ad-badge">Reklam</span>
                    <ins class="adsbygoogle"
                         style="display:block"
                         data-ad-client="${escapeAttr(pubId)}"
                         data-ad-slot="${escapeAttr(slotId)}"
                         data-ad-format="${format}"
                         data-full-width-responsive="true"></ins>
                </div>
            `;
            try {
                (global.adsbygoogle = global.adsbygoogle || []).push({});
            } catch (_) {}
            if (global.Okey101API) global.Okey101API.trackAdEvent(slotKey, 'impressions');
            return;
        }

        // 2. Direct Sponsor Banner
        if (slot.type === 'sponsor') {
            const title = (slot.sponsorTitle || '').trim();
            const subtitle = (slot.sponsorSubtitle || '').trim();
            const url = isSafeUrl(slot.sponsorUrl) ? slot.sponsorUrl.trim() : '';
            const img = isSafeUrl(slot.sponsorImage) ? slot.sponsorImage.trim() : '';
            const cta = (slot.sponsorCta || 'İncele').trim();

            if (!title && !img) {
                containerEl.innerHTML = '';
                containerEl.hidden = true;
                return;
            }

            containerEl.hidden = false;
            const tag = url ? 'a' : 'div';
            const linkAttrs = url
                ? `href="${escapeAttr(url)}" target="_blank" rel="noopener noreferrer sponsored" onclick="AdManager.onSlotClick('${escapeAttr(slotKey)}')"`
                : '';

            containerEl.innerHTML = `
                <${tag} class="sponsor-card" ${linkAttrs}>
                    <span class="ad-badge">Sponsorlu</span>
                    <div class="sponsor-card-body">
                        ${img ? `<img class="sponsor-thumb" src="${escapeAttr(img)}" alt="${escapeAttr(title || 'Sponsor')}" loading="lazy">` : '<div class="sponsor-thumb sponsor-thumb--icon" aria-hidden="true">✦</div>'}
                        <div class="sponsor-copy">
                            <strong class="sponsor-title">${escapeAttr(title)}</strong>
                            ${subtitle ? `<span class="sponsor-subtitle">${escapeAttr(subtitle)}</span>` : ''}
                        </div>
                        ${url ? `<span class="sponsor-cta">${escapeAttr(cta)} →</span>` : ''}
                    </div>
                </${tag}>
            `;
            if (global.Okey101API) global.Okey101API.trackAdEvent(slotKey, 'impressions');
            return;
        }

        // 3. Custom HTML / Third-Party Ad Network (Sandboxed iframe for XSS protection)
        if (slot.type === 'custom' && slot.customHtml && slot.customHtml.trim()) {
            containerEl.hidden = false;
            containerEl.innerHTML = `
                <div class="ad-unit-box ad-unit-box--custom">
                    <span class="ad-badge">Reklam</span>
                    <iframe class="ad-custom-frame"
                            sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
                            referrerpolicy="no-referrer"
                            loading="lazy"
                            title="Reklam Alanı"
                            style="width:100%; min-height:90px; border:none; display:block;"></iframe>
                </div>
            `;
            const frame = containerEl.querySelector('.ad-custom-frame');
            if (frame) {
                frame.srcdoc = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{margin:0;display:flex;align-items:center;justify-content:center;font-family:sans-serif;overflow:hidden;}</style></head><body>${slot.customHtml}</body></html>`;
            }
            if (global.Okey101API) global.Okey101API.trackAdEvent(slotKey, 'impressions');
            return;
        }

        containerEl.innerHTML = '';
        containerEl.hidden = true;
    }

    function refreshAllSlots() {
        document.querySelectorAll('[data-ad-slot]').forEach((el) => {
            const key = el.getAttribute('data-ad-slot');
            if (key) renderSlot(el, key);
        });
    }

    function onRoundCompleted() {
        const cfg = monetizationConfig;
        if (!cfg || !cfg.enabled || !cfg.admob || !cfg.admob.enabled) return;
        const freq = Math.max(1, parseInt(cfg.admob.interstitialEveryRounds, 10) || 4);
        roundCounterSinceInterstitial += 1;
        if (roundCounterSinceInterstitial >= freq) {
            roundCounterSinceInterstitial = 0;
            if (global.MobileBridge && global.MobileBridge.isNative) {
                global.MobileBridge.ads.showInterstitial();
            }
        }
    }

    function onMatchFinished() {
        const cfg = monetizationConfig;
        if (!cfg || !cfg.enabled || !cfg.admob || !cfg.admob.enabled) return;
        roundCounterSinceInterstitial = 0;
        if (global.MobileBridge && global.MobileBridge.isNative) {
            global.MobileBridge.ads.showInterstitial();
        }
    }

    function showConsentBannerIfNeeded() {
        // Native apps use Google UMP consent via AdMob SDK instead of web cookie banner
        if (global.MobileBridge && global.MobileBridge.isNative) return;
        if (getConsent()) return;
        const banner = document.getElementById('cookie-consent-banner');
        if (banner) banner.hidden = false;
    }

    function hideConsentBanner() {
        const banner = document.getElementById('cookie-consent-banner');
        if (banner) banner.hidden = true;
    }

    global.AdManager = {
        applyConfig,
        renderSlot,
        refreshAllSlots,
        onRoundCompleted,
        onMatchFinished,
        showConsentBannerIfNeeded,
        acceptConsent() { setConsent('accepted'); },
        essentialOnlyConsent() { setConsent('essential'); },
        onSlotClick(slotKey) {
            if (global.Okey101API) global.Okey101API.trackAdEvent(slotKey, 'clicks');
        }
    };
})(window);
