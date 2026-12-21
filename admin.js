/* ============================================================
   101 MATİK — ADMIN PANEL CONTROLLER
   AdSense, Direct Sponsors, AdMob, Mobile Config & Moderation
   ============================================================ */

(function (global) {
    'use strict';

    const db = Okey101API.getDb();
    const SESSION_KEY = 'okey_admin_session_v1';

    const SLOT_META = {
        lobby_top: { label: 'Lobi Üst Banner', desc: 'Lobi karşılama alanının hemen altında görünür.' },
        lobby_mid: { label: 'Lobi Alt Banner', desc: 'Aktif masalar listesinin altında görünür.' },
        game_bottom: { label: 'Oyun İçi Alt Banner', desc: 'Oyun ekranında sohbet kartının altında görünür.' },
        rules_mid: { label: 'Kurallar Rehberi İçi', desc: '101 Okey kuralları sayfasında içerik arasında görünür.' }
    };

    const $ = (sel) => document.querySelector(sel);

    function escapeHtml(str) {
        if (str == null) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function showToast(message, type) {
        const container = $('#toast-container');
        if (!container) return;
        const icons = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };
        const t = document.createElement('div');
        t.className = `toast ${type || 'info'}`;
        t.innerHTML = `<span>${icons[type] || 'ℹ️'}</span><span>${escapeHtml(message)}</span>`;
        container.appendChild(t);
        setTimeout(() => t.remove(), 3200);
    }

    let storedPasswordHash = null;
    let isAuthenticated = false;
    let activeTab = 'dashboard';
    let failedAttempts = 0;
    let lockoutUntil = 0;
    let authMode = 'password'; // 'firebase' | 'password'

    let configState = {
        monetization: Okey101API.deepMerge(Okey101API.DEFAULT_MONETIZATION_CONFIG, {}),
        site: Okey101API.deepMerge(Okey101API.DEFAULT_SITE_CONFIG, {}),
        mobile: Okey101API.deepMerge(Okey101API.DEFAULT_MOBILE_CONFIG, {})
    };

    let liveStats = {
        onlineUsers: [],
        rooms: [],
        adAnalytics: { totals: {}, daily: {} }
    };

    /* ============================================
       AUTHENTICATION
       ============================================ */
    function getSafeFirebaseAuth() {
        try {
            if (typeof firebase !== 'undefined' && typeof firebase.auth === 'function') {
                return firebase.auth();
            }
        } catch (_) {}
        return null;
    }

    async function init() {
        const isLight = localStorage.getItem('okey_theme') === 'light';
        document.body.classList.toggle('light-theme', isLight);

        // If Firebase Auth session is already active, use it directly
        const fbAuth = getSafeFirebaseAuth();
        if (fbAuth && fbAuth.currentUser) {
            isAuthenticated = true;
            startAdminSession();
            return;
        }

        try {
            const snap = await Promise.race([
                db.ref('config/adminAuth/passwordHash').once('value'),
                new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 5000))
            ]);
            storedPasswordHash = snap ? snap.val() : null;
        } catch (err) {
            if (err && err.message !== 'timeout' && fbAuth) {
                // If database.rules.json blocks reading config/adminAuth, default to Firebase Auth login
                authMode = 'firebase';
            }
        }

        const savedSession = sessionStorage.getItem(SESSION_KEY);
        if (storedPasswordHash && savedSession === storedPasswordHash) {
            isAuthenticated = true;
            startAdminSession();
        } else {
            renderAuthScreen();
        }
    }

    function setAuthMode(mode) {
        authMode = mode;
        renderAuthScreen();
    }

    function renderAuthScreen() {
        const isFirstSetup = authMode === 'password' && !storedPasswordHash;
        $('#admin-app').innerHTML = `
            <div class="admin-auth-shell">
                <div class="admin-auth-card">
                    <div class="admin-auth-brand">
                        <img src="logo.png" alt="101 Matik">
                        <div>
                            <h1 style="font-size:19px; font-weight:800;">101 Matik Admin</h1>
                            <p style="font-size:12px; color:var(--text-muted);">${authMode === 'firebase' ? 'Firebase Auth (Önerilen Güvenli Giriş)' : (isFirstSetup ? 'İlk kurulum — yönetici şifresi belirleyin' : 'Yönetici girişi')}</p>
                        </div>
                    </div>

                    <div class="segmented" style="margin-bottom:14px;">
                        <button type="button" class="segmented-btn ${authMode === 'password' ? 'active' : ''}" onclick="setAuthMode('password')">Hızlı Şifre</button>
                        <button type="button" class="segmented-btn ${authMode === 'firebase' ? 'active' : ''}" onclick="setAuthMode('firebase')">Firebase Auth</button>
                    </div>

                    ${authMode === 'firebase' ? `
                        <p class="modal-desc" style="margin-bottom:12px;">
                            <code>database.rules.json</code> aktif edildiğinde ve <code>api-client.js</code> içine Firebase <code>apiKey</code> eklendiğinde Email/Şifre ile giriş yapın.
                        </p>
                        <div class="form-stack">
                            <input type="text" id="admin-fb-email" placeholder="Admin E-posta" autocomplete="username" onkeydown="if(event.key==='Enter')submitFirebaseLogin()">
                            <input type="password" id="admin-fb-pass" placeholder="Şifre" autocomplete="current-password" onkeydown="if(event.key==='Enter')submitFirebaseLogin()">
                            <button type="button" class="btn-primary btn-block" onclick="submitFirebaseLogin()">Güvenli Giriş Yap</button>
                            <a href="index.html" class="btn-outline btn-block btn-link">← Siteye Dön</a>
                        </div>
                    ` : isFirstSetup ? `
                        <p class="modal-desc" style="margin-bottom:14px;">
                            Henüz bir yönetici şifresi tanımlanmamış. En az 8 karakterli güçlü bir şifre oluşturun.
                        </p>
                        <div class="form-stack">
                            <input type="password" id="admin-pass-1" placeholder="Yeni yönetici şifresi (min 8 karakter)" onkeydown="if(event.key==='Enter')submitFirstSetup()">
                            <input type="password" id="admin-pass-2" placeholder="Şifreyi tekrar girin" onkeydown="if(event.key==='Enter')submitFirstSetup()">
                            <button type="button" class="btn-primary btn-block" onclick="submitFirstSetup()">Şifreyi Kaydet ve Giriş Yap</button>
                            <a href="index.html" class="btn-outline btn-block btn-link">← Siteye Dön</a>
                        </div>
                    ` : `
                        <div class="form-stack">
                            <input type="password" id="admin-login-pass" placeholder="Yönetici şifresi" onkeydown="if(event.key==='Enter')submitAdminLogin()">
                            <button type="button" class="btn-primary btn-block" onclick="submitAdminLogin()">Giriş Yap</button>
                            <a href="index.html" class="btn-outline btn-block btn-link">← Siteye Dön</a>
                        </div>
                    `}
                </div>
            </div>
        `;
    }

    function checkLockout() {
        const now = Date.now();
        if (now < lockoutUntil) {
            const secs = Math.ceil((lockoutUntil - now) / 1000);
            showToast(`Çok fazla hatalı deneme. ${secs} saniye bekleyin.`, 'error');
            return true;
        }
        return false;
    }

    function recordFailedAttempt() {
        failedAttempts += 1;
        if (failedAttempts >= 5) {
            lockoutUntil = Date.now() + 60000;
            failedAttempts = 0;
            showToast('5 hatalı deneme! Giriş 60 saniye kilitlendi.', 'error');
        } else {
            showToast(`Hatalı şifre! (${failedAttempts}/5)`, 'error');
        }
    }

    async function submitFirebaseLogin() {
        if (checkLockout()) return;
        const fbAuth = getSafeFirebaseAuth();
        if (!fbAuth) {
            showToast('Firebase Auth için api-client.js dosyasına Firebase apiKey eklenmelidir.', 'error');
            return;
        }
        const email = ($('#admin-fb-email').value || '').trim();
        const pass = ($('#admin-fb-pass').value || '').trim();
        if (!email || !pass) {
            showToast('E-posta ve şifre girin.', 'error');
            return;
        }
        try {
            await fbAuth.signInWithEmailAndPassword(email, pass);
            failedAttempts = 0;
            isAuthenticated = true;
            showToast('Firebase Auth ile giriş yapıldı!', 'success');
            startAdminSession();
        } catch (err) {
            recordFailedAttempt();
        }
    }

    async function submitFirstSetup() {
        const p1 = ($('#admin-pass-1').value || '').trim();
        const p2 = ($('#admin-pass-2').value || '').trim();
        if (p1.length < 8) {
            showToast('Şifre en az 8 karakter olmalıdır.', 'error');
            return;
        }
        if (p1 !== p2) {
            showToast('Şifreler eşleşmiyor.', 'error');
            return;
        }
        const hash = await Okey101API.sha256Hex(p1);
        await db.ref('config/adminAuth').set({
            passwordHash: hash,
            updatedAt: Date.now()
        });
        storedPasswordHash = hash;
        sessionStorage.setItem(SESSION_KEY, hash);
        isAuthenticated = true;
        showToast('Yönetici şifresi oluşturuldu!', 'success');
        startAdminSession();
    }

    async function submitAdminLogin() {
        if (checkLockout()) return;
        const pass = ($('#admin-login-pass').value || '').trim();
        if (!pass) {
            showToast('Şifre girin.', 'error');
            return;
        }
        const hash = await Okey101API.sha256Hex(pass);
        if (hash === storedPasswordHash) {
            failedAttempts = 0;
            sessionStorage.setItem(SESSION_KEY, hash);
            isAuthenticated = true;
            startAdminSession();
        } else {
            recordFailedAttempt();
        }
    }

    function logoutAdmin() {
        sessionStorage.removeItem(SESSION_KEY);
        const fbAuth = getSafeFirebaseAuth();
        if (fbAuth && fbAuth.currentUser) {
            fbAuth.signOut().catch(() => {});
        }
        isAuthenticated = false;
        renderAuthScreen();
    }

    /* ============================================
       DATA SUBSCRIPTIONS
       ============================================ */
    async function startAdminSession() {
        configState = await Okey101API.getAppConfig();

        db.ref('onlineUsers').on('value', (snap) => {
            const val = snap.val() || {};
            liveStats.onlineUsers = Object.values(val);
            if (activeTab === 'dashboard') renderAdminApp();
        });

        db.ref('lobiler').on('value', (snap) => {
            const val = snap.val() || {};
            liveStats.rooms = Object.entries(val).map(([id, data]) => ({ id, ...data }))
                .sort((a, b) => ((b.meta && b.meta.createdAt) || 0) - ((a.meta && a.meta.createdAt) || 0));
            if (activeTab === 'dashboard' || activeTab === 'rooms') renderAdminApp();
        });

        db.ref('analytics/ads').on('value', (snap) => {
            liveStats.adAnalytics = snap.val() || { totals: {}, daily: {} };
            if (activeTab === 'dashboard') renderAdminApp();
        });

        renderAdminApp();
    }

    /* ============================================
       RENDERING
       ============================================ */
    function setTab(tab) {
        activeTab = tab;
        renderAdminApp();
    }

    function renderAdminApp() {
        if (!isAuthenticated) return;

        let tabContent = '';
        if (activeTab === 'dashboard') tabContent = buildDashboardTab();
        else if (activeTab === 'ads') tabContent = buildAdsTab();
        else if (activeTab === 'mobile') tabContent = buildMobileTab();
        else if (activeTab === 'seo') tabContent = buildSeoTab();
        else if (activeTab === 'rooms') tabContent = buildRoomsTab();
        else if (activeTab === 'site') tabContent = buildSiteTab();

        $('#admin-app').innerHTML = `
            <div class="admin-layout">
                <header class="admin-header">
                    <div class="topbar-brand">
                        <img src="logo.png" alt="101 Matik" class="topbar-logo">
                        <div class="topbar-title-group">
                            <span class="topbar-title">101 Matik — Yönetici Paneli</span>
                            <span class="topbar-subtitle">AdSense, AdMob, SEO &amp; Masa Yönetimi</span>
                        </div>
                    </div>
                    <div class="topbar-actions">
                        <a href="index.html" class="btn-outline btn-sm btn-link" target="_blank">🌐 Siteyi Aç</a>
                        <button type="button" class="btn-danger-soft btn-sm" onclick="logoutAdmin()">Çıkış</button>
                    </div>
                </header>

                <nav class="admin-tabs" aria-label="Yönetim Sekmeleri">
                    <button type="button" class="admin-tab ${activeTab === 'dashboard' ? 'active' : ''}" onclick="setTab('dashboard')">📊 Genel Bakış</button>
                    <button type="button" class="admin-tab ${activeTab === 'ads' ? 'active' : ''}" onclick="setTab('ads')">💰 Web Reklam (AdSense)</button>
                    <button type="button" class="admin-tab ${activeTab === 'mobile' ? 'active' : ''}" onclick="setTab('mobile')">📱 Mobil &amp; AdMob</button>
                    <button type="button" class="admin-tab ${activeTab === 'seo' ? 'active' : ''}" onclick="setTab('seo')">🔍 SEO &amp; Alan Adı</button>
                    <button type="button" class="admin-tab ${activeTab === 'rooms' ? 'active' : ''}" onclick="setTab('rooms')">🃏 Masalar (${liveStats.rooms.length})</button>
                    <button type="button" class="admin-tab ${activeTab === 'site' ? 'active' : ''}" onclick="setTab('site')">⚙️ Site &amp; Güvenlik</button>
                </nav>

                <main>${tabContent}</main>
            </div>
        `;
    }

    function buildDashboardTab() {
        const users = liveStats.onlineUsers;
        const rooms = liveStats.rooms;
        const playingRooms = rooms.filter(r => r.state && r.state.screen === 'game').length;

        const deviceCounts = { Android: 0, iOS: 0, Masaüstü: 0 };
        users.forEach((u) => {
            const d = String((u && u.device) || '');
            if (d.includes('Android')) deviceCounts.Android++;
            else if (d.includes('iOS')) deviceCounts.iOS++;
            else deviceCounts.Masaüstü++;
        });

        const totals = (liveStats.adAnalytics && liveStats.adAnalytics.totals) || {};
        let totalImp = 0;
        let totalClicks = 0;
        Object.values(totals).forEach((s) => {
            totalImp += Number(s.impressions) || 0;
            totalClicks += Number(s.clicks) || 0;
        });
        const ctr = totalImp > 0 ? ((totalClicks / totalImp) * 100).toFixed(2) : '0.00';

        const slotRows = Object.keys(SLOT_META).map((key) => {
            const st = totals[key] || { impressions: 0, clicks: 0 };
            const imp = Number(st.impressions) || 0;
            const clk = Number(st.clicks) || 0;
            const slotCtr = imp > 0 ? ((clk / imp) * 100).toFixed(2) : '0.00';
            const slotCfg = configState.monetization.slots[key] || {};
            return `
                <tr>
                    <td><strong>${SLOT_META[key].label}</strong><div class="field-hint">${key}</div></td>
                    <td>${slotCfg.enabled ? '🟢 Aktif' : '⚪ Pasif'}</td>
                    <td>${escapeHtml(slotCfg.type || '-')}</td>
                    <td style="font-family:var(--font-mono);">${imp}</td>
                    <td style="font-family:var(--font-mono);">${clk}</td>
                    <td style="font-family:var(--font-mono);">%${slotCtr}</td>
                </tr>
            `;
        }).join('');

        return `
            <section class="kpi-grid">
                <div class="kpi-card">
                    <div class="kpi-label">Canlı Çevrimiçi Kullanıcı</div>
                    <div class="kpi-value">${users.length}</div>
                    <div class="kpi-sub">Android: ${deviceCounts.Android} · iOS: ${deviceCounts.iOS} · Masaüstü: ${deviceCounts.Masaüstü}</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">Aktif Masalar</div>
                    <div class="kpi-value">${rooms.length}</div>
                    <div class="kpi-sub">${playingRooms} masa şu an oyunda</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">Toplam Reklam Gösterimi</div>
                    <div class="kpi-value">${totalImp}</div>
                    <div class="kpi-sub">${configState.monetization.enabled ? 'Reklam sistemi açık' : 'Reklam sistemi kapalı'}</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">Reklam Tıklama / TO (CTR)</div>
                    <div class="kpi-value">${totalClicks}</div>
                    <div class="kpi-sub">Tıklama oranı: %${ctr}</div>
                </div>
            </section>

            <section class="card">
                <div class="card-header">
                    <h2 class="card-title">📈 Reklam Alanı Performansı</h2>
                    <button type="button" class="btn-outline btn-sm" onclick="setTab('ads')">Reklamları Yönet</button>
                </div>
                <div class="table-wrap">
                    <table class="admin-table">
                        <thead>
                            <tr>
                                <th>Yerleşim</th>
                                <th>Durum</th>
                                <th>Tip</th>
                                <th>Gösterim</th>
                                <th>Tıklama</th>
                                <th>CTR</th>
                            </tr>
                        </thead>
                        <tbody>${slotRows}</tbody>
                    </table>
                </div>
            </section>
        `;
    }

    function buildAdsTab() {
        const m = configState.monetization;
        const pubId = (m.adsense && m.adsense.publisherId) || '';
        const cleanPub = pubId.replace(/^ca-/, '');
        const adsTxtLine = cleanPub
            ? `google.com, ${cleanPub}, DIRECT, f08c47fec0942fa0`
            : '# Önce yukarıdan ca-pub-... Publisher ID girin';

        const slotsHtml = Object.keys(SLOT_META).map((key) => {
            const meta = SLOT_META[key];
            const s = (m.slots && m.slots[key]) || {};
            const type = s.type || 'adsense';
            return `
                <div class="slot-editor">
                    <div class="slot-editor-head">
                        <div>
                            <strong>${meta.label}</strong>
                            <div class="field-hint">${meta.desc} (<code>${key}</code>)</div>
                        </div>
                        <label class="switch">
                            <input type="checkbox" id="slot-${key}-enabled" ${s.enabled ? 'checked' : ''}>
                            <span class="switch-slider"></span>
                        </label>
                    </div>

                    <div class="admin-grid-2">
                        <div class="field-group">
                            <label for="slot-${key}-type">Reklam Kaynağı</label>
                            <select id="slot-${key}-type" onchange="onSlotTypeChange('${key}', this.value)">
                                <option value="adsense" ${type === 'adsense' ? 'selected' : ''}>Google AdSense</option>
                                <option value="sponsor" ${type === 'sponsor' ? 'selected' : ''}>Özel Sponsor Banner</option>
                                <option value="custom" ${type === 'custom' ? 'selected' : ''}>Özel HTML / Script</option>
                            </select>
                        </div>

                        <div class="field-group" id="slot-${key}-adsense-fields" ${type !== 'adsense' ? 'hidden' : ''}>
                            <label for="slot-${key}-adSlotId">AdSense Slot ID (data-ad-slot)</label>
                            <input type="text" id="slot-${key}-adSlotId" value="${escapeHtml(s.adSlotId || '')}" placeholder="Örn: 1234567890">
                        </div>
                    </div>

                    <div id="slot-${key}-sponsor-fields" ${type !== 'sponsor' ? 'hidden' : ''}>
                        <div class="admin-grid-2">
                            <div class="field-group">
                                <label>Sponsor Başlığı</label>
                                <input type="text" id="slot-${key}-sponsorTitle" value="${escapeHtml(s.sponsorTitle || '')}" placeholder="Örn: Kahve Dünyası %20 İndirim">
                            </div>
                            <div class="field-group">
                                <label>Açıklama</label>
                                <input type="text" id="slot-${key}-sponsorSubtitle" value="${escapeHtml(s.sponsorSubtitle || '')}" placeholder="Kısa tanıtım metni">
                            </div>
                            <div class="field-group">
                                <label>Hedef URL</label>
                                <input type="text" id="slot-${key}-sponsorUrl" value="${escapeHtml(s.sponsorUrl || '')}" placeholder="https://...">
                            </div>
                            <div class="field-group">
                                <label>Görsel URL (Opsiyonel)</label>
                                <input type="text" id="slot-${key}-sponsorImage" value="${escapeHtml(s.sponsorImage || '')}" placeholder="https://.../banner.png">
                            </div>
                            <div class="field-group">
                                <label>Buton Metni</label>
                                <input type="text" id="slot-${key}-sponsorCta" value="${escapeHtml(s.sponsorCta || 'İncele')}" placeholder="İncele">
                            </div>
                        </div>
                    </div>

                    <div id="slot-${key}-custom-fields" ${type !== 'custom' ? 'hidden' : ''}>
                        <div class="field-group">
                            <label>Özel Reklam HTML / Script Kodu</label>
                            <textarea id="slot-${key}-customHtml" rows="3" placeholder="<div>...</div>">${escapeHtml(s.customHtml || '')}</textarea>
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        return `
            <section class="card">
                <div class="card-header">
                    <h2 class="card-title">🌐 Genel Reklam &amp; Google AdSense Ayarları</h2>
                </div>

                <div class="toggle-row">
                    <div>
                        <strong>Tüm Reklamları Aktif Et</strong>
                        <span>Kapatıldığında sitedeki tüm reklam alanları gizlenir.</span>
                    </div>
                    <label class="switch">
                        <input type="checkbox" id="ads-global-enabled" ${m.enabled ? 'checked' : ''}>
                        <span class="switch-slider"></span>
                    </label>
                </div>

                <div class="toggle-row">
                    <div>
                        <strong>Boş Alan Önizleme Modu</strong>
                        <span>Test amaçlı: pasif reklam yerleşimlerini kesikli çerçeveyle gösterir.</span>
                    </div>
                    <label class="switch">
                        <input type="checkbox" id="ads-placeholder-mode" ${m.showPlaceholderWhenEmpty ? 'checked' : ''}>
                        <span class="switch-slider"></span>
                    </label>
                </div>

                <div class="toggle-row">
                    <div>
                        <strong>Google AdSense Entegrasyonu</strong>
                        <span>AdSense scriptini (adsbygoogle.js) otomatik olarak sayfaya ekler.</span>
                    </div>
                    <label class="switch">
                        <input type="checkbox" id="adsense-enabled" ${m.adsense && m.adsense.enabled ? 'checked' : ''}>
                        <span class="switch-slider"></span>
                    </label>
                </div>

                <div class="admin-grid-2">
                    <div class="field-group">
                        <label for="adsense-pub-id">Google AdSense Publisher ID</label>
                        <input type="text" id="adsense-pub-id" value="${escapeHtml(pubId)}" placeholder="ca-pub-1234567890123456">
                        <span class="field-hint">AdSense panelindeki yayıncı kimliğiniz (ca-pub- ile başlar).</span>
                    </div>
                    <div class="field-group">
                        <label>Otomatik ads.txt Satırı</label>
                        <div class="code-preview" id="ads-txt-preview">${escapeHtml(adsTxtLine)}</div>
                        <button type="button" class="btn-outline btn-sm" onclick="copyAdsTxt()">ads.txt Satırını Kopyala</button>
                    </div>
                </div>
            </section>

            <section class="card">
                <div class="card-header">
                    <h2 class="card-title">🧩 Reklam Yerleşimleri (Slotlar)</h2>
                </div>
                ${slotsHtml}
            </section>

            <div class="save-bar">
                <button type="button" class="btn-primary" onclick="saveAdsConfig()">💾 Reklam Ayarlarını Kaydet</button>
            </div>
        `;
    }

    function onSlotTypeChange(key, newType) {
        const adEl = $(`#slot-${key}-adsense-fields`);
        const spEl = $(`#slot-${key}-sponsor-fields`);
        const cuEl = $(`#slot-${key}-custom-fields`);
        if (adEl) adEl.hidden = newType !== 'adsense';
        if (spEl) spEl.hidden = newType !== 'sponsor';
        if (cuEl) cuEl.hidden = newType !== 'custom';
    }

    function copyAdsTxt() {
        const el = $('#ads-txt-preview');
        if (!el) return;
        navigator.clipboard.writeText(el.textContent).then(() => showToast('ads.txt içeriği kopyalandı!', 'success'));
    }

    async function saveAdsConfig() {
        const m = configState.monetization;
        m.enabled = $('#ads-global-enabled').checked;
        m.showPlaceholderWhenEmpty = $('#ads-placeholder-mode').checked;
        m.adsense.enabled = $('#adsense-enabled').checked;
        m.adsense.publisherId = ($('#adsense-pub-id').value || '').trim();

        Object.keys(SLOT_META).forEach((key) => {
            m.slots[key] = {
                enabled: $(`#slot-${key}-enabled`).checked,
                type: $(`#slot-${key}-type`).value,
                adSlotId: ($(`#slot-${key}-adSlotId`).value || '').trim(),
                format: 'auto',
                sponsorTitle: ($(`#slot-${key}-sponsorTitle`).value || '').trim(),
                sponsorSubtitle: ($(`#slot-${key}-sponsorSubtitle`).value || '').trim(),
                sponsorUrl: ($(`#slot-${key}-sponsorUrl`).value || '').trim(),
                sponsorImage: ($(`#slot-${key}-sponsorImage`).value || '').trim(),
                sponsorCta: ($(`#slot-${key}-sponsorCta`).value || 'İncele').trim(),
                customHtml: ($(`#slot-${key}-customHtml`).value || '').trim()
            };
        });

        try {
            await db.ref('config/monetization').set(m);
            showToast('Reklam ayarları canlı olarak kaydedildi!', 'success');
            renderAdminApp();
        } catch (err) {
            showToast('Kaydedilemedi: ' + err.message, 'error');
        }
    }

    function buildMobileTab() {
        const mob = configState.mobile;
        const admob = configState.monetization.admob;

        return `
            <section class="card">
                <div class="card-header">
                    <h2 class="card-title">📲 Mobil Uygulama Dağıtım &amp; Sürüm Kontrolü (Remote Config)</h2>
                </div>

                <div class="toggle-row">
                    <div>
                        <strong>Web Lobisinde "Uygulamayı İndir" Kartını Göster</strong>
                        <span>Web kullanıcılarına Google Play / App Store / APK indirme kartı sunar.</span>
                    </div>
                    <label class="switch">
                        <input type="checkbox" id="mob-show-banner" ${mob.showAppBanner ? 'checked' : ''}>
                        <span class="switch-slider"></span>
                    </label>
                </div>

                <div class="toggle-row">
                    <div>
                        <strong>Zorunlu Güncelleme (Force Update)</strong>
                        <span>Minimum sürümün altındaki mobil uygulamalarda güncelleme ekranı çıkarır.</span>
                    </div>
                    <label class="switch">
                        <input type="checkbox" id="mob-force-update" ${mob.forceUpdate ? 'checked' : ''}>
                        <span class="switch-slider"></span>
                    </label>
                </div>

                <div class="admin-grid-2">
                    <div class="field-group">
                        <label>Güncel Sürüm (Latest Version)</label>
                        <input type="text" id="mob-latest-ver" value="${escapeHtml(mob.latestVersion || '2.0.0')}">
                    </div>
                    <div class="field-group">
                        <label>Minimum Desteklenen Sürüm</label>
                        <input type="text" id="mob-min-ver" value="${escapeHtml(mob.minVersion || '1.0.0')}">
                    </div>
                    <div class="field-group">
                        <label>Google Play Store URL</label>
                        <input type="text" id="mob-android-url" value="${escapeHtml(mob.androidStoreUrl || '')}" placeholder="https://play.google.com/store/apps/details?id=...">
                    </div>
                    <div class="field-group">
                        <label>Apple App Store URL</label>
                        <input type="text" id="mob-ios-url" value="${escapeHtml(mob.iosStoreUrl || '')}" placeholder="https://apps.apple.com/app/...">
                    </div>
                    <div class="field-group">
                        <label>Doğrudan Android APK Yolu / URL</label>
                        <input type="text" id="mob-apk-url" value="${escapeHtml(mob.apkUrl || '')}" placeholder="101Matik.apk">
                    </div>
                    <div class="field-group">
                        <label>Deep Link Şeması</label>
                        <input type="text" id="mob-deeplink" value="${escapeHtml(mob.deepLinkScheme || 'okey101://')}">
                    </div>
                </div>

                <div class="field-group">
                    <label>Güncelleme Mesajı</label>
                    <input type="text" id="mob-update-msg" value="${escapeHtml(mob.updateMessage || '')}">
                </div>
            </section>

            <section class="card">
                <div class="card-header">
                    <h2 class="card-title">📱 Google AdMob Ayarları (Android &amp; iOS)</h2>
                </div>

                <div class="toggle-row">
                    <div>
                        <strong>Mobil AdMob Reklamlarını Aktif Et</strong>
                        <span>Native uygulamada web AdSense yerine AdMob banner &amp; geçiş reklamlarını kullanır.</span>
                    </div>
                    <label class="switch">
                        <input type="checkbox" id="admob-enabled" ${admob.enabled ? 'checked' : ''}>
                        <span class="switch-slider"></span>
                    </label>
                </div>

                <div class="toggle-row">
                    <div>
                        <strong>AdMob Test Modu</strong>
                        <span>Geliştirme aşamasında hesap banı yememek için test reklamlarını kullanır.</span>
                    </div>
                    <label class="switch">
                        <input type="checkbox" id="admob-test" ${admob.testMode ? 'checked' : ''}>
                        <span class="switch-slider"></span>
                    </label>
                </div>

                <div class="admin-grid-2">
                    <div class="field-group">
                        <label>Geçiş Reklamı Sıklığı (Kaç elde bir?)</label>
                        <input type="number" min="1" max="20" id="admob-freq" value="${admob.interstitialEveryRounds || 4}">
                    </div>
                    <div class="field-group"></div>
                    <div class="field-group">
                        <label>Android App ID</label>
                        <input type="text" id="admob-android-app" value="${escapeHtml(admob.androidAppId || '')}" placeholder="ca-app-pub-xxxx~yyyy">
                    </div>
                    <div class="field-group">
                        <label>iOS App ID</label>
                        <input type="text" id="admob-ios-app" value="${escapeHtml(admob.iosAppId || '')}" placeholder="ca-app-pub-xxxx~yyyy">
                    </div>
                    <div class="field-group">
                        <label>Android Banner Unit ID</label>
                        <input type="text" id="admob-android-banner" value="${escapeHtml(admob.androidBannerId || '')}" placeholder="ca-app-pub-xxxx/yyyy">
                    </div>
                    <div class="field-group">
                        <label>iOS Banner Unit ID</label>
                        <input type="text" id="admob-ios-banner" value="${escapeHtml(admob.iosBannerId || '')}" placeholder="ca-app-pub-xxxx/yyyy">
                    </div>
                    <div class="field-group">
                        <label>Android Interstitial (Geçiş) ID</label>
                        <input type="text" id="admob-android-inter" value="${escapeHtml(admob.androidInterstitialId || '')}" placeholder="ca-app-pub-xxxx/yyyy">
                    </div>
                    <div class="field-group">
                        <label>iOS Interstitial (Geçiş) ID</label>
                        <input type="text" id="admob-ios-inter" value="${escapeHtml(admob.iosInterstitialId || '')}" placeholder="ca-app-pub-xxxx/yyyy">
                    </div>
                    <div class="field-group">
                        <label>Android Rewarded (Ödüllü) ID</label>
                        <input type="text" id="admob-android-rew" value="${escapeHtml(admob.androidRewardedId || '')}" placeholder="ca-app-pub-xxxx/yyyy">
                    </div>
                    <div class="field-group">
                        <label>iOS Rewarded (Ödüllü) ID</label>
                        <input type="text" id="admob-ios-rew" value="${escapeHtml(admob.iosRewardedId || '')}" placeholder="ca-app-pub-xxxx/yyyy">
                    </div>
                </div>
            </section>

            <div class="save-bar">
                <button type="button" class="btn-primary" onclick="saveMobileConfig()">💾 Mobil &amp; AdMob Ayarlarını Kaydet</button>
            </div>
        `;
    }

    async function saveMobileConfig() {
        const mob = configState.mobile;
        mob.showAppBanner = $('#mob-show-banner').checked;
        mob.forceUpdate = $('#mob-force-update').checked;
        mob.latestVersion = ($('#mob-latest-ver').value || '2.0.0').trim();
        mob.minVersion = ($('#mob-min-ver').value || '1.0.0').trim();
        mob.androidStoreUrl = ($('#mob-android-url').value || '').trim();
        mob.iosStoreUrl = ($('#mob-ios-url').value || '').trim();
        mob.apkUrl = ($('#mob-apk-url').value || '').trim();
        mob.deepLinkScheme = ($('#mob-deeplink').value || 'okey101://').trim();
        mob.updateMessage = ($('#mob-update-msg').value || '').trim();

        const admob = configState.monetization.admob;
        admob.enabled = $('#admob-enabled').checked;
        admob.testMode = $('#admob-test').checked;
        admob.interstitialEveryRounds = Math.max(1, parseInt($('#admob-freq').value, 10) || 4);
        admob.androidAppId = ($('#admob-android-app').value || '').trim();
        admob.iosAppId = ($('#admob-ios-app').value || '').trim();
        admob.androidBannerId = ($('#admob-android-banner').value || '').trim();
        admob.iosBannerId = ($('#admob-ios-banner').value || '').trim();
        admob.androidInterstitialId = ($('#admob-android-inter').value || '').trim();
        admob.iosInterstitialId = ($('#admob-ios-inter').value || '').trim();
        admob.androidRewardedId = ($('#admob-android-rew').value || '').trim();
        admob.iosRewardedId = ($('#admob-ios-rew').value || '').trim();

        try {
            await db.ref('config/mobile').set(mob);
            await db.ref('config/monetization/admob').set(admob);
            showToast('Mobil & AdMob ayarları kaydedildi!', 'success');
        } catch (err) {
            showToast('Kaydedilemedi: ' + err.message, 'error');
        }
    }

    function buildSeoTab() {
        const seo = configState.seo || Okey101API.DEFAULT_SEO_CONFIG;
        const domain = (seo.customDomain || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
        const baseUrl = domain ? `https://${domain}` : 'https://mskus.github.io/okey-101';
        const pubId = ((configState.monetization && configState.monetization.adsense && configState.monetization.adsense.publisherId) || '').replace(/^ca-/, '');
        const appAdsLine = pubId ? `google.com, ${pubId}, DIRECT, f08c47fec0942fa0` : '# Önce Web Reklam sekmesinden ca-pub-... Publisher ID girin';

        const robotsTxt = `User-agent: *\nAllow: /\nDisallow: /admin.html\n\nUser-agent: Yandex\nAllow: /\nDisallow: /admin.html\nClean-param: room&page /\n\nSitemap: ${baseUrl}/sitemap.xml`;
        const metaSnippet = [
            seo.googleVerify ? `<meta name="google-site-verification" content="${seo.googleVerify}">` : '<!-- Google Search Console doğrulama kodunu yukarıya girin -->',
            seo.yandexVerify ? `<meta name="yandex-verification" content="${seo.yandexVerify}">` : '<!-- Yandex Webmaster doğrulama kodunu yukarıya girin -->',
            seo.bingVerify ? `<meta name="msvalidate.01" content="${seo.bingVerify}">` : '<!-- Bing Webmaster doğrulama kodunu yukarıya girin -->'
        ].join('\n');

        return `
            <section class="card">
                <div class="card-header">
                    <h2 class="card-title">🌐 Alan Adı &amp; Arama Motoru Ayarları (Google, Yandex, Bing)</h2>
                </div>
                <p class="modal-desc" style="margin-bottom:14px;">
                    <strong>Önemli:</strong> Google AdSense onayı ve <code>ads.txt</code> / <code>app-ads.txt</code> doğrulaması için özel alan adı (örn. <code>101matik.com</code>) önerilir. GitHub Pages barındırması ücretsiz kalmaya devam eder.
                </p>
                <div class="admin-grid-2">
                    <div class="field-group">
                        <label>Özel Alan Adınız (Domain — Opsiyonel)</label>
                        <input type="text" id="seo-domain" value="${escapeHtml(seo.customDomain || '')}" placeholder="Örn: 101matik.com">
                        <span class="field-hint">Boş bırakılırsa https://mskus.github.io/okey-101 kullanılır.</span>
                    </div>
                    <div class="field-group">
                        <label>Google Analytics 4 Ölçüm Kimliği (GA4)</label>
                        <input type="text" id="seo-ga4" value="${escapeHtml(seo.ga4Id || '')}" placeholder="G-XXXXXXXXXX">
                        <span class="field-hint">Girildiğinde sitede otomatik aktif olur.</span>
                    </div>
                    <div class="field-group">
                        <label>Google Search Console Doğrulama Kodu</label>
                        <input type="text" id="seo-google-verify" value="${escapeHtml(seo.googleVerify || '')}" placeholder="content değeri">
                    </div>
                    <div class="field-group">
                        <label>Yandex Webmaster Doğrulama Kodu</label>
                        <input type="text" id="seo-yandex-verify" value="${escapeHtml(seo.yandexVerify || '')}" placeholder="content değeri">
                    </div>
                    <div class="field-group">
                        <label>Bing Webmaster (msvalidate.01) Kodu</label>
                        <input type="text" id="seo-bing-verify" value="${escapeHtml(seo.bingVerify || '')}" placeholder="content değeri">
                    </div>
                </div>
                <button type="button" class="btn-primary" onclick="saveSeoConfig()">💾 SEO Ayarlarını Kaydet</button>
            </section>

            <section class="card">
                <div class="card-header">
                    <h2 class="card-title">📋 Otomatik Oluşturulan Dosya İçerikleri</h2>
                </div>
                <div class="field-group">
                    <label>1. Arama Motoru Doğrulama Meta Etiketleri (index.html &lt;head&gt; içine)</label>
                    <pre class="code-preview" id="seo-meta-preview">${escapeHtml(metaSnippet)}</pre>
                    <button type="button" class="btn-outline btn-sm" onclick="copyTextById('seo-meta-preview')">Meta Etiketlerini Kopyala</button>
                </div>
                <div class="field-group">
                    <label>2. robots.txt (${escapeHtml(baseUrl)}/robots.txt)</label>
                    <pre class="code-preview" id="seo-robots-preview">${escapeHtml(robotsTxt)}</pre>
                    <button type="button" class="btn-outline btn-sm" onclick="copyTextById('seo-robots-preview')">robots.txt Kopyala</button>
                </div>
                <div class="field-group">
                    <label>3. app-ads.txt (Google Play AdMob için — ${escapeHtml(baseUrl)}/app-ads.txt)</label>
                    <pre class="code-preview" id="seo-appads-preview">${escapeHtml(appAdsLine)}</pre>
                    <button type="button" class="btn-outline btn-sm" onclick="copyTextById('seo-appads-preview')">app-ads.txt Kopyala</button>
                </div>
            </section>
        `;
    }

    async function saveSeoConfig() {
        const seo = {
            customDomain: ($('#seo-domain').value || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, ''),
            ga4Id: ($('#seo-ga4').value || '').trim(),
            googleVerify: ($('#seo-google-verify').value || '').trim(),
            yandexVerify: ($('#seo-yandex-verify').value || '').trim(),
            bingVerify: ($('#seo-bing-verify').value || '').trim()
        };
        configState.seo = seo;
        try {
            await db.ref('config/seo').set(seo);
            showToast('SEO & Alan Adı ayarları kaydedildi!', 'success');
            renderAdminApp();
        } catch (err) {
            showToast('Kaydedilemedi: ' + err.message, 'error');
        }
    }

    function copyTextById(elId) {
        const el = document.getElementById(elId);
        if (!el) return;
        navigator.clipboard.writeText(el.textContent).then(() => showToast('Panoya kopyalandı!', 'success'));
    }

    function buildRoomsTab() {
        const rows = liveStats.rooms.map((r) => {
            const meta = r.meta || {};
            const online = r.onlineUsers ? Object.keys(r.onlineUsers).length : 0;
            const status = r.state && r.state.screen === 'game' ? '🟢 Oyunda' : '🟡 Hazırlık';
            const time = meta.createdAt ? new Date(meta.createdAt).toLocaleString('tr-TR') : '-';
            return `
                <tr>
                    <td><strong>${escapeHtml(meta.name || 'İsimsiz')}</strong> ${(meta.hasPassword || meta.password) ? '🔒' : ''}</td>
                    <td style="font-family:var(--font-mono);">${escapeHtml(meta.code || '-')}</td>
                    <td>${escapeHtml(meta.createdBy || '-')}</td>
                    <td>${status}</td>
                    <td>👥 ${online}</td>
                    <td>${escapeHtml(time)}</td>
                    <td>
                        <button type="button" class="btn-danger-soft btn-sm" onclick="adminDeleteRoom('${escapeHtml(r.id)}')">Sil</button>
                    </td>
                </tr>
            `;
        }).join('');

        return `
            <section class="card">
                <div class="card-header">
                    <h2 class="card-title">🃏 Aktif Masalar (${liveStats.rooms.length})</h2>
                    <button type="button" class="btn-outline btn-sm" onclick="cleanupOldRooms()">🧹 Boş (15 dk) &amp; Eski Masaları Temizle</button>
                </div>
                <div class="table-wrap">
                    <table class="admin-table">
                        <thead>
                            <tr>
                                <th>Masa Adı</th>
                                <th>Kod</th>
                                <th>Kurucu</th>
                                <th>Durum</th>
                                <th>Kişi</th>
                                <th>Oluşturulma</th>
                                <th>İşlem</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rows || '<tr><td colspan="7" style="text-align:center; padding:24px; color:var(--text-muted);">Şu an aktif masa bulunmuyor.</td></tr>'}
                        </tbody>
                    </table>
                </div>
            </section>
        `;
    }

    async function adminDeleteRoom(roomId) {
        if (!confirm('Bu masayı kalıcı olarak silmek istiyor musunuz?')) return;
        await Okey101API.deleteRoom(roomId);
        showToast('Masa silindi.', 'success');
    }

    async function cleanupOldRooms() {
        const now = Date.now();
        let count = 0;
        for (const r of liveStats.rooms) {
            if (Okey101API.isRoomExpired(r, now)) {
                await Okey101API.deleteRoom(r.id);
                count++;
            }
        }
        showToast(`${count} boş/eski masa temizlendi.`, 'info');
    }

    function buildSiteTab() {
        const s = configState.site;
        return `
            <section class="card">
                <div class="card-header">
                    <h2 class="card-title">🏷️ Marka &amp; Duyuru Ayarları</h2>
                </div>
                <div class="admin-grid-2">
                    <div class="field-group">
                        <label>Site / Marka Adı</label>
                        <input type="text" id="site-brand" value="${escapeHtml(s.brandName || '101 Matik')}">
                    </div>
                    <div class="field-group">
                        <label>İletişim E-posta Adresi (Gizlilik &amp; AdSense için)</label>
                        <input type="text" id="site-email" value="${escapeHtml(s.contactEmail || '')}">
                    </div>
                </div>
                <div class="field-group">
                    <label>Alt Başlık (Tagline)</label>
                    <input type="text" id="site-tagline" value="${escapeHtml(s.tagline || '')}">
                </div>

                <div class="toggle-row">
                    <div>
                        <strong>Üst Duyuru Bandını Göster</strong>
                        <span>Tüm kullanıcıların ekranının en üstünde bildirim bandı çıkarır.</span>
                    </div>
                    <label class="switch">
                        <input type="checkbox" id="site-ann-enabled" ${s.announcementEnabled ? 'checked' : ''}>
                        <span class="switch-slider"></span>
                    </label>
                </div>

                <div class="admin-grid-2">
                    <div class="field-group">
                        <label>Duyuru Metni</label>
                        <input type="text" id="site-ann-text" value="${escapeHtml(s.announcementText || '')}" placeholder="Örn: Yeni Android uygulamamız yayında!">
                    </div>
                    <div class="field-group">
                        <label>Duyuru Linki (Opsiyonel)</label>
                        <input type="text" id="site-ann-url" value="${escapeHtml(s.announcementUrl || '')}" placeholder="https://...">
                    </div>
                </div>

                <div class="toggle-row">
                    <div>
                        <strong>Bakım Modu (Maintenance Mode)</strong>
                        <span>Aktif edildiğinde son kullanıcılar site yerine bakım ekranı görür.</span>
                    </div>
                    <label class="switch">
                        <input type="checkbox" id="site-maint-enabled" ${s.maintenanceMode ? 'checked' : ''}>
                        <span class="switch-slider"></span>
                    </label>
                </div>

                <div class="field-group">
                    <label>Bakım Modu Mesajı</label>
                    <input type="text" id="site-maint-msg" value="${escapeHtml(s.maintenanceMessage || '')}">
                </div>

                <button type="button" class="btn-primary" onclick="saveSiteConfig()">💾 Site Ayarlarını Kaydet</button>
            </section>

            <section class="card">
                <div class="card-header">
                    <h2 class="card-title">🔗 Dev Studio Hub Entegrasyonu (okey-101)</h2>
                </div>
                <p class="modal-desc" style="margin-bottom:12px;">
                    Hub adresi: <code>https://studio.msafakkus.workers.dev</code> · Paket: <code>com.okey101.matik</code>. API anahtarını koda düz metin yazmadan buradan (veya mobil derlemede <code>.env</code> / <code>android/studiohub.properties</code> üzerinden) tanımlayabilirsiniz.
                </p>
                <div class="field-group">
                    <label>X-Project-Key</label>
                    <input type="password" id="hub-project-key" value="${escapeHtml((configState.studioHub && configState.studioHub.projectKey) || '')}" placeholder="pk_live_...">
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" class="btn-primary" onclick="saveStudioHubConfig()">💾 Hub Anahtarını Kaydet</button>
                    <button type="button" class="btn-outline" onclick="testStudioHubHandshake()">🧪 Handshake Testi Yap</button>
                </div>
            </section>

            <section class="card">
                <div class="card-header">
                    <h2 class="card-title">🔐 Yönetici Şifresini Değiştir</h2>
                </div>
                <div class="admin-grid-2">
                    <div class="field-group">
                        <label>Yeni Şifre (En az 8 karakter)</label>
                        <input type="password" id="new-admin-pass-1" placeholder="Yeni şifre">
                    </div>
                    <div class="field-group">
                        <label>Yeni Şifre Tekrar</label>
                        <input type="password" id="new-admin-pass-2" placeholder="Tekrar girin">
                    </div>
                </div>
                <button type="button" class="btn-secondary" onclick="changeAdminPassword()">Şifreyi Güncelle</button>
            </section>
        `;
    }

    async function saveStudioHubConfig() {
        const key = ($('#hub-project-key').value || '').trim();
        const hub = {
            enabled: true,
            baseUrl: 'https://studio.msafakkus.workers.dev',
            projectSlug: 'okey-101',
            projectKey: key
        };
        configState.studioHub = hub;
        try {
            await db.ref('config/studioHub').set(hub);
            if (global.StudioHubClient && key) {
                global.StudioHubClient.configureKey(key);
            }
            showToast('Dev Studio Hub anahtarı kaydedildi!', 'success');
        } catch (err) {
            showToast('Kaydedilemedi: ' + err.message, 'error');
        }
    }

    async function testStudioHubHandshake() {
        const key = ($('#hub-project-key').value || '').trim();
        if (!key) {
            showToast('Önce geçerli X-Project-Key girin.', 'error');
            return;
        }
        if (global.StudioHubClient) {
            global.StudioHubClient.configureKey(key);
            const res = await global.StudioHubClient.handshake(true);
            if (res && res.ok) {
                showToast(`Handshake başarılı! (HTTP ${res.status || 200})`, 'success');
            } else {
                showToast(`Handshake başarısız: HTTP ${res.status || res.error || 'hata'}`, 'error');
            }
        }
    }

    async function saveSiteConfig() {
        const s = configState.site;
        s.brandName = ($('#site-brand').value || '101 Matik').trim();
        s.contactEmail = ($('#site-email').value || '').trim();
        s.tagline = ($('#site-tagline').value || '').trim();
        s.announcementEnabled = $('#site-ann-enabled').checked;
        s.announcementText = ($('#site-ann-text').value || '').trim();
        s.announcementUrl = ($('#site-ann-url').value || '').trim();
        s.maintenanceMode = $('#site-maint-enabled').checked;
        s.maintenanceMessage = ($('#site-maint-msg').value || '').trim();

        try {
            await db.ref('config/site').set(s);
            showToast('Site ayarları kaydedildi!', 'success');
        } catch (err) {
            showToast('Kaydedilemedi: ' + err.message, 'error');
        }
    }

    async function changeAdminPassword() {
        const p1 = ($('#new-admin-pass-1').value || '').trim();
        const p2 = ($('#new-admin-pass-2').value || '').trim();
        if (p1.length < 8) {
            showToast('Şifre en az 8 karakter olmalıdır.', 'error');
            return;
        }
        if (p1 !== p2) {
            showToast('Şifreler eşleşmiyor.', 'error');
            return;
        }
        const hash = await Okey101API.sha256Hex(p1);
        await db.ref('config/adminAuth').set({ passwordHash: hash, updatedAt: Date.now() });
        storedPasswordHash = hash;
        sessionStorage.setItem(SESSION_KEY, hash);
        $('#new-admin-pass-1').value = '';
        $('#new-admin-pass-2').value = '';
        showToast('Yönetici şifresi güncellendi!', 'success');
    }

    /* ============================================
       EXPOSE HANDLERS
       ============================================ */
    global.setAuthMode = setAuthMode;
    global.submitFirebaseLogin = submitFirebaseLogin;
    global.submitFirstSetup = submitFirstSetup;
    global.submitAdminLogin = submitAdminLogin;
    global.logoutAdmin = logoutAdmin;
    global.setTab = setTab;
    global.onSlotTypeChange = onSlotTypeChange;
    global.copyAdsTxt = copyAdsTxt;
    global.saveAdsConfig = saveAdsConfig;
    global.saveMobileConfig = saveMobileConfig;
    global.saveSeoConfig = saveSeoConfig;
    global.copyTextById = copyTextById;
    global.adminDeleteRoom = adminDeleteRoom;
    global.cleanupOldRooms = cleanupOldRooms;
    global.saveSiteConfig = saveSiteConfig;
    global.saveStudioHubConfig = saveStudioHubConfig;
    global.testStudioHubHandshake = testStudioHubHandshake;
    global.changeAdminPassword = changeAdminPassword;

    init();
})(window);
