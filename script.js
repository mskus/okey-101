/* ============================================================
   101 MATİK — PUBLIC MULTI-USER WEB & MOBILE CLIENT (v3.0)
   Live Sync | AdSense/AdMob Ready | Focus-Safe UI
   ============================================================ */

(function (global) {
    'use strict';

    const db = Okey101API.getDb();

    /* ============================================
       CONSTANTS
       ============================================ */
    const WIN_SCORES = {
        normal: -101,
        joker: -202,
        elden: -202,
        elden_joker: -404
    };

    const TYPE_LABELS = {
        normal: 'Normal',
        joker: 'Joker',
        elden: 'Elden',
        elden_joker: 'Elden+Jkr'
    };

    const MULTIPLIERS = {
        normal: 1,
        joker: 2,
        elden: 2,
        elden_joker: 4
    };

    const SCORE_EMPTY_PENALTY = 202;

    const FUN_ADJECTIVES = [
        'Şanslı', 'Hızlı', 'Zeki', 'Cesur', 'Efsane', 'Kurnaz', 'Usta',
        'Afili', 'Atak', 'Sakin', 'Keskin', 'Parlak', 'Dinamik', 'Stratejik'
    ];

    const FUN_NOUNS = [
        'Okeyci', 'Per', 'Çifte', 'Gösterge', 'Kartal', 'Aslan', 'Kaptan',
        'Şampiyon', 'Oyuncu', 'Lider', 'Stratejist', 'Şövalye'
    ];

    const TOAST_ICONS = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };
    const THEME_STORAGE_KEY = 'okey_theme';
    const MUTE_STORAGE_KEY = 'okey_muted';

    /* ============================================
       UTILITIES
       ============================================ */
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

    function generateFunName() {
        const adj = FUN_ADJECTIVES[Math.floor(Math.random() * FUN_ADJECTIVES.length)];
        const noun = FUN_NOUNS[Math.floor(Math.random() * FUN_NOUNS.length)];
        const num = Math.floor(Math.random() * 900) + 100;
        return adj + noun + num;
    }

    function getUserName() {
        let name = localStorage.getItem('okey_user_name');
        if (!name || !name.trim()) {
            name = generateFunName();
            localStorage.setItem('okey_user_name', name);
        }
        return name.trim();
    }

    function setUserName(name) {
        const trimmed = String(name || '').trim().slice(0, 24);
        if (!trimmed) return false;
        localStorage.setItem('okey_user_name', trimmed);
        return true;
    }

    function deepClone(obj) {
        return JSON.parse(JSON.stringify(obj));
    }

    function formatDuration(ms) {
        const totalSec = Math.max(0, Math.floor(ms / 1000));
        const h = Math.floor(totalSec / 3600);
        const m = Math.floor((totalSec % 3600) / 60);
        const s = totalSec % 60;
        const pad = (n) => String(n).padStart(2, '0');
        return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
    }

    function copyToClipboard(text, successMsg) {
        const msg = successMsg || 'Kopyalandı!';
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text)
                .then(() => showToast(msg, 'success'))
                .catch(() => fallbackCopy(text, msg));
        } else {
            fallbackCopy(text, msg);
        }
    }

    function fallbackCopy(text, msg) {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
            document.execCommand('copy');
            showToast(msg, 'success');
        } catch (_) {
            showToast('Kopyalanamadı.', 'error');
        }
        document.body.removeChild(ta);
    }

    /* ============================================
       SAFE ARITHMETIC PARSER (Replaces eval)
       ============================================ */
    function safeEvaluateCalc(expr) {
        const cleaned = String(expr || '').replace(/\s+/g, '');
        if (!cleaned || !/^[0-9+\-*/().]+$/.test(cleaned)) {
            throw new Error('Geçersiz ifade');
        }
        const tokens = cleaned.match(/\d+(?:\.\d+)?|[+\-*/()]/g);
        if (!tokens) throw new Error('Geçersiz ifade');

        let pos = 0;
        function peek() { return tokens[pos]; }
        function consume() { return tokens[pos++]; }

        function parseExpr() {
            let left = parseTerm();
            while (peek() === '+' || peek() === '-') {
                const op = consume();
                const right = parseTerm();
                left = op === '+' ? left + right : left - right;
            }
            return left;
        }

        function parseTerm() {
            let left = parseFactor();
            while (peek() === '*' || peek() === '/') {
                const op = consume();
                const right = parseFactor();
                if (op === '/' && right === 0) throw new Error('Sıfıra bölünemez');
                left = op === '*' ? left * right : left / right;
            }
            return left;
        }

        function parseFactor() {
            if (peek() === '-') {
                consume();
                return -parseFactor();
            }
            if (peek() === '+') {
                consume();
                return parseFactor();
            }
            if (peek() === '(') {
                consume();
                const val = parseExpr();
                if (consume() !== ')') throw new Error('Parantez hatası');
                return val;
            }
            const tok = consume();
            const num = Number(tok);
            if (Number.isNaN(num)) throw new Error('Sayı hatası');
            return num;
        }

        const result = parseExpr();
        if (pos !== tokens.length || !Number.isFinite(result)) {
            throw new Error('Geçersiz ifade');
        }
        return Math.round(result * 10000) / 10000;
    }

    /* ============================================
       AUDIO & THEME
       ============================================ */
    const audioManager = {
        cache: {},
        urls: {
            join_room: 'https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3',
            add_penalty: 'https://assets.mixkit.co/active_storage/sfx/2997/2997-preview.mp3',
            round_end: 'https://assets.mixkit.co/active_storage/sfx/2000/2000-preview.mp3',
            game_over: 'https://assets.mixkit.co/active_storage/sfx/1435/1435-preview.mp3',
            success: 'https://cdn.freesound.org/previews/256/256113_3263906-lq.mp3',
            error: 'https://cdn.freesound.org/previews/362/362204_6750864-lq.mp3',
            warning: 'https://cdn.freesound.org/previews/414/414209_5121236-lq.mp3',
            info: 'https://cdn.freesound.org/previews/399/399934_1409058-lq.mp3'
        },
        play(key) {
            if (isAudioMuted()) return;
            const url = this.urls[key];
            if (!url) return;
            try {
                let a = this.cache[key];
                if (!a) {
                    a = new Audio(url);
                    a.preload = 'none';
                    a.volume = (key === 'success' || key === 'error' || key === 'warning' || key === 'info') ? 0.35 : 0.6;
                    this.cache[key] = a;
                } else {
                    a.currentTime = 0;
                }
                a.play().catch(() => {});
            } catch (_) {}
        }
    };

    function applySavedTheme() {
        const isLight = localStorage.getItem(THEME_STORAGE_KEY) === 'light';
        document.body.classList.toggle('light-theme', isLight);
        const metaTheme = document.querySelector('meta[name="theme-color"]');
        if (metaTheme) metaTheme.setAttribute('content', isLight ? '#f4f6f4' : '#0b1117');
    }

    function getThemeIcon() {
        return document.body.classList.contains('light-theme') ? '🌙' : '☀️';
    }

    function isAudioMuted() {
        return localStorage.getItem(MUTE_STORAGE_KEY) === '1';
    }

    function getMuteIcon() {
        return isAudioMuted() ? '🔇' : '🔊';
    }

    /* ============================================
       TOAST & UNDO
       ============================================ */
    let previousState = null;
    let undoToastTimer = null;

    function showToast(message, type) {
        const t = type || 'info';
        const container = $('#toast-container');
        if (!container) return;
        audioManager.play(t);
        const toast = document.createElement('div');
        toast.className = `toast ${t}`;
        toast.innerHTML = `<span>${TOAST_ICONS[t] || 'ℹ️'}</span><span>${escapeHtml(message)}</span>`;
        container.appendChild(toast);
        setTimeout(() => toast.remove(), 3000);
    }

    function showUndoToast(message, type) {
        const t = type || 'warning';
        const container = $('#toast-container');
        if (!container) return;
        if (undoToastTimer) clearTimeout(undoToastTimer);
        container.querySelectorAll('.toast-undo').forEach(el => el.remove());

        const toast = document.createElement('div');
        toast.className = `toast toast-undo ${t}`;
        toast.innerHTML = `
            <span>${TOAST_ICONS[t] || 'ℹ️'}</span>
            <span>${escapeHtml(message)}</span>
            <button type="button" class="btn-undo-toast" onclick="performUndo()">Geri Al</button>
        `;
        container.appendChild(toast);
        undoToastTimer = setTimeout(() => {
            toast.remove();
            undoToastTimer = null;
        }, 6000);
    }

    function performUndo() {
        if (!previousState || !roomRef) return;
        if (undoToastTimer) {
            clearTimeout(undoToastTimer);
            undoToastTimer = null;
        }
        document.querySelectorAll('.toast-undo').forEach(el => el.remove());
        state = Okey101API.normalizeRoomState(deepClone(previousState));
        previousState = null;
        saveState();
        renderCurrentView();
        showToast('Son işlem geri alındı.', 'info');
    }

    /* ============================================
       APPLICATION STATE
       ============================================ */
    let appConfig = {
        monetization: Okey101API.DEFAULT_MONETIZATION_CONFIG,
        site: Okey101API.DEFAULT_SITE_CONFIG,
        mobile: Okey101API.DEFAULT_MOBILE_CONFIG
    };

    let currentUser = getUserName();
    let currentRoomId = null;
    let localView = null; // null | 'rules' | 'privacy' | 'terms' | 'about'
    let roomRef = null;
    let roomPresenceRef = null;
    let roomChatRef = null;
    let lobbyListRef = null;
    let isDataLoaded = false;
    let timerInterval = null;
    let activeUsersGlobal = 0;
    let activeUsersRoom = 0;
    let roomActiveUsersList = [];

    let cachedRooms = [];
    let lobbySearchQuery = '';
    let lobbyFilter = 'all'; // 'all' | 'open' | 'locked' | 'playing'
    let createRoomMode = 'single';

    let editTargetIndex = null;
    let pendingJoinRoomId = null;
    let pendingDeleteRoomId = null;
    let pendingAdisyonItemId = null;
    let pendingPenaltyPlayerIdx = null;
    let playerSaveTimer = null;

    let uiState = {
        showScoreboard: false,
        showCalc: false,
        showAdisyon: false,
        calcValue: ''
    };

    let state = Okey101API.getDefaultRoomState();

    /* ============================================
       PRESENCE (GLOBAL & ROOM)
       ============================================ */
    const globalPresenceRef = db.ref('onlineUsers');
    let globalConnRef = null;
    let currentRoomConnRef = null;

    db.ref('.info/connected').on('value', (snap) => {
        if (snap.val() === true) {
            if (globalConnRef) globalConnRef.remove();
            globalConnRef = globalPresenceRef.push();
            globalConnRef.onDisconnect().remove();
            globalConnRef.set({
                name: currentUser,
                device: MobileBridge.deviceLabel,
                platform: MobileBridge.platform,
                time: Date.now()
            });

            if (currentRoomId && roomPresenceRef) {
                if (currentRoomConnRef) currentRoomConnRef.remove();
                currentRoomConnRef = roomPresenceRef.push();
                currentRoomConnRef.onDisconnect().remove();
                currentRoomConnRef.set({
                    name: currentUser,
                    device: MobileBridge.deviceLabel,
                    time: Date.now()
                });
            }
        }
    });

    globalPresenceRef.on('value', (snap) => {
        const val = snap.val() || {};
        activeUsersGlobal = Object.keys(val).length;
        updateOnlineCounters();
    });

    let roomLastActiveRef = null;

    function attachRoomPresence(roomId) {
        detachRoomPresence();
        roomPresenceRef = db.ref('lobiler/' + roomId + '/onlineUsers');
        roomLastActiveRef = db.ref('lobiler/' + roomId + '/meta/lastActiveAt');
        roomLastActiveRef.set(firebase.database.ServerValue.TIMESTAMP).catch(() => {});
        roomLastActiveRef.onDisconnect().set(firebase.database.ServerValue.TIMESTAMP);

        currentRoomConnRef = roomPresenceRef.push();
        currentRoomConnRef.onDisconnect().remove();
        currentRoomConnRef.set({
            name: currentUser,
            device: MobileBridge.deviceLabel,
            time: Date.now()
        });

        roomPresenceRef.on('value', (snap) => {
            const val = snap.val() || {};
            activeUsersRoom = Object.keys(val).length;
            roomActiveUsersList = Object.values(val).map(u => u && u.name ? u.name : 'Misafir');
            updateOnlineCounters();
        });
    }

    function detachRoomPresence() {
        if (roomLastActiveRef) {
            roomLastActiveRef.set(firebase.database.ServerValue.TIMESTAMP).catch(() => {});
            roomLastActiveRef.onDisconnect().cancel();
            roomLastActiveRef = null;
        }
        if (currentRoomConnRef) {
            currentRoomConnRef.onDisconnect().cancel();
            currentRoomConnRef.remove().catch(() => {});
            currentRoomConnRef = null;
        }
        if (roomPresenceRef) {
            roomPresenceRef.off();
            roomPresenceRef = null;
        }
        activeUsersRoom = 0;
        roomActiveUsersList = [];
        updateOnlineCounters();
    }

    function updateOnlineCounters() {
        const countEl = $('#active-users-count');
        if (countEl) {
            countEl.textContent = currentRoomId ? String(activeUsersRoom) : String(activeUsersGlobal);
        }
        const namesEl = $('#active-users-names');
        if (namesEl) {
            const unique = [...new Set(roomActiveUsersList)];
            namesEl.textContent = unique.length ? `(${unique.join(', ')})` : '';
        }
    }

    /* ============================================
       CHAT LISTENER
       ============================================ */
    function detachChat() {
        if (roomChatRef) {
            roomChatRef.off();
            roomChatRef = null;
        }
    }

    function attachChat(roomId) {
        if (!roomId) return;
        const targetPath = 'lobiler/' + roomId + '/chat';
        if (roomChatRef && roomChatRef.toString().endsWith(targetPath)) {
            // Re-render current messages if container was freshly created
            roomChatRef.orderByKey().limitToLast(25).once('value', updateChatUI);
            return;
        }
        detachChat();
        roomChatRef = db.ref(targetPath);
        roomChatRef.orderByKey().limitToLast(25).on('value', updateChatUI);
    }

    function updateChatUI(snap) {
        const box = $('#game-chat-messages');
        if (!box) return;
        const val = snap.val();
        if (!val) {
            box.innerHTML = '<div class="chat-empty">Henüz mesaj yok. Masaya selam verin!</div>';
            return;
        }
        const entries = Object.entries(val).sort((a, b) => a[0].localeCompare(b[0]));
        box.innerHTML = entries.map(([, m]) => `
            <div class="chat-msg">
                <span class="chat-author">${escapeHtml(m.from || '?')}:</span>
                <span>${escapeHtml(m.text || '')}</span>
            </div>
        `).join('');
        box.scrollTop = box.scrollHeight;
    }

    let lastChatSentAt = 0;
    let lastRoomCreatedAt = 0;

    function sendChatMessage() {
        if (!currentRoomId) return;
        const now = Date.now();
        if (now - lastChatSentAt < 1500) {
            showToast('Çok hızlı mesaj gönderiyorsunuz, lütfen bekleyin.', 'warning');
            return;
        }
        const input = $('#game-chat-input');
        const text = input ? input.value.trim() : '';
        if (!text) return;
        lastChatSentAt = now;
        db.ref('lobiler/' + currentRoomId + '/chat').push({
            from: currentUser,
            text: text.slice(0, 500),
            ts: now
        }).then(() => {
            if (input) input.value = '';
        }).catch((err) => showToast('Mesaj gönderilemedi: ' + err.message, 'error'));
    }

    /* ============================================
       ROOM LIFECYCLE
       ============================================ */
    function detachLobbyList() {
        if (lobbyListRef) {
            lobbyListRef.off();
            lobbyListRef = null;
        }
        if (lobbyCleanupTimer) {
            clearInterval(lobbyCleanupTimer);
            lobbyCleanupTimer = null;
        }
    }

    function saveState() {
        if (isDataLoaded && roomRef) {
            roomRef.set(state).catch(() => {});
        }
    }

    function getPlayerName(idx) {
        const n = state.players && state.players[idx];
        return n && n.trim() ? n.trim() : `Oyuncu ${idx + 1}`;
    }

    function getTeamName(teamIdx) {
        let p1 = getPlayerName(teamIdx === 0 ? 0 : 2).split(' ')[0];
        let p2 = getPlayerName(teamIdx === 0 ? 1 : 3).split(' ')[0];
        if (p1 === 'Oyuncu') p1 += (teamIdx === 0 ? '1' : '3');
        if (p2 === 'Oyuncu') p2 += (teamIdx === 0 ? '2' : '4');
        return `${p1} & ${p2}`;
    }

    function getArchiveTeamName(archObj, teamIdx) {
        const players = archObj.players || [];
        const p1 = (players[teamIdx === 0 ? 0 : 2] || `Oyuncu ${teamIdx === 0 ? 1 : 3}`).split(' ')[0];
        const p2 = (players[teamIdx === 0 ? 1 : 3] || `Oyuncu ${teamIdx === 0 ? 2 : 4}`).split(' ')[0];
        return `${p1} & ${p2}`;
    }

    async function createRoom() {
        const now = Date.now();
        if (now - lastRoomCreatedAt < 10000) {
            showToast('Yeni masa kurmak için birkaç saniye bekleyin.', 'warning');
            return;
        }

        const nameInput = $('#new-room-name');
        const passInput = $('#new-room-pass');
        const name = nameInput ? nameInput.value.trim() : '';
        const password = passInput ? passInput.value.trim() : '';

        if (!name) {
            showToast('Lütfen bir masa ismi girin.', 'error');
            if (nameInput) nameInput.focus();
            return;
        }

        try {
            lastRoomCreatedAt = now;
            const { roomId } = await Okey101API.createRoom({
                name: name.slice(0, 40),
                password: password || null,
                mode: createRoomMode,
                createdBy: currentUser
            });
            MobileBridge.haptic('light');
            showToast('Masa kuruldu! Odaya geçiliyor...', 'success');
            enterRoom(roomId);
        } catch (err) {
            lastRoomCreatedAt = 0;
            showToast('Masa kurulamadı: ' + err.message, 'error');
        }
    }

    async function joinByRoomCode() {
        const input = $('#join-code-input');
        const code = input ? input.value.trim() : '';
        if (!code) {
            showToast('6 haneli masa kodunu girin.', 'error');
            if (input) input.focus();
            return;
        }

        try {
            const found = await Okey101API.resolveRoomByCodeOrId(code);
            if (!found) {
                showToast('Bu koda ait aktif masa bulunamadı.', 'error');
                return;
            }
            const meta = found.data && found.data.meta;
            const hasPass = !!(meta && (meta.hasPassword || meta.password));
            joinRoom(found.roomId, hasPass);
        } catch (err) {
            showToast('Masa aranırken hata oluştu.', 'error');
        }
    }

    function enterRoom(roomId) {
        detachLobbyList();
        localView = null;
        currentRoomId = roomId;
        roomRef = db.ref('lobiler/' + roomId + '/state');
        attachRoomPresence(roomId);
        audioManager.play('join_room');
        document.body.dataset.inGame = '1';
        MobileBridge.requestWakeLock();

        try {
            const url = new URL(window.location.href);
            url.searchParams.set('room', roomId);
            window.history.replaceState({}, '', url.toString());
        } catch (_) {}

        roomRef.on('value', (snapshot) => {
            const data = snapshot.val();
            if (!data) {
                showToast('Bu masa kapatılmış veya silinmiş.', 'warning');
                cleanupRoomAndReturnLobby();
                return;
            }
            const prevScreen = state.screen;
            state = Okey101API.normalizeRoomState(data);
            isDataLoaded = true;

            // Keep timer synced
            if (state.screen === 'game' && state.startTime && !timerInterval) {
                timerInterval = setInterval(updateLiveTimer, 1000);
            } else if (state.screen !== 'game' && timerInterval) {
                clearInterval(timerInterval);
                timerInterval = null;
            }

            // Focus-safe update: if already on game screen and user is typing in score or chat input,
            // do not blow away their active input element.
            if (!localView) {
                if (prevScreen === 'game' && state.screen === 'game' && $('#game-view-root')) {
                    patchGameViewInPlace();
                } else {
                    renderCurrentView();
                }
            }
        });
    }

    function cleanupRoomAndReturnLobby() {
        if (roomRef) {
            roomRef.off();
            roomRef = null;
        }
        detachRoomPresence();
        detachChat();
        currentRoomId = null;
        isDataLoaded = false;
        document.body.dataset.inGame = '0';
        MobileBridge.releaseWakeLock();

        if (timerInterval) {
            clearInterval(timerInterval);
            timerInterval = null;
        }
        state = Okey101API.getDefaultRoomState();
        uiState = { showScoreboard: false, showCalc: false, showAdisyon: false, calcValue: '' };
        pendingJoinRoomId = null;

        try {
            const url = new URL(window.location.href);
            url.searchParams.delete('room');
            window.history.replaceState({}, '', url.toString());
        } catch (_) {}

        renderCurrentView();
    }

    function leaveRoom() {
        if (!confirm('Masadan ayrılmak istediğinize emin misiniz?')) return;
        cleanupRoomAndReturnLobby();
        showToast('Lobiye döndünüz.', 'info');
    }

    function joinRoom(roomId, requiresPassword) {
        if (requiresPassword) {
            pendingJoinRoomId = roomId;
            $('#password-modal').classList.add('active');
            const inp = $('#password-modal-input');
            if (inp) {
                inp.value = '';
                inp.focus();
            }
        } else {
            enterRoom(roomId);
        }
    }

    async function confirmJoinWithPassword() {
        const inp = $('#password-modal-input');
        const pass = inp ? inp.value.trim() : '';
        if (!pass) {
            showToast('Şifre giriniz.', 'error');
            return;
        }
        const rid = pendingJoinRoomId;
        const ok = await Okey101API.verifyRoomPassword(rid, pass);
        if (ok) {
            closePasswordModal();
            if (rid) enterRoom(rid);
        } else {
            showToast('Yanlış şifre!', 'error');
        }
    }

    function closePasswordModal() {
        $('#password-modal').classList.remove('active');
        pendingJoinRoomId = null;
    }

    function deleteRoom(roomId) {
        db.ref('lobiler/' + roomId + '/meta').once('value').then((snap) => {
            const meta = snap.val();
            if (meta && (meta.hasPassword || meta.password)) {
                pendingDeleteRoomId = roomId;
                $('#delete-modal').classList.add('active');
                const inp = $('#delete-modal-input');
                if (inp) {
                    inp.value = '';
                    inp.focus();
                }
            } else {
                if (!confirm('Bu masayı silmek istediğinize emin misiniz?')) return;
                performDelete(roomId);
            }
        });
    }

    async function confirmDeleteWithPassword() {
        const inp = $('#delete-modal-input');
        const pass = inp ? inp.value.trim() : '';
        if (!pass) {
            showToast('Şifre giriniz.', 'error');
            return;
        }
        const rid = pendingDeleteRoomId;
        const ok = await Okey101API.verifyRoomPassword(rid, pass);
        if (ok) {
            closeDeleteModal();
            if (rid) performDelete(rid);
        } else {
            showToast('Yanlış şifre!', 'error');
        }
    }

    function closeDeleteModal() {
        $('#delete-modal').classList.remove('active');
        pendingDeleteRoomId = null;
    }

    function performDelete(roomId) {
        Okey101API.deleteRoom(roomId)
            .then(() => showToast('Masa silindi.', 'success'))
            .catch(err => showToast('Silinemedi: ' + err.message, 'error'));
    }

    /* ============================================
       GAME LOGIC: ROUND, PENALTIES, EDIT, ARCHIVE
       ============================================ */
    function togglePlayerDouble(idx) {
        state.currentRound[`p${idx}`].double = !state.currentRound[`p${idx}`].double;
        MobileBridge.haptic('light');
        saveState();
        patchGameViewInPlace();
    }

    function setMode(mode) {
        state.mode = mode === 'team' ? 'team' : 'single';
        if (currentRoomId) {
            db.ref('lobiler/' + currentRoomId + '/meta/mode').set(state.mode).catch(() => {});
        }
        saveState();
        renderCurrentView();
    }

    function updateSetupPlayer(idx, val) {
        state.players[idx] = val;
        if (playerSaveTimer) clearTimeout(playerSaveTimer);
        playerSaveTimer = setTimeout(() => saveState(), 350);
    }

    function startMatch() {
        if (playerSaveTimer) {
            clearTimeout(playerSaveTimer);
            playerSaveTimer = null;
        }
        state.screen = 'game';
        state.startTime = Date.now();
        MobileBridge.haptic('heavy');
        saveState();
        renderCurrentView();
    }

    function setWinner(val) {
        state.currentRound.winner = String(val);
        MobileBridge.haptic('light');
        saveState();
        patchGameViewInPlace();
    }

    function setWinType(val) {
        if (state.currentRound.winner === '-1') return;
        state.currentRound.winType = val;
        calculateRound();
    }

    function calculateRound() {
        previousState = deepClone(state);

        const winnerIdx = parseInt(state.currentRound.winner, 10);
        const winType = state.currentRound.winType || 'normal';
        const roundScores = [0, 0, 0, 0];
        const winnerWentDouble = winnerIdx >= 0 ? !!state.currentRound[`p${winnerIdx}`].double : false;

        let partnerIdx = -1;
        if (winnerIdx === 0) partnerIdx = 1;
        else if (winnerIdx === 1) partnerIdx = 0;
        else if (winnerIdx === 2) partnerIdx = 3;
        else if (winnerIdx === 3) partnerIdx = 2;

        for (let i = 0; i < 4; i++) {
            const p = state.currentRound[`p${i}`];
            if (i === winnerIdx) {
                roundScores[i] = WIN_SCORES[winType] || WIN_SCORES.normal;
                continue;
            }
            if (state.mode === 'team' && i === partnerIdx) {
                roundScores[i] = 0;
                continue;
            }
            const rawScore = String(p.score || '').trim();
            const basePenalty = rawScore === '' ? SCORE_EMPTY_PENALTY : (parseInt(rawScore, 10) || 0);
            let mult = 1;
            if (p.double) mult *= 2;
            if (winnerWentDouble) mult *= 2;
            mult *= (MULTIPLIERS[winType] || 1);
            roundScores[i] = basePenalty * mult;
        }

        for (let i = 0; i < 4; i++) {
            state.totals[i] = (Number(state.totals[i]) || 0) + roundScores[i];
        }

        const detailText = winnerIdx === -1
            ? 'Kimse Bitemedi'
            : `${getPlayerName(winnerIdx)} (${TYPE_LABELS[winType] || 'Normal'})`;

        if (!Array.isArray(state.history)) state.history = [];
        const roundCount = state.history.filter(h => h.type === 'round').length + 1;

        state.history.push({
            type: 'round',
            id: Okey101API.generateId(),
            roundNum: roundCount,
            scores: roundScores,
            details: detailText,
            winnerIdx: winnerIdx
        });

        state.currentRound = Okey101API.getInitialRound();
        saveState();
        patchGameViewInPlace();
        MobileBridge.haptic('heavy');
        audioManager.play('round_end');
        showUndoToast(`El #${roundCount} hesaplandı!`, 'success');
        AdManager.onRoundCompleted();
    }

    function addPenalty(idx, amt, reason) {
        previousState = deepClone(state);
        state.totals[idx] = (Number(state.totals[idx]) || 0) + amt;
        if (!Array.isArray(state.history)) state.history = [];
        state.history.push({
            type: 'penalty',
            id: Okey101API.generateId(),
            playerIdx: idx,
            amount: amt,
            reason: reason || 'Ceza'
        });
        saveState();
        patchGameViewInPlace();
        MobileBridge.haptic('light');
        audioManager.play('add_penalty');
        const sign = amt >= 0 ? '+' : '';
        showUndoToast(`${getPlayerName(idx)}: ${sign}${amt} puan`, 'warning');
    }

    function askCustomPenalty(idx) {
        pendingPenaltyPlayerIdx = idx;
        const desc = $('#custom-penalty-desc');
        const input = $('#custom-penalty-input');
        if (desc) desc.textContent = `${getPlayerName(idx)} için ceza veya düzeltme puanı seçin:`;
        if (input) input.value = '';
        $('#custom-penalty-modal').classList.add('active');
        if (input) input.focus();
    }

    function quickAddPenalty(amt) {
        if (pendingPenaltyPlayerIdx === null) return;
        const idx = pendingPenaltyPlayerIdx;
        closeCustomPenaltyModal();
        addPenalty(idx, amt, amt < 0 ? 'Düzeltme' : 'Ceza');
    }

    function closeCustomPenaltyModal() {
        $('#custom-penalty-modal').classList.remove('active');
        pendingPenaltyPlayerIdx = null;
    }

    function confirmCustomPenalty() {
        if (pendingPenaltyPlayerIdx === null) return;
        const input = $('#custom-penalty-input');
        const raw = input ? String(input.value).trim() : '';
        if (raw === '' || Number.isNaN(Number(raw))) {
            showToast('Geçerli bir sayı girin.', 'error');
            return;
        }
        const idx = pendingPenaltyPlayerIdx;
        closeCustomPenaltyModal();
        addPenalty(idx, parseInt(raw, 10), 'Özel Ceza');
    }

    function editHistoryEntry(index) {
        const h = state.history && state.history[index];
        if (!h) return;
        editTargetIndex = index;

        const modal = $('#edit-modal');
        const desc = $('#edit-modal-desc');
        const roundWrap = $('#edit-modal-round-wrap');
        const penaltyWrap = $('#edit-modal-penalty-wrap');

        if (h.type === 'round') {
            desc.textContent = `El #${h.roundNum} — bu elde her oyuncuya yazılan puanları güncelleyin.`;
            penaltyWrap.hidden = true;
            roundWrap.hidden = false;
            for (let i = 0; i < 4; i++) {
                const lab = $(`#edit-round-label-${i}`);
                const inp = $(`#edit-round-score-${i}`);
                if (lab) lab.textContent = getPlayerName(i);
                if (inp) inp.value = h.scores[i];
            }
            modal.classList.add('active');
            const first = $('#edit-round-score-0');
            if (first) first.focus();
        } else {
            desc.textContent = `${getPlayerName(h.playerIdx)} — ${h.reason} (mevcut: ${h.amount}).`;
            roundWrap.hidden = true;
            penaltyWrap.hidden = false;
            const pin = $('#edit-modal-input-penalty');
            if (pin) pin.value = h.amount;
            modal.classList.add('active');
            if (pin) pin.focus();
        }
    }

    function confirmEditScore() {
        if (editTargetIndex === null) return;
        const h = state.history[editTargetIndex];
        if (!h) return;

        if (h.type === 'round') {
            const newScores = [];
            for (let i = 0; i < 4; i++) {
                const inp = $(`#edit-round-score-${i}`);
                const raw = inp ? String(inp.value).trim() : '';
                if (raw === '' || Number.isNaN(Number(raw))) {
                    showToast('Her oyuncu için geçerli bir sayı girin.', 'error');
                    return;
                }
                newScores.push(parseInt(raw, 10));
            }
            for (let i = 0; i < 4; i++) {
                state.totals[i] += (newScores[i] - h.scores[i]);
                h.scores[i] = newScores[i];
            }
            showToast('El skorları güncellendi.', 'success');
        } else {
            const pin = $('#edit-modal-input-penalty');
            const raw = pin ? String(pin.value).trim() : '';
            if (raw === '' || Number.isNaN(Number(raw))) {
                showToast('Geçerli bir sayı girin.', 'error');
                return;
            }
            const newAmt = parseInt(raw, 10);
            state.totals[h.playerIdx] += (newAmt - h.amount);
            h.amount = newAmt;
            showToast('Ceza güncellendi.', 'success');
        }

        saveState();
        closeEditModal();
        patchGameViewInPlace();
    }

    function closeEditModal() {
        $('#edit-modal').classList.remove('active');
        $('#edit-modal-round-wrap').hidden = true;
        $('#edit-modal-penalty-wrap').hidden = true;
        editTargetIndex = null;
    }

    function deleteHistoryEntry(index) {
        if (!confirm('Bu kaydı silmek istediğinize emin misiniz? Toplam puanlar güncellenecek.')) return;
        const h = state.history[index];
        if (!h) return;

        if (h.type === 'round') {
            for (let i = 0; i < 4; i++) state.totals[i] -= h.scores[i];
        } else {
            state.totals[h.playerIdx] -= h.amount;
        }
        state.history.splice(index, 1);
        saveState();
        patchGameViewInPlace();
        showToast('Kayıt silindi.', 'info');
    }

    function finishAndArchive() {
        if (!confirm('Maç bitirilip arşive kaydedilecek ve skorlar sıfırlanacak. Emin misiniz?')) return;

        const durationMins = state.startTime ? Math.max(1, Math.floor((Date.now() - state.startTime) / 60000)) : 0;
        if (!Array.isArray(state.archives)) state.archives = [];
        state.archives.push({
            date: new Date().toLocaleString('tr-TR'),
            mode: state.mode,
            players: [...state.players],
            totals: [...state.totals],
            history: deepClone(state.history || []),
            duration: durationMins,
            adisyon: deepClone(state.adisyon || Okey101API.getInitialAdisyon())
        });

        state.screen = 'setup';
        state.startTime = null;
        state.totals = [0, 0, 0, 0];
        state.history = [];
        state.currentRound = Okey101API.getInitialRound();
        state.adisyon = Okey101API.getInitialAdisyon();
        uiState.showScoreboard = false;
        uiState.showCalc = false;
        uiState.showAdisyon = false;

        saveState();
        audioManager.play('game_over');
        showToast('Maç arşive eklendi!', 'success');
        AdManager.onMatchFinished();
        renderCurrentView();
    }

    function getStats(pIdx1, pIdx2) {
        let wins = 0;
        let pens = 0;
        const p2 = pIdx2 === undefined ? -1 : pIdx2;
        (state.history || []).forEach((h) => {
            if (h.type === 'round' && (h.winnerIdx == pIdx1 || h.winnerIdx == p2)) wins++;
            if (h.type === 'penalty' && (h.playerIdx == pIdx1 || h.playerIdx == p2) && h.amount > 0) pens += h.amount;
        });
        return { wins, pens };
    }

    /* ============================================
       DRAWERS, CALCULATOR & ADISYON
       ============================================ */
    function closeAllDrawers() {
        uiState.showScoreboard = false;
        uiState.showCalc = false;
        uiState.showAdisyon = false;
        updateDrawers();
    }

    function toggleScoreboard() {
        uiState.showScoreboard = !uiState.showScoreboard;
        if (uiState.showScoreboard) { uiState.showCalc = false; uiState.showAdisyon = false; }
        updateDrawers();
    }

    function toggleCalc() {
        uiState.showCalc = !uiState.showCalc;
        if (uiState.showCalc) { uiState.showScoreboard = false; uiState.showAdisyon = false; }
        updateDrawers();
    }

    function toggleAdisyon() {
        uiState.showAdisyon = !uiState.showAdisyon;
        if (uiState.showAdisyon) { uiState.showScoreboard = false; uiState.showCalc = false; }
        updateDrawers();
    }

    function updateDrawers() {
        const s = $('#score-drawer');
        const c = $('#calc-drawer');
        const a = $('#adisyon-drawer');
        if (s) s.classList.toggle('open', uiState.showScoreboard);
        if (c) c.classList.toggle('open', uiState.showCalc);
        if (a) a.classList.toggle('open', uiState.showAdisyon);

        const bs = $('#dock-btn-score');
        const bc = $('#dock-btn-calc');
        const ba = $('#dock-btn-adisyon');
        if (bs) bs.classList.toggle('active', uiState.showScoreboard);
        if (bc) bc.classList.toggle('active', uiState.showCalc);
        if (ba) ba.classList.toggle('active', uiState.showAdisyon);
    }

    function calcPress(val) {
        uiState.calcValue += val;
        const disp = $('#calc-display');
        if (disp) disp.value = uiState.calcValue;
    }

    function calcClear() {
        uiState.calcValue = '';
        const disp = $('#calc-display');
        if (disp) disp.value = '';
    }

    function calcEval() {
        const disp = $('#calc-display');
        try {
            const res = safeEvaluateCalc(uiState.calcValue);
            uiState.calcValue = String(res);
            if (disp) disp.value = uiState.calcValue;
        } catch (_) {
            if (disp) disp.value = 'Hata';
            uiState.calcValue = '';
        }
    }

    function getAdisyonTotal() {
        if (!state.adisyon) return 0;
        const itemsTotal = (state.adisyon.items || []).reduce((sum, i) => sum + (i.price * i.qty), 0);
        return itemsTotal + (state.adisyon.customTotal || 0);
    }

    function updateAdisyonQty(itemId, delta) {
        const item = state.adisyon.items.find(i => i.id === itemId);
        if (!item) return;
        item.qty = Math.max(0, item.qty + delta);
        saveState();
        renderAdisyon();
    }

    function updateCustomTotal(val) {
        state.adisyon.customTotal = parseInt(val, 10) || 0;
        saveState();
        renderAdisyon();
    }

    function editAdisyonPrice(itemId) {
        const item = state.adisyon.items.find(i => i.id === itemId);
        if (!item) return;
        pendingAdisyonItemId = itemId;
        $('#adisyon-price-desc').textContent = `${item.name} için yeni birim fiyat girin:`;
        const inp = $('#adisyon-price-input');
        inp.value = item.price;
        $('#adisyon-price-modal').classList.add('active');
        inp.focus();
    }

    function closeAdisyonPriceModal() {
        $('#adisyon-price-modal').classList.remove('active');
        pendingAdisyonItemId = null;
    }

    function confirmAdisyonPriceEdit() {
        if (!pendingAdisyonItemId) return;
        const val = parseInt($('#adisyon-price-input').value, 10);
        if (Number.isNaN(val) || val < 0) {
            showToast('Geçersiz fiyat.', 'error');
            return;
        }
        const item = state.adisyon.items.find(i => i.id === pendingAdisyonItemId);
        if (item) {
            item.price = val;
            saveState();
            renderAdisyon();
            showToast(`${item.name} fiyatı ${val}₺ olarak güncellendi.`, 'success');
        }
        closeAdisyonPriceModal();
    }

    function renderAdisyon() {
        const container = $('#adisyon-content');
        if (!container) return;
        const total = getAdisyonTotal();
        const itemsHtml = (state.adisyon.items || []).map((item) => `
            <div class="adisyon-item">
                <div class="adisyon-icon">${escapeHtml(item.icon)}</div>
                <div class="adisyon-name">${escapeHtml(item.name)}</div>
                <div class="adisyon-price-row">
                    <span>${item.price}₺</span>
                    <button type="button" class="btn-tiny" onclick="editAdisyonPrice('${escapeHtml(item.id)}')" title="Fiyat düzenle">✏️</button>
                </div>
                <div class="adisyon-controls">
                    <button type="button" class="btn-outline btn-sm" onclick="updateAdisyonQty('${escapeHtml(item.id)}', -1)">−</button>
                    <span class="adisyon-qty">${item.qty}</span>
                    <button type="button" class="btn-primary btn-sm" onclick="updateAdisyonQty('${escapeHtml(item.id)}', 1)">+</button>
                </div>
            </div>
        `).join('');

        container.innerHTML = `
            <div class="adisyon-grid">${itemsHtml}</div>
            <div style="margin-bottom: 12px;">
                <input type="number" inputmode="numeric" placeholder="Ekstra tutar (₺)" value="${state.adisyon.customTotal || ''}" onchange="updateCustomTotal(this.value)">
            </div>
            <div class="adisyon-total-bar">
                <strong>Toplam Adisyon</strong>
                <span class="adisyon-total-val">${total}₺</span>
            </div>
        `;
    }

    function updateLiveTimer() {
        if (!state.startTime) return;
        const el = $('#live-timer');
        if (el) el.textContent = formatDuration(Date.now() - state.startTime);
    }

    /* ============================================
       INVITE & SHARE
       ============================================ */
    function getRoomShareUrl() {
        let baseUrl = window.location.origin + window.location.pathname;
        if (window.location.protocol === 'file:') {
            baseUrl = 'https://mskus.github.io/okey-101/';
        }
        return baseUrl + '?room=' + encodeURIComponent(currentRoomId);
    }

    function copyRoomLink() {
        if (!currentRoomId) return;
        const url = getRoomShareUrl();
        const code = state.roomCode || currentRoomId.slice(0, 6).toUpperCase();

        const modal = $('#invite-modal');
        const codeEl = $('#invite-code-value');
        const urlEl = $('#invite-url-text');
        const qrHost = $('#invite-qr-host');

        if (codeEl) codeEl.textContent = code;
        if (urlEl) urlEl.textContent = url;
        if (qrHost) {
            qrHost.innerHTML = '';
            const fallbackQr = () => {
                qrHost.innerHTML = `<img width="180" height="180" alt="Masa QR" src="https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(url)}">`;
            };
            if (typeof QRCode !== 'undefined') {
                try {
                    new QRCode(qrHost, { text: url, width: 180, height: 180 });
                } catch (_) {
                    fallbackQr();
                }
            } else {
                fallbackQr();
            }
        }
        if (modal) modal.classList.add('active');
    }

    function copyRoomCodeFromModal() {
        const code = state.roomCode || currentRoomId;
        copyToClipboard(code, 'Masa kodu kopyalandı!');
    }

    function copyInviteUrlFromModal() {
        copyToClipboard(getRoomShareUrl(), 'Davet linki kopyalandı!');
    }

    async function shareRoomLink() {
        if (!currentRoomId) return;
        const url = getRoomShareUrl();
        const code = state.roomCode || '';
        const shared = await MobileBridge.share({
            title: `${appConfig.site.brandName} — ${state.roomName || 'Okey Masası'}`,
            text: `101 Okey masama katıl!${code ? ' Masa Kodu: ' + code : ''}`,
            url: url
        });
        if (!shared) {
            copyInviteUrlFromModal();
        }
    }

    function closeInviteModal() {
        const modal = $('#invite-modal');
        if (modal) modal.classList.remove('active');
    }

    /* ============================================
       RENDERING: SHARED COMPONENTS
       ============================================ */
    let studioHubConfig = null;

    function getOfficialLinks() {
        if (global.StudioHubClient && typeof global.StudioHubClient.getLinks === 'function') {
            return global.StudioHubClient.getLinks();
        }
        return {
            privacy_policy: 'https://studio.msafakkus.workers.dev/projects/okey-101/privacy-policy',
            terms: 'https://studio.msafakkus.workers.dev/projects/okey-101/terms',
            account_deletion: 'https://studio.msafakkus.workers.dev/projects/okey-101/delete-account',
            download_hub: 'https://studio.msafakkus.workers.dev/projects/okey-101/download'
        };
    }

    function renderAnnouncementBar() {
        const bar = $('#announcement-bar');
        if (!bar) return;

        // 1. Check Dev Studio Hub announcement first
        const hubAnn = studioHubConfig && studioHubConfig.announcement;
        if (hubAnn && hubAnn.active && (hubAnn.title || hubAnn.body)) {
            const text = [hubAnn.title, hubAnn.body].filter(Boolean).join(' — ');
            const safeLink = Okey101API.isSafeUrl(hubAnn.url) ? hubAnn.url.trim() : '';
            bar.hidden = false;
            bar.innerHTML = `
                <span>${escapeHtml(text)}</span>
                ${safeLink ? `<a href="${escapeHtml(safeLink)}" target="_blank" rel="noopener noreferrer">Detaylar →</a>` : ''}
            `;
            return;
        }

        // 2. Fallback to Firebase site announcement
        const site = appConfig.site || {};
        if (site.announcementEnabled && site.announcementText) {
            const safeLink = Okey101API.isSafeUrl(site.announcementUrl) ? site.announcementUrl.trim() : '';
            bar.hidden = false;
            bar.innerHTML = `
                <span>${escapeHtml(site.announcementText)}</span>
                ${safeLink ? `<a href="${escapeHtml(safeLink)}" target="_blank" rel="noopener noreferrer">Detaylar →</a>` : ''}
            `;
        } else {
            bar.hidden = true;
            bar.innerHTML = '';
        }
    }

    function buildFooterHTML() {
        const brand = escapeHtml(appConfig.site.brandName || '101 Matik');
        const year = new Date().getFullYear();
        const isWeb = !MobileBridge.isNative;
        const links = getOfficialLinks();
        return `
            <footer class="site-footer">
                <div class="live-pill">
                    <span class="live-dot" aria-hidden="true"></span>
                    <span>${currentRoomId ? 'Bu Masada:' : 'Aktif Kullanıcı:'}</span>
                    <strong id="active-users-count">${currentRoomId ? activeUsersRoom : activeUsersGlobal}</strong>
                    <span id="active-users-names" style="opacity:0.75;"></span>
                </div>
                <nav class="footer-links" aria-label="Alt Menü">
                    ${isWeb ? '<a href="kurallar.html">101 Kuralları</a>' : '<button type="button" onclick="openStaticPage(\'rules\')">101 Kuralları</button>'}
                    <a href="${escapeHtml(links.privacy_policy)}" target="_blank" rel="noopener noreferrer">Gizlilik Politikası</a>
                    <a href="${escapeHtml(links.terms)}" target="_blank" rel="noopener noreferrer">Kullanım Şartları</a>
                    <a href="${escapeHtml(links.account_deletion)}" target="_blank" rel="noopener noreferrer">Hesap &amp; Veri Silme</a>
                    <a href="${escapeHtml(links.download_hub)}" target="_blank" rel="noopener noreferrer">İndirme Merkezi</a>
                    <button type="button" onclick="openFeedbackModal('feedback')">Hata Bildir / Geri Bildirim</button>
                    <button type="button" onclick="openStaticPage('about')">Ayarlar &amp; Hakkında</button>
                </nav>
                <div>© ${year} ${brand} · v${MobileBridge.version}</div>
            </footer>
        `;
    }

    function buildMobileAppPromoHTML() {
        if (MobileBridge.isNative) return '';
        const m = appConfig.mobile || {};
        if (!m.showAppBanner) return '';
        const hasAndroid = Okey101API.isSafeUrl(m.androidStoreUrl);
        const hasIos = Okey101API.isSafeUrl(m.iosStoreUrl);
        const hasApk = Okey101API.isSafeUrl(m.apkUrl);
        if (!hasAndroid && !hasIos && !hasApk) return '';

        return `
            <section class="app-promo-card" aria-label="Mobil Uygulama">
                <div class="app-promo-left">
                    <div class="app-promo-icon" aria-hidden="true">📱</div>
                    <div>
                        <div class="app-promo-title">${escapeHtml(appConfig.site.brandName)} Mobil Uygulaması</div>
                        <div class="app-promo-desc">Tam ekran, ekran açık tutma ve bildirim desteğiyle daha hızlı deneyim.</div>
                    </div>
                </div>
                <div class="app-promo-actions">
                    ${hasAndroid ? `<a class="btn-primary btn-sm btn-link" href="${escapeHtml(m.androidStoreUrl)}" target="_blank" rel="noopener noreferrer">Google Play</a>` : ''}
                    ${hasIos ? `<a class="btn-secondary btn-sm btn-link" href="${escapeHtml(m.iosStoreUrl)}" target="_blank" rel="noopener noreferrer">App Store</a>` : ''}
                    ${!hasAndroid && hasApk ? `<a class="btn-primary btn-sm btn-link" href="${escapeHtml(m.apkUrl)}" download>Android APK İndir</a>` : ''}
                </div>
            </section>
        `;
    }

    /* ============================================
       RENDERING: LOBBY
       ============================================ */
    function renderLobby() {
        const app = $('#app');
        app.className = 'app-shell';
        const brand = escapeHtml(appConfig.site.brandName || '101 Matik');
        const tagline = escapeHtml(appConfig.site.tagline || 'Canlı 101 Okey Skor & Masa Takip Platformu');

        app.innerHTML = `
            <header class="topbar">
                <div class="topbar-brand" onclick="closeStaticPage()">
                    <img src="logo.png" alt="${brand}" class="topbar-logo">
                    <div class="topbar-title-group">
                        <span class="topbar-title">${brand}</span>
                        <span class="topbar-subtitle">${tagline}</span>
                    </div>
                </div>
                <div class="topbar-actions">
                    <div class="live-pill" title="Şu an sitedeki aktif kullanıcılar">
                        <span class="live-dot" aria-hidden="true"></span>
                        <strong id="active-users-count">${activeUsersGlobal}</strong>
                        <span>çevrimiçi</span>
                    </div>
                    <button type="button" class="btn-outline btn-sm" onclick="openStaticPage('rules')">📜 Kurallar</button>
                    <button type="button" class="btn-outline btn-icon" onclick="toggleTheme()" title="Tema değiştir">${getThemeIcon()}</button>
                    <button type="button" class="btn-outline btn-icon" onclick="toggleMute()" title="Ses aç/kapa">${getMuteIcon()}</button>
                </div>
            </header>

            <section class="lobby-hero">
                <div class="lobby-hero-copy">
                    <h1>Masayı kur, kodu paylaş, anlık takip et.</h1>
                    <p>Masadaki herkes kendi telefonundan bağlanır; skorlar, çarpanlar ve adisyon saniyeler içinde senkronize olur.</p>
                </div>
                <div class="profile-pill">
                    <span aria-hidden="true" style="font-size:18px;">👤</span>
                    <div style="flex:1; min-width:0;">
                        <label class="profile-pill-label" for="user-name-input">Görünen İsminiz</label>
                        <input type="text" id="user-name-input" class="profile-pill-input" maxlength="24" value="${escapeHtml(currentUser)}" onchange="saveUserName(this.value)">
                    </div>
                </div>
            </section>

            <div class="ad-slot-wrapper" data-ad-slot="lobby_top"></div>

            <main class="lobby-grid">
                <div>
                    <section class="card">
                        <div class="card-header">
                            <h2 class="card-title">🔑 Masa Kodu ile Katıl</h2>
                        </div>
                        <div class="form-row">
                            <input type="text" id="join-code-input" class="input-code" maxlength="16" placeholder="ÖRN: A7K9M2" onkeydown="if(event.key==='Enter')joinByRoomCode()">
                            <button type="button" class="btn-primary" onclick="joinByRoomCode()">Katıl</button>
                        </div>
                    </section>

                    <section class="card">
                        <div class="card-header">
                            <h2 class="card-title">➕ Yeni Masa Kur</h2>
                        </div>
                        <div class="form-stack">
                            <input type="text" id="new-room-name" maxlength="40" placeholder="Masa ismi (Örn: Cuma Akşamı)" onkeydown="if(event.key==='Enter')createRoom()">
                            <div class="segmented" role="group" aria-label="Oyun Modu">
                                <button type="button" class="segmented-btn ${createRoomMode === 'single' ? 'active' : ''}" onclick="setCreateRoomMode('single')">Tekli Oyun</button>
                                <button type="button" class="segmented-btn ${createRoomMode === 'team' ? 'active' : ''}" onclick="setCreateRoomMode('team')">Eşli Oyun</button>
                            </div>
                            <input type="password" id="new-room-pass" maxlength="32" placeholder="Masa şifresi (Opsiyonel — açık bırakılabilir)" onkeydown="if(event.key==='Enter')createRoom()">
                            <button type="button" class="btn-primary btn-block" onclick="createRoom()">Masayı Oluştur</button>
                        </div>
                    </section>
                </div>

                <div>
                    <section class="card">
                        <div class="card-header">
                            <h2 class="card-title">
                                <span class="live-dot live-dot--red" aria-hidden="true"></span>
                                Aktif Masalar
                            </h2>
                            <span class="card-subtitle" id="rooms-count-label">Canlı</span>
                        </div>

                        <div class="rooms-toolbar">
                            <input type="search" id="room-search-input" placeholder="Masa adı, kurucu veya kod ara..." value="${escapeHtml(lobbySearchQuery)}" oninput="onLobbySearch(this.value)">
                            <div class="filter-pills">
                                <button type="button" class="filter-pill ${lobbyFilter === 'all' ? 'active' : ''}" onclick="setLobbyFilter('all')">Tümü</button>
                                <button type="button" class="filter-pill ${lobbyFilter === 'open' ? 'active' : ''}" onclick="setLobbyFilter('open')">Herkese Açık</button>
                                <button type="button" class="filter-pill ${lobbyFilter === 'locked' ? 'active' : ''}" onclick="setLobbyFilter('locked')">Şifreli</button>
                                <button type="button" class="filter-pill ${lobbyFilter === 'playing' ? 'active' : ''}" onclick="setLobbyFilter('playing')">Oyunda</button>
                            </div>
                        </div>

                        <div id="room-list" class="room-list">
                            <div class="empty-state">Masalar yükleniyor...</div>
                        </div>
                    </section>
                </div>
            </main>

            <div class="ad-slot-wrapper" data-ad-slot="lobby_mid"></div>

            ${buildMobileAppPromoHTML()}

            <section class="card prose-card" aria-label="101 Okey Yazboz Hakkında">
                <h2 style="font-size:16px; margin-bottom:8px;">101 Matik — Canlı 101 Okey Yazboz &amp; Skor Hesaplama</h2>
                <p style="font-size:13px; margin-bottom:10px;">
                    101 Matik ile masadaki 4 arkadaş aynı anda kendi telefonundan bağlanıp tekli veya eşli 101 Okey skorlarını, çift açma (x2), okeyle bitiş (x2), elden bitiş (x2), elden+okey (x4) çarpanlarını ve masa adisyonunu hatasız takip edebilir.
                    Detaylı ceza ve puanlama tablosu için <a href="kurallar.html" class="link-inline">101 Okey Kuralları Rehberi</a> sayfasını inceleyebilirsiniz.
                </p>
            </section>

            ${buildFooterHTML()}
        `;

        loadRoomList();
        AdManager.refreshAllSlots();
    }

    function setCreateRoomMode(mode) {
        createRoomMode = mode === 'team' ? 'team' : 'single';
        document.querySelectorAll('.segmented-btn').forEach((btn, idx) => {
            btn.classList.toggle('active', (idx === 0 && createRoomMode === 'single') || (idx === 1 && createRoomMode === 'team'));
        });
    }

    function onLobbySearch(val) {
        lobbySearchQuery = String(val || '').trim().toLowerCase();
        paintRoomList();
    }

    function setLobbyFilter(filter) {
        lobbyFilter = filter;
        document.querySelectorAll('.filter-pill').forEach((btn) => {
            const target = btn.getAttribute('onclick') || '';
            btn.classList.toggle('active', target.includes(`'${filter}'`));
        });
        paintRoomList();
    }

    let lobbyCleanupTimer = null;

    function pruneExpiredCachedRooms() {
        const now = Date.now();
        const stillActive = [];
        let removedAny = false;
        cachedRooms.forEach((room) => {
            if (Okey101API.isRoomExpired(room, now)) {
                Okey101API.deleteRoom(room.id).catch(() => {});
                removedAny = true;
            } else {
                stillActive.push(room);
            }
        });
        if (removedAny) {
            cachedRooms = stillActive;
            paintRoomList();
        }
    }

    function loadRoomList() {
        detachLobbyList();
        lobbyListRef = db.ref('lobiler');
        lobbyListRef.on('value', (snap) => {
            const rooms = snap.val() || {};
            const now = Date.now();
            const list = [];

            Object.entries(rooms).forEach(([id, data]) => {
                if (Okey101API.isRoomExpired(data, now)) {
                    Okey101API.deleteRoom(id).catch(() => {});
                    return;
                }
                list.push({ id, ...data });
            });

            list.sort((a, b) => ((b.meta && b.meta.createdAt) || 0) - ((a.meta && a.meta.createdAt) || 0));
            cachedRooms = list;
            paintRoomList();
        });

        if (lobbyCleanupTimer) clearInterval(lobbyCleanupTimer);
        lobbyCleanupTimer = setInterval(pruneExpiredCachedRooms, 60000);
    }

    function paintRoomList() {
        const listEl = $('#room-list');
        if (!listEl) return;

        const filtered = cachedRooms.filter((room) => {
            const hasPass = !!(room.meta && (room.meta.hasPassword || room.meta.password));
            const isPlaying = room.state && room.state.screen === 'game';
            if (lobbyFilter === 'open' && hasPass) return false;
            if (lobbyFilter === 'locked' && !hasPass) return false;
            if (lobbyFilter === 'playing' && !isPlaying) return false;

            if (lobbySearchQuery) {
                const hay = [
                    room.meta && room.meta.name,
                    room.meta && room.meta.createdBy,
                    room.meta && room.meta.code
                ].filter(Boolean).join(' ').toLowerCase();
                if (!hay.includes(lobbySearchQuery)) return false;
            }
            return true;
        });

        const countLabel = $('#rooms-count-label');
        if (countLabel) countLabel.textContent = `${filtered.length} masa`;

        if (filtered.length === 0) {
            listEl.innerHTML = `
                <div class="empty-state">
                    <span class="empty-state-icon">🃏</span>
                    <p>${cachedRooms.length === 0 ? 'Henüz açık masa yok. İlk masayı soldan hemen kurabilirsiniz.' : 'Aramanıza uygun masa bulunamadı.'}</p>
                </div>
            `;
            return;
        }

        listEl.innerHTML = filtered.map((room) => {
            const meta = room.meta || {};
            const hasPass = !!(meta.hasPassword || meta.password);
            const onlineCount = room.onlineUsers ? Object.keys(room.onlineUsers).length : 0;
            const isOwner = meta.createdBy === currentUser;
            const isPlaying = room.state && room.state.screen === 'game';
            const modeLabel = (room.state && room.state.mode === 'team') || meta.mode === 'team' ? 'Eşli' : 'Tekli';
            const code = meta.code ? escapeHtml(meta.code) : '';
            const timeStr = meta.createdAt
                ? new Date(meta.createdAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
                : '';

            return `
                <article class="room-card" onclick="joinRoom('${escapeHtml(room.id)}', ${hasPass ? 'true' : 'false'})">
                    <div class="room-card-info">
                        <div class="room-card-title-row">
                            <span class="room-card-name">${escapeHtml(meta.name || 'İsimsiz Masa')}</span>
                            ${hasPass ? '<span class="room-badge">🔒 Şifreli</span>' : ''}
                            <span class="room-badge ${isPlaying ? 'room-badge--live' : ''}">${isPlaying ? 'Oyunda' : 'Hazırlık'}</span>
                            <span class="room-badge">${modeLabel}</span>
                            ${code ? `<span class="room-badge room-badge--code">${code}</span>` : ''}
                        </div>
                        <div class="room-card-meta">
                            <span>Kurucu: ${escapeHtml(meta.createdBy || 'Misafir')}</span>
                            <span>·</span>
                            <span>👥 ${onlineCount}</span>
                            ${timeStr ? `<span>·</span><span>${timeStr}</span>` : ''}
                        </div>
                    </div>
                    <div class="room-card-actions">
                        ${isOwner ? `<button type="button" class="btn-danger-soft btn-sm" onclick="event.stopPropagation(); deleteRoom('${escapeHtml(room.id)}')" title="Masayı Sil">🗑️</button>` : ''}
                        <span class="btn-primary btn-sm">Katıl</span>
                    </div>
                </article>
            `;
        }).join('');
    }

    /* ============================================
       RENDERING: SETUP SCREEN
       ============================================ */
    function renderSetupScreen() {
        const app = $('#app');
        app.className = 'app-shell app-shell--game';
        const roomName = escapeHtml(state.roomName || 'Masa');
        const roomCode = escapeHtml(state.roomCode || '');

        const archivesHTML = (!state.archives || state.archives.length === 0)
            ? '<p class="card-subtitle" style="text-align:center; padding:12px 0;">Bu masada henüz tamamlanmış maç yok.</p>'
            : state.archives.slice().reverse().map((a) => {
                const isTeam = a.mode === 'team';
                const totals = a.totals || [0, 0, 0, 0];
                const tA = totals[0] + totals[1];
                const tB = totals[2] + totals[3];
                let winnerText = '';
                if (isTeam) {
                    winnerText = tA < tB ? `🏆 ${escapeHtml(getArchiveTeamName(a, 0))}`
                        : tB < tA ? `🏆 ${escapeHtml(getArchiveTeamName(a, 1))}` : '🤝 Berabere';
                } else {
                    const min = Math.min(...totals);
                    const wIdx = totals.indexOf(min);
                    winnerText = `🏆 ${escapeHtml((a.players && a.players[wIdx]) || ('Oyuncu ' + (wIdx + 1)))}`;
                }
                const adTotal = a.adisyon
                    ? (a.adisyon.items || []).reduce((s, i) => s + (i.price * i.qty), 0) + (a.adisyon.customTotal || 0)
                    : 0;

                return `
                    <div class="archive-item">
                        <div class="archive-item-head">
                            <strong>${escapeHtml(a.date || '')} (${a.duration || 0} dk)</strong>
                            <strong>${winnerText}</strong>
                        </div>
                        <div>
                            ${isTeam
                                ? `<span class="text-team-a">${escapeHtml(getArchiveTeamName(a, 0))}: ${tA}</span> · <span class="text-team-b">${escapeHtml(getArchiveTeamName(a, 1))}: ${tB}</span>`
                                : totals.join(' · ')}
                        </div>
                        ${adTotal > 0 ? `<div style="margin-top:4px; color:var(--text-muted); font-size:12px;">🧾 Adisyon: ${adTotal}₺</div>` : ''}
                    </div>
                `;
            }).join('');

        app.innerHTML = `
            <header class="game-topbar">
                <div class="game-topbar-left">
                    <img src="logo.png" alt="101 Matik" class="topbar-logo" style="width:32px; height:32px;">
                    <div class="room-title-block">
                        <div class="room-title-text">${roomName}</div>
                        ${roomCode ? `<div class="room-code-mini">Kod: ${roomCode}</div>` : ''}
                    </div>
                </div>
                <div class="game-topbar-right">
                    <button type="button" class="btn-primary btn-sm" onclick="copyRoomLink()">🔗 Davet</button>
                    <button type="button" class="btn-outline btn-icon" onclick="toggleTheme()" title="Tema">${getThemeIcon()}</button>
                    <button type="button" class="btn-danger-soft btn-sm" onclick="leaveRoom()">Çık</button>
                </div>
            </header>

            <section class="card">
                <div class="card-header">
                    <h2 class="card-title">🎮 Masa Hazırlığı</h2>
                    <span class="card-subtitle">Oyuncuları belirleyin</span>
                </div>

                <div class="segmented" style="margin-bottom:14px;">
                    <button type="button" class="segmented-btn ${state.mode === 'single' ? 'active' : ''}" onclick="setMode('single')">Tekli Oyun</button>
                    <button type="button" class="segmented-btn ${state.mode === 'team' ? 'active' : ''}" onclick="setMode('team')">Eşli Oyun (1-2 / 3-4)</button>
                </div>

                ${state.mode === 'team' ? `
                    <div class="setup-groups">
                        <div class="setup-group">
                            <div class="setup-group-label text-team-a">1. Takım</div>
                            <input type="text" maxlength="20" value="${escapeHtml(state.players[0])}" oninput="updateSetupPlayer(0, this.value)" placeholder="1. Oyuncu (opsiyonel)">
                            <input type="text" maxlength="20" value="${escapeHtml(state.players[1])}" oninput="updateSetupPlayer(1, this.value)" placeholder="2. Oyuncu (opsiyonel)">
                        </div>
                        <div class="setup-group">
                            <div class="setup-group-label text-team-b">2. Takım</div>
                            <input type="text" maxlength="20" value="${escapeHtml(state.players[2])}" oninput="updateSetupPlayer(2, this.value)" placeholder="3. Oyuncu (opsiyonel)">
                            <input type="text" maxlength="20" value="${escapeHtml(state.players[3])}" oninput="updateSetupPlayer(3, this.value)" placeholder="4. Oyuncu (opsiyonel)">
                        </div>
                    </div>
                ` : `
                    <div class="form-stack" style="margin-bottom:14px;">
                        ${[0, 1, 2, 3].map((i) => `
                            <input type="text" maxlength="20" value="${escapeHtml(state.players[i])}" oninput="updateSetupPlayer(${i}, this.value)" placeholder="${i + 1}. Oyuncu ismi (boş bırakılabilir)">
                        `).join('')}
                    </div>
                `}

                <button type="button" class="btn-primary btn-block" onclick="startMatch()">Masayı Başlat</button>
            </section>

            <section class="card">
                <div class="card-header">
                    <h2 class="card-title">📦 Masa Arşivi</h2>
                </div>
                ${archivesHTML}
            </section>

            ${buildFooterHTML()}
        `;

        updateOnlineCounters();
    }

    /* ============================================
       RENDERING: GAME SCREEN (FOCUS-SAFE)
       ============================================ */
    function buildLiveScoreStripHTML() {
        if (state.mode === 'team') {
            const tA = state.totals[0] + state.totals[1];
            const tB = state.totals[2] + state.totals[3];
            return `
                <div class="live-score-strip live-score-strip--team">
                    <div class="strip-tile ${tA < tB ? 'strip-tile--lead' : ''}">
                        <div class="strip-tile-name text-team-a">${escapeHtml(getTeamName(0))}${tA < tB ? ' 🏆' : ''}</div>
                        <div class="strip-tile-val">${tA}</div>
                    </div>
                    <div class="strip-tile ${tB < tA ? 'strip-tile--lead' : ''}">
                        <div class="strip-tile-name text-team-b">${escapeHtml(getTeamName(1))}${tB < tA ? ' 🏆' : ''}</div>
                        <div class="strip-tile-val">${tB}</div>
                    </div>
                </div>
            `;
        }
        const minVal = Math.min(...state.totals);
        return `
            <div class="live-score-strip">
                ${[0, 1, 2, 3].map((i) => `
                    <div class="strip-tile ${state.totals[i] === minVal ? 'strip-tile--lead' : ''}">
                        <div class="strip-tile-name">${escapeHtml(getPlayerName(i))}</div>
                        <div class="strip-tile-val">${state.totals[i]}</div>
                    </div>
                `).join('')}
            </div>
        `;
    }

    function buildScoreboardHTML() {
        if (state.mode === 'team') {
            const tA = state.totals[0] + state.totals[1];
            const tB = state.totals[2] + state.totals[3];
            const diff = Math.abs(tA - tB);
            let mvpIdx = 0;
            for (let j = 1; j < 4; j++) {
                if (state.totals[j] < state.totals[mvpIdx]) mvpIdx = j;
            }
            const cards = [0, 1, 2, 3].map((i) => {
                const s = getStats(i);
                const isMvp = i === mvpIdx;
                const d = state.totals[i] - state.totals[mvpIdx];
                return `
                    <div class="sb-player-card">
                        <div class="sb-player-head">
                            <strong class="${i < 2 ? 'text-team-a' : 'text-team-b'}">${escapeHtml(getPlayerName(i))}${isMvp ? ' 👑' : ''}</strong>
                            <span class="sb-player-total">${state.totals[i]}</span>
                        </div>
                        <div class="sb-stat-line"><span>Biten El</span><strong>${s.wins}</strong></div>
                        <div class="sb-stat-line"><span>Ceza</span><strong>${s.pens}</strong></div>
                        <div class="sb-stat-line"><span>MVP Farkı</span><strong>${d === 0 ? 'Lider' : '+' + d}</strong></div>
                    </div>
                `;
            }).join('');

            return `
                <div class="sb-team-banner">
                    <div class="sb-team-box sb-team-box--a">
                        <div class="text-team-a" style="font-size:12px; font-weight:700;">1. Takım (${escapeHtml(getTeamName(0))})</div>
                        <span class="sb-team-score">${tA}</span>
                    </div>
                    <div class="sb-team-box sb-team-box--b">
                        <div class="text-team-b" style="font-size:12px; font-weight:700;">2. Takım (${escapeHtml(getTeamName(1))})</div>
                        <span class="sb-team-score">${tB}</span>
                    </div>
                </div>
                <div class="sb-diff-pill">${tA === tB ? 'Takımlar berabere' : `Fark: ${diff} puan · ${tA < tB ? '1. Takım' : '2. Takım'} önde`}</div>
                <div class="sb-players-grid">${cards}</div>
            `;
        }

        let mvpIdx = 0;
        for (let j = 1; j < 4; j++) {
            if (state.totals[j] < state.totals[mvpIdx]) mvpIdx = j;
        }
        return `
            <div class="sb-players-grid">
                ${[0, 1, 2, 3].map((i) => {
                    const s = getStats(i);
                    const isMvp = i === mvpIdx;
                    const d = state.totals[i] - state.totals[mvpIdx];
                    return `
                        <div class="sb-player-card">
                            <div class="sb-player-head">
                                <strong>${escapeHtml(getPlayerName(i))}${isMvp ? ' 👑' : ''}</strong>
                                <span class="sb-player-total">${state.totals[i]}</span>
                            </div>
                            <div class="sb-stat-line"><span>Biten El</span><strong>${s.wins}</strong></div>
                            <div class="sb-stat-line"><span>Ceza</span><strong>${s.pens}</strong></div>
                            <div class="sb-stat-line"><span>Lider Farkı</span><strong>${d === 0 ? 'Lider' : '+' + d}</strong></div>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    function buildHistoryRowsHTML() {
        const hist = state.history || [];
        if (hist.length === 0) {
            return '<tr><td colspan="6" style="text-align:center; padding:18px; color:var(--text-muted);">Henüz el kaydedilmedi.</td></tr>';
        }
        return hist.slice().reverse().map((h, revIdx) => {
            const realIdx = hist.length - 1 - revIdx;
            if (h.type === 'round') {
                const rowClass = (state.mode === 'team' && h.winnerIdx >= 0)
                    ? (h.winnerIdx < 2 ? 'history-row-team-a' : 'history-row-team-b')
                    : '';
                // Strip any legacy HTML tags if reading old Firebase records
                const cleanDetail = String(h.details || '').replace(/<[^>]*>/g, '');
                return `
                    <tr class="${rowClass}">
                        <td>
                            <strong>#${h.roundNum}</strong>
                            <span class="history-detail">${escapeHtml(cleanDetail)}</span>
                        </td>
                        ${(h.scores || [0, 0, 0, 0]).map(sc => `<td>${sc}</td>`).join('')}
                        <td>
                            <div class="history-actions">
                                <button type="button" class="btn-tiny" onclick="editHistoryEntry(${realIdx})" title="Düzenle">✏️</button>
                                <button type="button" class="btn-tiny" onclick="deleteHistoryEntry(${realIdx})" title="Sil">🗑️</button>
                            </div>
                        </td>
                    </tr>
                `;
            }
            return `
                <tr class="history-row-penalty">
                    <td colspan="5">
                        <strong>${escapeHtml(getPlayerName(h.playerIdx))}</strong>: ${h.amount >= 0 ? '+' : ''}${h.amount} (${escapeHtml(h.reason || 'Ceza')})
                    </td>
                    <td>
                        <div class="history-actions">
                            <button type="button" class="btn-tiny" onclick="editHistoryEntry(${realIdx})" title="Düzenle">✏️</button>
                            <button type="button" class="btn-tiny" onclick="deleteHistoryEntry(${realIdx})" title="Sil">🗑️</button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    }

    function buildFinishControlsHTML() {
        const winner = state.currentRound.winner;
        const winType = state.currentRound.winType;
        const clsA = state.mode === 'team' ? 'team-a-tint' : '';
        const clsB = state.mode === 'team' ? 'team-b-tint' : '';
        const hasWinner = winner === '0' || winner === '1' || winner === '2' || winner === '3';

        return `
            <div class="section-label">1. Kim Bitti?</div>
            <div class="winner-grid">
                <button type="button" class="btn-select ${clsA} ${winner === '0' ? 'active' : ''}" onclick="setWinner('0')">${escapeHtml(getPlayerName(0))}</button>
                <button type="button" class="btn-select ${clsA} ${winner === '1' ? 'active' : ''}" onclick="setWinner('1')">${escapeHtml(getPlayerName(1))}</button>
                <button type="button" class="btn-select ${clsB} ${winner === '2' ? 'active' : ''}" onclick="setWinner('2')">${escapeHtml(getPlayerName(2))}</button>
                <button type="button" class="btn-select ${clsB} ${winner === '3' ? 'active' : ''}" onclick="setWinner('3')">${escapeHtml(getPlayerName(3))}</button>
            </div>

            <div style="${hasWinner ? '' : 'opacity:0.45; pointer-events:none;'}">
                <div class="section-label" style="margin-top:14px;">2. Nasıl Bitti? ${hasWinner ? '(Seçince Hesaplanır)' : '(Önce biten oyuncuyu seçin)'}</div>
                <div class="win-type-grid">
                    <button type="button" class="btn-select ${winType === 'normal' ? 'active' : ''}" onclick="setWinType('normal')">Normal (−101)</button>
                    <button type="button" class="btn-select ${winType === 'joker' ? 'active' : ''}" onclick="setWinType('joker')">Joker (−202)</button>
                    <button type="button" class="btn-select ${winType === 'elden' ? 'active' : ''}" onclick="setWinType('elden')">Elden (−202)</button>
                    <button type="button" class="btn-select ${winType === 'elden_joker' ? 'active' : ''}" onclick="setWinType('elden_joker')">Elden+Jkr (−404)</button>
                </div>
            </div>
        `;
    }

    function renderGameScreen() {
        const app = $('#app');
        app.className = 'app-shell app-shell--game';
        const roomName = escapeHtml(state.roomName || 'Masa');
        const roomCode = escapeHtml(state.roomCode || '');

        app.innerHTML = `
            <div id="game-view-root">
                <header class="game-topbar">
                    <div class="game-topbar-left">
                        <span class="live-timer" id="live-timer">00:00</span>
                        <div class="room-title-block">
                            <div class="room-title-text">${roomName}</div>
                            ${roomCode ? `<div class="room-code-mini">Kod: ${roomCode}</div>` : ''}
                        </div>
                    </div>
                    <div class="game-topbar-right">
                        <button type="button" class="btn-primary btn-sm" onclick="copyRoomLink()">🔗 Davet</button>
                        <div class="settings-dropdown">
                            <button type="button" class="btn-outline btn-icon" onclick="toggleSettingsMenu(event)" aria-label="Menü">☰</button>
                            <div id="settings-menu" class="settings-menu-content">
                                <button type="button" class="menu-item" onclick="copyRoomLink()">🔗 Masa Daveti / QR</button>
                                <button type="button" class="menu-item" onclick="toggleTheme()">${getThemeIcon()} Tema Değiştir</button>
                                <button type="button" class="menu-item" onclick="toggleMute()">${getMuteIcon()} Ses Aç/Kapa</button>
                                <button type="button" class="menu-item" onclick="openStaticPage('rules')">📜 101 Kuralları</button>
                                <button type="button" class="menu-item" onclick="openStaticPage('about')">ℹ️ Ayarlar &amp; Hakkında</button>
                                <button type="button" class="menu-item" onclick="openFeedbackModal('bug_report')">🐞 Hata Bildir / Geri Bildirim</button>
                                <div class="menu-divider"></div>
                                <button type="button" class="menu-item danger" onclick="leaveRoom()">🚪 Masadan Ayrıl</button>
                            </div>
                        </div>
                    </div>
                </header>

                <div id="live-score-strip-host">${buildLiveScoreStripHTML()}</div>

                <section class="card">
                    <div class="players-grid">
                        ${[0, 1, 2, 3].map((i) => `
                            <div class="player-card ${state.mode === 'team' ? (i < 2 ? 'player-card--team-a' : 'player-card--team-b') : ''}">
                                <div class="player-card-head">
                                    <span class="player-card-name ${state.mode === 'team' ? (i < 2 ? 'text-team-a' : 'text-team-b') : ''}">${escapeHtml(getPlayerName(i))}</span>
                                    <span class="player-card-total" id="p-total-${i}">${state.totals[i]}</span>
                                </div>
                                <input type="number" inputmode="numeric" class="score-input" id="score-input-${i}" placeholder="202" value="${escapeHtml(state.currentRound[`p${i}`].score)}" oninput="onScoreInput(${i}, this.value)" onblur="saveState()">
                                <div class="player-actions-row">
                                    <button type="button" id="double-btn-${i}" class="btn-toggle ${state.currentRound[`p${i}`].double ? 'active' : ''}" onclick="togglePlayerDouble(${i})">Çift x2</button>
                                    <button type="button" class="btn-danger-soft btn-sm" style="padding:8px 6px; font-size:12px;" onclick="askCustomPenalty(${i})">Ceza</button>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </section>

                <section class="card finish-card" id="finish-controls-host">
                    ${buildFinishControlsHTML()}
                </section>

                <section class="card">
                    <div class="card-header">
                        <h2 class="card-title">📜 El Geçmişi</h2>
                        <button type="button" class="btn-danger-soft btn-sm" onclick="finishAndArchive()">Maçı Bitir</button>
                    </div>
                    <div class="table-wrap">
                        <table class="history-table">
                            <thead>
                                <tr>
                                    <th>El</th>
                                    ${[0, 1, 2, 3].map(i => `<th>${escapeHtml(getPlayerName(i).slice(0, 7))}</th>`).join('')}
                                    <th>İşlem</th>
                                </tr>
                            </thead>
                            <tbody id="history-tbody">${buildHistoryRowsHTML()}</tbody>
                        </table>
                    </div>
                </section>

                <section class="card">
                    <div class="card-header">
                        <h2 class="card-title">💬 Masa Sohbeti</h2>
                    </div>
                    <div id="game-chat-messages" class="chat-messages" aria-live="polite"></div>
                    <div class="form-row">
                        <input type="text" id="game-chat-input" maxlength="500" placeholder="Mesaj yazın..." autocomplete="off" onkeydown="if(event.key==='Enter'){event.preventDefault();sendChatMessage();}">
                        <button type="button" class="btn-primary" onclick="sendChatMessage()">Gönder</button>
                    </div>
                </section>

                <div class="ad-slot-wrapper" data-ad-slot="game_bottom"></div>

                ${buildFooterHTML()}

                <!-- Drawers -->
                <div id="calc-drawer" class="bottom-drawer ${uiState.showCalc ? 'open' : ''}">
                    <div class="drawer-header">
                        <strong>🧮 Hesap Makinesi</strong>
                        <button type="button" class="btn-outline btn-sm" onclick="closeAllDrawers()">Kapat</button>
                    </div>
                    <input type="text" id="calc-display" class="calc-display" value="${escapeHtml(uiState.calcValue)}" readonly>
                    <div class="calc-grid">
                        <button type="button" class="calc-btn" onclick="calcPress('7')">7</button>
                        <button type="button" class="calc-btn" onclick="calcPress('8')">8</button>
                        <button type="button" class="calc-btn" onclick="calcPress('9')">9</button>
                        <button type="button" class="calc-btn calc-btn-op" onclick="calcPress('/')">÷</button>
                        <button type="button" class="calc-btn" onclick="calcPress('4')">4</button>
                        <button type="button" class="calc-btn" onclick="calcPress('5')">5</button>
                        <button type="button" class="calc-btn" onclick="calcPress('6')">6</button>
                        <button type="button" class="calc-btn calc-btn-op" onclick="calcPress('*')">×</button>
                        <button type="button" class="calc-btn" onclick="calcPress('1')">1</button>
                        <button type="button" class="calc-btn" onclick="calcPress('2')">2</button>
                        <button type="button" class="calc-btn" onclick="calcPress('3')">3</button>
                        <button type="button" class="calc-btn calc-btn-op" onclick="calcPress('-')">−</button>
                        <button type="button" class="calc-btn calc-btn-c" onclick="calcClear()">C</button>
                        <button type="button" class="calc-btn" onclick="calcPress('0')">0</button>
                        <button type="button" class="calc-btn calc-btn-eq" onclick="calcEval()">=</button>
                        <button type="button" class="calc-btn calc-btn-op" onclick="calcPress('+')">+</button>
                    </div>
                </div>

                <div id="score-drawer" class="bottom-drawer ${uiState.showScoreboard ? 'open' : ''}">
                    <div class="drawer-header">
                        <strong>📊 Detaylı Skor Tablosu</strong>
                        <button type="button" class="btn-outline btn-sm" onclick="closeAllDrawers()">Kapat</button>
                    </div>
                    <div id="scoreboard-drawer-body">${buildScoreboardHTML()}</div>
                </div>

                <div id="adisyon-drawer" class="bottom-drawer ${uiState.showAdisyon ? 'open' : ''}">
                    <div class="drawer-header">
                        <strong>🧾 Masa Adisyonu</strong>
                        <button type="button" class="btn-outline btn-sm" onclick="closeAllDrawers()">Kapat</button>
                    </div>
                    <div id="adisyon-content"></div>
                </div>

                <nav class="drawer-bar" aria-label="Oyun Araçları">
                    <button type="button" id="dock-btn-calc" class="drawer-bar-btn ${uiState.showCalc ? 'active' : ''}" onclick="toggleCalc()">🧮 Hesap</button>
                    <button type="button" id="dock-btn-adisyon" class="drawer-bar-btn ${uiState.showAdisyon ? 'active' : ''}" onclick="toggleAdisyon()">🧾 Adisyon</button>
                    <button type="button" id="dock-btn-score" class="drawer-bar-btn ${uiState.showScoreboard ? 'active' : ''}" onclick="toggleScoreboard()">📊 Skorlar</button>
                </nav>
            </div>
        `;

        updateLiveTimer();
        renderAdisyon();
        updateOnlineCounters();
        attachChat(currentRoomId);
        AdManager.refreshAllSlots();
    }

    function patchGameViewInPlace() {
        const stripHost = $('#live-score-strip-host');
        if (stripHost) stripHost.innerHTML = buildLiveScoreStripHTML();

        for (let i = 0; i < 4; i++) {
            const totalEl = $(`#p-total-${i}`);
            if (totalEl) totalEl.textContent = String(state.totals[i]);

            const inp = $(`#score-input-${i}`);
            if (inp && document.activeElement !== inp) {
                inp.value = state.currentRound[`p${i}`].score || '';
            }

            const dblBtn = $(`#double-btn-${i}`);
            if (dblBtn) dblBtn.classList.toggle('active', !!state.currentRound[`p${i}`].double);
        }

        const finishHost = $('#finish-controls-host');
        if (finishHost) finishHost.innerHTML = buildFinishControlsHTML();

        const histBody = $('#history-tbody');
        if (histBody) histBody.innerHTML = buildHistoryRowsHTML();

        const sbBody = $('#scoreboard-drawer-body');
        if (sbBody) sbBody.innerHTML = buildScoreboardHTML();

        renderAdisyon();
        updateDrawers();
        updateLiveTimer();
    }

    function onScoreInput(idx, val) {
        state.currentRound[`p${idx}`].score = val;
    }

    /* ============================================
       RENDERING: STATIC & LEGAL PAGES (ADSENSE READY)
       ============================================ */
    function openStaticPage(page) {
        localView = page;
        renderCurrentView();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function closeStaticPage() {
        localView = null;
        renderCurrentView();
    }

    function renderStaticPage(page) {
        const app = $('#app');
        app.className = 'app-shell app-shell--game';
        const brand = escapeHtml(appConfig.site.brandName || '101 Matik');
        const email = escapeHtml(appConfig.site.contactEmail || 'destek@101matik.com');

        let title = '101 Okey Rehberi';
        let bodyHtml = '';

        if (page === 'rules') {
            title = '101 Okey Kuralları & Puanlama Rehberi';
            bodyHtml = `
                <h2>101 Okey Nasıl Oynanır?</h2>
                <p>101 Okey, 106 taş ve 4 oyuncu (tekli veya 2'şerli eşli) ile oynanan strateji ve dikkat oyunudur. Amaç, eldeki taşları kurallı perler haline getirerek yere açmak ve oyun sonunda <strong>en düşük ceza puanına</strong> sahip olmaktır.</p>

                <h3>1. Taş Dağıtımı</h3>
                <p>Dağıtıcı her oyuncuya 21 taş, kendisine ise 22 taş dağıtır. 22 taşı olan oyuncu taş çekmeden bir taş atarak eli başlatır.</p>

                <h3>2. Eli Açma (101 Kuralı ve Çift)</h3>
                <ul>
                    <li><strong>Seri Açma:</strong> Yere açılan perlerin sayısal toplamı en az <strong>101</strong> olmalıdır.</li>
                    <li><strong>Çift Açma:</strong> Elde en az <strong>5 çift</strong> varsa çift olarak açılabilir. Çift giden oyuncunun cezası x2 çarpılır.</li>
                    <li><strong>Katlamalı Oyun:</strong> Bir oyuncu yere açtığında sonraki oyuncunun açabilmesi için bir önceki toplamdan en az 1 puan fazla açması gerekir.</li>
                </ul>

                <div class="ad-slot-wrapper" data-ad-slot="rules_mid"></div>

                <h3>3. Ceza Puanları Tablosu</h3>
                <table class="prose-table">
                    <thead><tr><th>Durum</th><th>Ceza Puanı</th></tr></thead>
                    <tbody>
                        <tr><td>Elini açan oyuncunun elinde kalan taşlar</td><td>Taşların sayı değerleri toplamı</td></tr>
                        <tr><td>Hiç el açamayan oyuncu</td><td>+202 Puan</td></tr>
                        <tr><td>Çift gidip elini açamayan oyuncu</td><td>+404 Puan</td></tr>
                        <tr><td>Yere işlek taş veya Okey (Joker) atmak</td><td>+101 Puan</td></tr>
                    </tbody>
                </table>

                <h3>4. Bitiş Puanları (Ödül)</h3>
                <ul>
                    <li><strong>Normal Bitiş:</strong> −101 Puan</li>
                    <li><strong>Okey (Joker) ile Bitiş:</strong> −202 Puan (Rakipler x2)</li>
                    <li><strong>Elden Bitiş:</strong> −202 Puan (Rakipler x2)</li>
                    <li><strong>Elden + Okey ile Bitiş:</strong> −404 Puan (Rakipler x4)</li>
                </ul>
            `;
        } else if (page === 'privacy') {
            title = 'Gizlilik & Çerez Politikası';
            bodyHtml = `
                <h2>Gizlilik Politikası</h2>
                <p><strong>${brand}</strong> olarak kullanıcılarımızın gizliliğine önem veriyoruz. Bu sayfa, platformumuzu kullanırken hangi verilerin nasıl işlendiğini açıklar.</p>

                <h3>1. Toplanan Veriler</h3>
                <ul>
                    <li><strong>Oyuncu Takma Adı &amp; Masa Verileri:</strong> Seçtiğiniz takma ad tarayıcınızda (<code>localStorage</code>) saklanır. Oluşturduğunuz masalar, skorlar ve masa sohbetleri anlık senkronizasyon için Firebase Realtime Database üzerinde geçici olarak tutulur ve 12 saat sonra otomatik temizlenir.</li>
                    <li><strong>Çerezler ve Reklamlar:</strong> Hizmetimizi ücretsiz sunabilmek için Google AdSense ve benzeri üçüncü taraf reklam sağlayıcıları kullanabiliriz. Google, kullanıcıların bu siteye veya diğer sitelere yaptığı önceki ziyaretlere dayalı reklam sunmak için çerezler kullanabilir.</li>
                </ul>

                <h3>2. Çerez Tercihleri</h3>
                <p>Kullanıcılar Google Reklam Ayarları üzerinden kişiselleştirilmiş reklamları devre dışı bırakabilir veya alt çubuktaki çerez tercihlerinden sadece zorunlu çerezleri seçebilir.</p>

                <h3>3. İletişim</h3>
                <p>Gizlilik ve KVKK kapsamındaki talepleriniz için bize <a href="mailto:${email}">${email}</a> adresinden ulaşabilirsiniz.</p>
            `;
        } else if (page === 'terms') {
            title = 'Kullanım Koşulları';
            bodyHtml = `
                <h2>Kullanım Koşulları</h2>
                <p>${brand} platformunu kullanarak aşağıdaki koşulları kabul etmiş sayılırsınız:</p>
                <ul>
                    <li>Platform yalnızca gerçek hayatta oynanan 101 Okey oyunlarının skor, ceza ve adisyon takibi için geliştirilmiş ücretsiz bir yardımcı araçtır. Gerçek parayla kumar veya bahis oynatılmaz.</li>
                    <li>Masa isimlerinde ve masa içi sohbette hakaret, yasa dışı veya rahatsız edici içerik paylaşmak yasaktır. Yöneticiler kural ihlali yapan masaları önceden bildirmeksizin silebilir.</li>
                    <li>Aktif olmayan masalar 12 saat sonunda sistem tarafından otomatik olarak temizlenir.</li>
                </ul>
            `;
        } else {
            const links = getOfficialLinks();
            title = 'Ayarlar & Hakkında';
            bodyHtml = `
                <h2>${brand} Hakkında (v${MobileBridge.version})</h2>
                <p>${brand}, arkadaş gruplarının 101 Okey oynarken kağıt-kalem ve hesap karmaşası yaşamadan, herkesin kendi telefonundan canlı olarak skorları, cezaları ve masa adisyonunu takip edebilmesi için tasarlanmıştır.</p>

                <h3>Geri Bildirim &amp; Destek</h3>
                <p>Karşılaştığınız bir hatayı bildirmek veya yeni özellik önermek için doğrudan uygulama içi formu kullanabilirsiniz:</p>
                <div style="display:flex; gap:10px; flex-wrap:wrap; margin:10px 0 18px;">
                    <button type="button" class="btn-primary btn-sm" onclick="openFeedbackModal('feedback')">💡 Geri Bildirim Gönder</button>
                    <button type="button" class="btn-danger-soft btn-sm" onclick="openFeedbackModal('bug_report')">🐞 Hata Bildir</button>
                </div>

                <h3>Resmi Yasal Bağlantılar &amp; İndirme Merkezi</h3>
                <ul>
                    <li><a class="link-inline" href="${escapeHtml(links.privacy_policy)}" target="_blank" rel="noopener noreferrer">🔒 Gizlilik Politikası (Resmi)</a></li>
                    <li><a class="link-inline" href="${escapeHtml(links.terms)}" target="_blank" rel="noopener noreferrer">📄 Kullanım Şartları</a></li>
                    <li><a class="link-inline" href="${escapeHtml(links.account_deletion)}" target="_blank" rel="noopener noreferrer">🗑️ Hesap ve Veri Silme Talebi</a></li>
                    <li><a class="link-inline" href="${escapeHtml(links.download_hub)}" target="_blank" rel="noopener noreferrer">⬇️ Resmi İndirme &amp; Sürüm Notları</a></li>
                </ul>

                <h3>İletişim</h3>
                <p>E-posta: <strong><a class="link-inline" href="mailto:${email}">${email}</a></strong></p>
            `;
        }

        app.innerHTML = `
            <header class="game-topbar">
                <div class="game-topbar-left">
                    <button type="button" class="btn-outline btn-sm" onclick="closeStaticPage()">← Geri Dön</button>
                    <div class="room-title-text">${title}</div>
                </div>
                <div class="game-topbar-right">
                    <button type="button" class="btn-outline btn-icon" onclick="toggleTheme()">${getThemeIcon()}</button>
                </div>
            </header>

            <article class="card prose-card">
                ${bodyHtml}
            </article>

            ${buildFooterHTML()}
        `;

        AdManager.refreshAllSlots();
    }

    function isMaintenanceActive() {
        const hubMaint = studioHubConfig && studioHubConfig.maintenance && studioHubConfig.maintenance.active;
        const siteMaint = appConfig.site && appConfig.site.maintenanceMode;
        return !!(hubMaint || siteMaint);
    }

    function getMaintenanceMessage() {
        if (studioHubConfig && studioHubConfig.maintenance && studioHubConfig.maintenance.active && studioHubConfig.maintenance.message) {
            return studioHubConfig.maintenance.message;
        }
        return (appConfig.site && appConfig.site.maintenanceMessage) || 'Kısa süre içinde tekrar yayındayız.';
    }

    function renderMaintenanceScreen() {
        const app = $('#app');
        app.className = 'app-shell';
        app.innerHTML = `
            <div class="card maintenance-card">
                <div class="maintenance-icon">🛠️</div>
                <h2>Bakım Çalışması</h2>
                <p class="modal-desc" style="margin:12px 0 20px;">${escapeHtml(getMaintenanceMessage())}</p>
                <button type="button" class="btn-primary" onclick="window.location.reload()">Tekrar Dene</button>
            </div>
        `;
    }

    /* ============================================
       MASTER RENDER ROUTER
       ============================================ */
    function renderCurrentView() {
        renderAnnouncementBar();

        if (isMaintenanceActive()) {
            renderMaintenanceScreen();
            return;
        }

        if (localView) {
            renderStaticPage(localView);
            return;
        }

        if (!currentRoomId) {
            renderLobby();
            return;
        }

        if (state.screen === 'setup') {
            renderSetupScreen();
        } else {
            renderGameScreen();
        }
    }

    /* ============================================
       GLOBAL EVENTS (KEYBOARD, SETTINGS, BACK BUTTON)
       ============================================ */
    function toggleSettingsMenu(e) {
        if (e) e.stopPropagation();
        const menu = $('#settings-menu');
        if (menu) menu.classList.toggle('active');
    }

    document.addEventListener('click', () => {
        const menu = $('#settings-menu');
        if (menu) menu.classList.remove('active');
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeInviteModal();
            closeEditModal();
            closePasswordModal();
            closeDeleteModal();
            closeAdisyonPriceModal();
            closeCustomPenaltyModal();
            closeFeedbackModal();
            closeAllDrawers();
        }
        if (e.key === 'Enter') {
            if ($('#password-modal').classList.contains('active')) confirmJoinWithPassword();
            else if ($('#delete-modal').classList.contains('active')) confirmDeleteWithPassword();
            else if ($('#adisyon-price-modal').classList.contains('active')) confirmAdisyonPriceEdit();
            else if ($('#custom-penalty-modal').classList.contains('active')) confirmCustomPenalty();
            else if ($('#edit-modal').classList.contains('active')) confirmEditScore();
        }
    });

    function handleHardwareBack() {
        const openModal = document.querySelector('.modal-overlay.active');
        if (openModal && openModal.id !== 'force-update-modal') {
            openModal.classList.remove('active');
            return;
        }
        if (uiState.showCalc || uiState.showScoreboard || uiState.showAdisyon) {
            closeAllDrawers();
            return;
        }
        if (localView) {
            closeStaticPage();
            return;
        }
        if (currentRoomId) {
            leaveRoom();
        }
    }

    /* ============================================
       INIT & REMOTE CONFIG SUBSCRIPTION
       ============================================ */
    function checkMobileForceUpdate(mobileCfg) {
        if (!MobileBridge.isNative) return;
        const status = MobileBridge.checkForceUpdate(mobileCfg);
        const modal = $('#force-update-modal');
        if (status.required && modal) {
            $('#force-update-desc').textContent = status.message;
            const link = $('#force-update-link');
            if (link && status.storeUrl) link.href = status.storeUrl;
            modal.classList.add('active');
        }
    }

    let ga4LoadedId = '';

    function ensureGA4(ga4Id) {
        const clean = String(ga4Id || '').trim();
        if (!clean || ga4LoadedId === clean || !/^G-[A-Z0-9]{6,15}$/i.test(clean)) return;
        ga4LoadedId = clean;
        const s = document.createElement('script');
        s.async = true;
        s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(clean)}`;
        document.head.appendChild(s);
        global.dataLayer = global.dataLayer || [];
        function gtag() { global.dataLayer.push(arguments); }
        global.gtag = gtag;
        gtag('js', new Date());
        gtag('config', clean);
    }

    function applyStudioHubConfig(hubCfg) {
        if (!hubCfg) return;
        const wasMaintenance = isMaintenanceActive();
        studioHubConfig = hubCfg;
        renderAnnouncementBar();

        // Force Update from Dev Studio Hub
        const v = hubCfg.version || {};
        if (v.must_update || v.force_update) {
            const modal = $('#force-update-modal');
            if (modal) {
                const desc = $('#force-update-desc');
                const link = $('#force-update-link');
                if (desc) {
                    desc.textContent = v.release_notes || `Yeni sürüm (${v.latest_name || v.latest_code}) mevcut. Devam etmek için lütfen güncelleyin.`;
                }
                if (link) {
                    const dl = Okey101API.isSafeUrl(v.download_url) ? v.download_url : getOfficialLinks().download_hub;
                    link.href = dl;
                }
                modal.classList.add('active');
            }
        }

        // Respect Studio Hub ads_enabled feature flag if explicitly set to false
        if (hubCfg.feature_flags && hubCfg.feature_flags.ads_enabled === false && global.MobileBridge) {
            global.MobileBridge.ads.hideBanner();
        }

        if (wasMaintenance !== isMaintenanceActive() || !currentRoomId) {
            renderCurrentView();
        }
    }

    function openFeedbackModal(defaultType) {
        const modal = $('#feedback-modal');
        const typeEl = $('#feedback-type');
        const msgEl = $('#feedback-message');
        if (typeEl) typeEl.value = defaultType === 'bug_report' ? 'bug_report' : 'feedback';
        if (msgEl) msgEl.value = '';
        if (modal) modal.classList.add('active');
        if (msgEl) msgEl.focus();
    }

    function closeFeedbackModal() {
        const modal = $('#feedback-modal');
        if (modal) modal.classList.remove('active');
    }

    async function submitFeedbackForm() {
        const typeEl = $('#feedback-type');
        const emailEl = $('#feedback-email');
        const msgEl = $('#feedback-message');
        const btn = $('#feedback-submit-btn');

        const message = msgEl ? msgEl.value.trim() : '';
        if (message.length < 5) {
            showToast('Lütfen en az 5 karakterlik bir mesaj yazın.', 'error');
            if (msgEl) msgEl.focus();
            return;
        }

        if (btn) {
            btn.disabled = true;
            btn.textContent = 'Gönderiliyor...';
        }
        try {
            const result = await StudioHubClient.sendFeedback({
                submission_type: typeEl ? typeEl.value : 'feedback',
                contact_email: emailEl ? emailEl.value.trim() : '',
                message: message
            });
            if (result && result.ok) {
                showToast('Geri bildiriminiz iletildi, teşekkürler!', 'success');
                closeFeedbackModal();
            } else {
                showToast('Gönderilemedi. Lütfen tekrar deneyin.', 'error');
            }
        } catch (_) {
            showToast('Bağlantı hatası. Lütfen daha sonra tekrar deneyin.', 'error');
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.textContent = 'Gönder';
            }
        }
    }

    function init() {
        MobileBridge.init();
        applySavedTheme();
        // Cold-start native AdMob immediately using default/cached config
        if (MobileBridge.isNative) {
            AdManager.applyConfig(appConfig.monetization);
        }

        if (global.StudioHubClient) {
            global.StudioHubClient.init();
            global.StudioHubClient.onConfig(applyStudioHubConfig);
            global.StudioHubClient.login(currentUser, { source: 'auto_session' });
        }

        Okey101API.subscribeAppConfig((cfg) => {
            const wasMaintenance = isMaintenanceActive();
            appConfig = cfg;
            AdManager.applyConfig(cfg.monetization);
            if (cfg.seo && cfg.seo.ga4Id) ensureGA4(cfg.seo.ga4Id);
            if (cfg.studioHub && cfg.studioHub.enabled && cfg.studioHub.projectKey && global.StudioHubClient) {
                global.StudioHubClient.configureKey(cfg.studioHub.projectKey);
            }
            renderAnnouncementBar();
            checkMobileForceUpdate(cfg.mobile);

            if (wasMaintenance !== isMaintenanceActive() || !currentRoomId) {
                renderCurrentView();
            } else {
                AdManager.refreshAllSlots();
            }
        });

        const params = new URLSearchParams(window.location.search);
        const roomParam = params.get('room');
        const pageParam = params.get('page');

        if (pageParam && ['rules', 'privacy', 'terms', 'about'].includes(pageParam)) {
            localView = pageParam;
            renderCurrentView();
        } else if (roomParam) {
            Okey101API.resolveRoomByCodeOrId(roomParam).then((found) => {
                if (found) {
                    const meta = found.data && found.data.meta;
                    const hasPass = !!(meta && (meta.hasPassword || meta.password));
                    if (hasPass) {
                        renderCurrentView();
                        setTimeout(() => joinRoom(found.roomId, true), 250);
                    } else {
                        enterRoom(found.roomId);
                    }
                } else {
                    showToast('Davet edilen masa bulunamadı veya kapatılmış.', 'error');
                    renderCurrentView();
                }
            }).catch(() => renderCurrentView());
        } else {
            renderCurrentView();
        }

        setTimeout(() => AdManager.showConsentBannerIfNeeded(), 800);
    }

    /* ============================================
       EXPOSE HANDLERS FOR INLINE HTML EVENTS
       ============================================ */
    global.toggleTheme = function () {
        const next = document.body.classList.toggle('light-theme');
        localStorage.setItem(THEME_STORAGE_KEY, next ? 'light' : 'dark');
        applySavedTheme();
        renderCurrentView();
    };
    global.toggleMute = function () {
        localStorage.setItem(MUTE_STORAGE_KEY, isAudioMuted() ? '0' : '1');
        renderCurrentView();
    };
    global.saveUserName = function (name) {
        if (setUserName(name)) {
            currentUser = name.trim();
            if (global.StudioHubClient) {
                global.StudioHubClient.login(currentUser, { source: 'name_change' });
            }
            showToast(`İsminiz "${currentUser}" olarak kaydedildi.`, 'success');
        }
    };

    global.createRoom = createRoom;
    global.joinByRoomCode = joinByRoomCode;
    global.setCreateRoomMode = setCreateRoomMode;
    global.onLobbySearch = onLobbySearch;
    global.setLobbyFilter = setLobbyFilter;
    global.joinRoom = joinRoom;
    global.leaveRoom = function () {
        if (!confirm('Masadan ayrılmak istediğinize emin misiniz?')) return;
        if (global.StudioHubClient) {
            global.StudioHubClient.logout(currentUser, { reason: 'leave_room', roomId: currentRoomId });
        }
        cleanupRoomAndReturnLobby();
        showToast('Lobiye döndünüz.', 'info');
    };
    global.confirmJoinWithPassword = confirmJoinWithPassword;
    global.closePasswordModal = closePasswordModal;
    global.deleteRoom = deleteRoom;
    global.confirmDeleteWithPassword = confirmDeleteWithPassword;
    global.closeDeleteModal = closeDeleteModal;

    global.setMode = setMode;
    global.updateSetupPlayer = updateSetupPlayer;
    global.startMatch = startMatch;
    global.onScoreInput = onScoreInput;
    global.togglePlayerDouble = togglePlayerDouble;
    global.setWinner = setWinner;
    global.setWinType = setWinType;
    global.calculateRound = calculateRound;
    global.performUndo = performUndo;
    global.askCustomPenalty = askCustomPenalty;
    global.quickAddPenalty = quickAddPenalty;
    global.closeCustomPenaltyModal = closeCustomPenaltyModal;
    global.confirmCustomPenalty = confirmCustomPenalty;
    global.editHistoryEntry = editHistoryEntry;
    global.confirmEditScore = confirmEditScore;
    global.closeEditModal = closeEditModal;
    global.deleteHistoryEntry = deleteHistoryEntry;
    global.finishAndArchive = finishAndArchive;

    global.toggleScoreboard = toggleScoreboard;
    global.toggleCalc = toggleCalc;
    global.toggleAdisyon = toggleAdisyon;
    global.closeAllDrawers = closeAllDrawers;
    global.calcPress = calcPress;
    global.calcClear = calcClear;
    global.calcEval = calcEval;
    global.updateAdisyonQty = updateAdisyonQty;
    global.updateCustomTotal = updateCustomTotal;
    global.editAdisyonPrice = editAdisyonPrice;
    global.closeAdisyonPriceModal = closeAdisyonPriceModal;
    global.confirmAdisyonPriceEdit = confirmAdisyonPriceEdit;

    global.copyRoomLink = copyRoomLink;
    global.copyRoomCodeFromModal = copyRoomCodeFromModal;
    global.copyInviteUrlFromModal = copyInviteUrlFromModal;
    global.shareRoomLink = shareRoomLink;
    global.closeInviteModal = closeInviteModal;
    global.openFeedbackModal = openFeedbackModal;
    global.closeFeedbackModal = closeFeedbackModal;
    global.submitFeedbackForm = submitFeedbackForm;
    global.sendChatMessage = sendChatMessage;
    global.toggleSettingsMenu = toggleSettingsMenu;
    global.openStaticPage = openStaticPage;
    global.closeStaticPage = closeStaticPage;
    global.handleHardwareBack = handleHardwareBack;

    init();
})(window);
