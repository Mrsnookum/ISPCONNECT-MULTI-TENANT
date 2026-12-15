(function () {
    const API_BILLING = 'https://api.ispconnect.co.ke/api/billing';
    const API_ADMIN = 'https://api.ispconnect.co.ke/api/admin';
    const IDLE_LIMIT_MS = 5 * 60 * 1000; // 5 minutes
    const LOGIN_URL = '/register.html?view=login';

    const ispToken = localStorage.getItem('isp_token');
    if (!ispToken) return;

    // =========================================================
    // 1. 5-MINUTE INACTIVITY AUTO-LOGOUT
    // =========================================================
    let idleTimer = null;

    function forceLogout() {
        localStorage.removeItem('adminName');
        localStorage.removeItem('isp_token');
        localStorage.removeItem('companyName');
        localStorage.removeItem('isp_last_activity');
        window.location.href = LOGIN_URL;
    }

    function resetIdleTimer() {
        const now = Date.now();
        localStorage.setItem('isp_last_activity', String(now));
        clearTimeout(idleTimer);
        idleTimer = setTimeout(checkIdleAndLogout, IDLE_LIMIT_MS);
    }

    function checkIdleAndLogout() {
        const last = Number(localStorage.getItem('isp_last_activity') || Date.now());
        if (Date.now() - last >= IDLE_LIMIT_MS) {
            forceLogout();
        } else {
            clearTimeout(idleTimer);
            idleTimer = setTimeout(checkIdleAndLogout, IDLE_LIMIT_MS - (Date.now() - last));
        }
    }

    ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'].forEach(evt => {
        window.addEventListener(evt, resetIdleTimer, { passive: true });
    });

    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) checkIdleAndLogout();
    });

    resetIdleTimer();

    // =========================================================
    // 2. GLOBAL SUBSCRIPTION PAYWALL & AUTO-UNLOCK
    // =========================================================
    const LOCK_SVG = `
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
            <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
        </svg>`;

    const CHECK_SVG = `
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12"></polyline>
        </svg>`;

    const SPINNER_SVG = `
        <svg class="guard-spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 12a9 9 0 1 1-6.219-8.56"></path>
        </svg>`;

    const BELL_SVG = `
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
            <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
        </svg>`;

    function injectGuardStyles() {
        if (document.getElementById('ispGuardStyle')) return;
        const style = document.createElement('style');
        style.id = 'ispGuardStyle';
        style.textContent = `
            @keyframes guardFadeIn {
                from { opacity: 0; }
                to { opacity: 1; }
            }
            @keyframes guardPopIn {
                0% { opacity: 0; transform: translateY(16px) scale(0.95); }
                100% { opacity: 1; transform: translateY(0) scale(1); }
            }
            @keyframes guardPulse {
                0% { transform: scale(0.95); opacity: 0.7; }
                70% { transform: scale(1.45); opacity: 0; }
                100% { transform: scale(1.45); opacity: 0; }
            }
            @keyframes guardFloat {
                0%, 100% { transform: translateY(0); }
                50% { transform: translateY(-3px); }
            }
            @keyframes guardSpin {
                from { transform: rotate(0deg); }
                to { transform: rotate(360deg); }
            }
            @keyframes mpSlideIn {
                from { opacity: 0; transform: translateY(-10px) scale(0.97); }
                to { opacity: 1; transform: translateY(0) scale(1); }
            }

            #ispGuardBackdrop {
                position: fixed; inset: 0; background: rgba(15, 23, 42, 0.82);
                backdrop-filter: blur(8px); z-index: 99999; display: flex;
                align-items: center; justify-content: center; padding: 16px;
                font-family: 'Inter', sans-serif;
                animation: guardFadeIn 0.25s ease forwards;
            }
            #ispGuardModal {
                background: #ffffff; color: #1E293B; border-radius: 18px;
                max-width: 430px; width: 100%; padding: 32px 26px 26px;
                box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.35), 0 0 0 1px rgba(255, 255, 255, 0.08);
                text-align: center;
                animation: guardPopIn 0.35s cubic-bezier(0.16, 1, 0.3, 1) forwards;
            }
            .guard-icon-wrap {
                position: relative; width: 64px; height: 64px; margin: 0 auto 18px;
                display: flex; align-items: center; justify-content: center;
            }
            .guard-icon-ring {
                position: absolute; inset: 0; border-radius: 50%;
                background: rgba(239, 68, 68, 0.22);
                animation: guardPulse 2s cubic-bezier(0.24, 0, 0.38, 1) infinite;
            }
            .guard-icon {
                position: relative; z-index: 2; width: 58px; height: 58px;
                border-radius: 50%; background: linear-gradient(135deg, #FEF2F2 0%, #FEE2E2 100%);
                color: #EF4444; display: flex; align-items: center; justify-content: center;
                border: 1px solid rgba(239, 68, 68, 0.18);
                box-shadow: 0 6px 16px rgba(239, 68, 68, 0.14);
                transition: all 0.3s ease;
            }
            .guard-icon svg { animation: guardFloat 2.8s ease-in-out infinite; }
            .guard-icon.unlocked {
                background: linear-gradient(135deg, #ECFDF5 0%, #D1FAE5 100%);
                color: #00B37E; border-color: rgba(0, 179, 126, 0.25);
                box-shadow: 0 6px 16px rgba(0, 179, 126, 0.2);
            }
            .guard-icon-ring.unlocked { background: rgba(0, 179, 126, 0.25); }

            #ispGuardModal h2 { font-size: 1.28rem; font-weight: 700; margin: 0 0 8px; letter-spacing: -0.02em; }
            #ispGuardModal p { font-size: 0.86rem; color: #64748B; line-height: 1.55; margin: 0 0 20px; }
            .guard-field { text-align: left; margin-bottom: 14px; }
            .guard-field label { display: block; font-size: 0.72rem; font-weight: 600; color: #64748B; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 6px; }
            .guard-field input {
                width: 100%; padding: 12px 14px; border: 1px solid #CBD5E1;
                border-radius: 10px; font-size: 0.92rem; outline: none; box-sizing: border-box;
                transition: border-color 0.2s, box-shadow 0.2s;
            }
            .guard-field input:focus { border-color: #00B37E; box-shadow: 0 0 0 3px rgba(0, 179, 126, 0.12); }
            .guard-btn {
                width: 100%; padding: 13px 18px; border: none; border-radius: 10px;
                background: #00B37E; color: #fff; font-size: 0.9rem; font-weight: 600;
                cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 8px;
                transition: transform 0.15s ease, background 0.2s ease, opacity 0.2s;
                box-shadow: 0 4px 12px rgba(0, 179, 126, 0.25);
            }
            .guard-btn:hover:not(:disabled) { background: #009B6D; transform: translateY(-1px); }
            .guard-btn:active:not(:disabled) { transform: translateY(0); }
            .guard-btn:disabled { opacity: 0.7; cursor: not-allowed; }
            .guard-spin { animation: guardSpin 0.85s linear infinite; }
            .guard-status { margin-top: 12px; font-size: 0.8rem; font-weight: 500; min-height: 18px; }
            .guard-logout {
                margin-top: 14px; background: transparent; border: none;
                color: #64748B; font-size: 0.8rem; font-weight: 600; cursor: pointer;
                transition: color 0.2s;
            }
            .guard-logout:hover { color: #EF4444; }

            /* === GLOBAL MANUAL PAYMENT NOTIFICATIONS === */
            .isp-sidebar-mp-badge {
                margin-left: auto;
                background: #EF4444;
                color: #FFFFFF;
                font-size: 0.68rem;
                font-weight: 700;
                min-width: 20px;
                height: 20px;
                padding: 0 6px;
                border-radius: 999px;
                display: none;
                align-items: center;
                justify-content: center;
                line-height: 1;
                box-shadow: 0 2px 6px rgba(239, 68, 68, 0.35);
            }
            .isp-sidebar-mp-badge.visible { display: inline-flex; }

            .isp-bell-host {
                position: relative !important;
                display: inline-flex !important;
                align-items: center;
                justify-content: center;
                cursor: pointer;
            }
            .isp-injected-bell-btn {
                width: 36px;
                height: 36px;
                border-radius: 10px;
                border: 1px solid transparent;
                background: transparent;
                color: #475569;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                cursor: pointer;
                transition: background 0.18s ease, color 0.18s ease;
                position: relative;
            }
            .isp-injected-bell-btn:hover { background: #E2E8F0; color: #0F172A; }

            .isp-bell-badge {
                position: absolute;
                top: -3px;
                right: -3px;
                min-width: 17px;
                height: 17px;
                padding: 0 4px;
                border-radius: 999px;
                background: #EF4444;
                color: #FFFFFF;
                font-size: 0.64rem;
                font-weight: 800;
                display: none;
                align-items: center;
                justify-content: center;
                border: 2px solid #F8FAFC;
                line-height: 1;
                pointer-events: none;
                z-index: 4;
            }
            .isp-bell-badge.visible { display: inline-flex; }

            #ispNotifPanel {
                position: fixed;
                top: 62px;
                right: 24px;
                width: 375px;
                max-width: calc(100vw - 24px);
                max-height: 75vh;
                background: #FFFFFF;
                border: 1px solid #E2E8F0;
                border-radius: 16px;
                box-shadow: 0 20px 44px rgba(15, 23, 42, 0.16);
                z-index: 9940;
                display: none;
                flex-direction: column;
                overflow: hidden;
                font-family: 'Inter', sans-serif;
            }
            #ispNotifPanel.open {
                display: flex;
                animation: mpSlideIn 0.2s ease;
            }
            .isp-notif-head {
                padding: 14px 16px;
                border-bottom: 1px solid #F1F5F9;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
                background: #F8FAFC;
            }
            .isp-notif-head h4 { font-size: 0.9rem; font-weight: 700; color: #0F172A; margin: 0; }
            .isp-notif-head a {
                font-size: 0.74rem; font-weight: 600; color: #007BFF; text-decoration: none;
            }
            .isp-notif-head a:hover { text-decoration: underline; }
            .isp-notif-list {
                overflow-y: auto;
                max-height: 55vh;
                display: flex;
                flex-direction: column;
            }
            .isp-notif-empty {
                padding: 28px 18px;
                text-align: center;
                color: #64748B;
                font-size: 0.82rem;
            }
            .isp-notif-item {
                padding: 13px 16px;
                border-bottom: 1px solid #F1F5F9;
                display: flex;
                flex-direction: column;
                gap: 7px;
            }
            .isp-notif-item:last-child { border-bottom: none; }
            .isp-notif-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
            }
            .isp-notif-phone { font-size: 0.84rem; font-weight: 700; color: #0F172A; }
            .isp-notif-time { font-size: 0.7rem; color: #94A3B8; }
            .isp-notif-meta {
                font-size: 0.76rem;
                color: #475569;
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                gap: 6px;
            }
            .isp-notif-code {
                font-family: monospace;
                font-weight: 700;
                font-size: 0.75rem;
                padding: 2px 7px;
                border-radius: 6px;
                background: #F1F5F9;
                border: 1px solid #E2E8F0;
                color: #0F172A;
            }
            .isp-notif-match {
                font-size: 0.66rem;
                font-weight: 700;
                padding: 2px 7px;
                border-radius: 99px;
            }
            .isp-notif-match.ok { background: #E6F7F2; color: #047857; }
            .isp-notif-match.warn { background: #FEF3C7; color: #B45309; }
            .isp-notif-match.bad { background: #FEE2E2; color: #DC2626; }
            .isp-notif-sms {
                font-size: 0.73rem;
                color: #64748B;
                line-height: 1.4;
                background: #F8FAFC;
                border: 1px solid #F1F5F9;
                border-radius: 8px;
                padding: 7px 9px;
                word-break: break-word;
            }
            .isp-notif-actions {
                display: flex;
                gap: 8px;
                margin-top: 2px;
            }
            .isp-mp-btn-ok, .isp-mp-btn-no, .isp-mp-btn-view {
                border-radius: 8px;
                font-size: 0.74rem;
                font-weight: 700;
                padding: 7px 11px;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 5px;
                text-decoration: none;
                transition: filter 0.15s ease, background 0.15s ease;
            }
            .isp-mp-btn-ok { flex: 1; border: none; background: #00B37E; color: #FFFFFF; }
            .isp-mp-btn-ok:hover:not(:disabled) { filter: brightness(0.93); }
            .isp-mp-btn-no { border: 1px solid #FECACA; background: #FEF2F2; color: #DC2626; }
            .isp-mp-btn-no:hover:not(:disabled) { background: #FEE2E2; }
            .isp-mp-btn-view { border: 1px solid #E2E8F0; background: #F8FAFC; color: #334155; }
            .isp-mp-btn-view:hover { background: #E2E8F0; }
            .isp-mp-btn-ok:disabled, .isp-mp-btn-no:disabled { opacity: 0.6; cursor: not-allowed; }

            /* PRE-SHOW FLOATING POPUP STACK (TOP-RIGHT, CLEAR OF AI BUTTON) */
            #ispLiveAlertStack {
                position: fixed;
                top: 72px;
                right: 22px;
                width: 360px;
                max-width: calc(100vw - 24px);
                z-index: 9945;
                display: flex;
                flex-direction: column;
                gap: 10px;
                pointer-events: none;
                font-family: 'Inter', sans-serif;
            }
            .isp-live-mp-card {
                pointer-events: auto;
                background: #FFFFFF;
                border: 1px solid #CBD5E1;
                border-left: 4px solid #00B37E;
                border-radius: 14px;
                padding: 14px 15px;
                box-shadow: 0 18px 40px rgba(15, 23, 42, 0.18);
                display: flex;
                flex-direction: column;
                gap: 8px;
                animation: mpSlideIn 0.25s cubic-bezier(0.16, 1, 0.3, 1);
            }
            .isp-live-mp-head {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
            }
            .isp-live-mp-badge {
                display: inline-flex;
                align-items: center;
                gap: 6px;
                font-size: 0.7rem;
                font-weight: 800;
                text-transform: uppercase;
                letter-spacing: 0.04em;
                color: #059669;
            }
            .isp-live-mp-dot {
                width: 8px;
                height: 8px;
                border-radius: 50%;
                background: #00B37E;
                box-shadow: 0 0 0 3px rgba(0, 179, 126, 0.25);
            }
            .isp-live-mp-close {
                background: transparent;
                border: none;
                color: #94A3B8;
                cursor: pointer;
                padding: 2px 4px;
                font-size: 1rem;
                line-height: 1;
            }
            .isp-live-mp-close:hover { color: #0F172A; }

            @media (max-width: 600px) {
                #ispNotifPanel, #ispLiveAlertStack {
                    left: 12px;
                    right: 12px;
                    width: auto;
                }
            }
        `;
        document.head.appendChild(style);
    }

    function showHardPaywall(defaultPhone, monthlyFee, isTrial = false) {
        if (document.getElementById('ispGuardBackdrop')) return;
        injectGuardStyles();
        document.body.style.overflow = 'hidden';

        const formattedFee = Number(monthlyFee).toLocaleString();
        const modalTitle = isTrial ? '14-Day Trial Ended' : 'Subscription Expired';
        const modalCopy = isTrial
            ? `Your 14-day free trial has ended and your dashboard & customer captive portal are now locked. Pay <strong>KES ${formattedFee}</strong> via M-Pesa below to activate your account and start your 30-day cycle.`
            : `Your ISPConnect monthly fee (<strong>KES ${formattedFee}</strong>) is overdue. Your dashboard and customer captive portal are currently locked. Pay via M-Pesa below to unlock everything immediately.`;
        const defaultBtnLabel = isTrial
            ? `Activate Account · KES ${formattedFee}`
            : `Pay KES ${formattedFee} via M-Pesa`;

        const backdrop = document.createElement('div');
        backdrop.id = 'ispGuardBackdrop';
        backdrop.innerHTML = `
            <div id="ispGuardModal">
                <div class="guard-icon-wrap">
                    <div class="guard-icon-ring" id="guardIconRing"></div>
                    <div class="guard-icon" id="guardIcon">${LOCK_SVG}</div>
                </div>
                <h2 id="guardTitle">${modalTitle}</h2>
                <p>${modalCopy}</p>
                <form id="ispGuardForm">
                    <div class="guard-field">
                        <label>M-Pesa Phone Number</label>
                        <input type="tel" id="ispGuardPhone" value="${defaultPhone || ''}" placeholder="e.g. 0712345678" required>
                    </div>
                    <button type="submit" class="guard-btn" id="ispGuardPayBtn">${defaultBtnLabel}</button>
                </form>
                <div class="guard-status" id="ispGuardStatus"></div>
                <button type="button" class="guard-logout" id="ispGuardLogout">Sign Out</button>
            </div>
        `;
        document.body.appendChild(backdrop);

        document.getElementById('ispGuardLogout').addEventListener('click', forceLogout);

        let pollTimer = null;
        document.getElementById('ispGuardForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const phone = document.getElementById('ispGuardPhone').value.trim();
            const btn = document.getElementById('ispGuardPayBtn');
            const statusEl = document.getElementById('ispGuardStatus');

            btn.disabled = true;
            btn.innerHTML = `${SPINNER_SVG} Sending STK Push...`;
            statusEl.style.color = '#64748B';
            statusEl.textContent = '';

            try {
                const res = await fetch(`${API_BILLING}/subscription/pay`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${ispToken}`
                    },
                    body: JSON.stringify({ phone })
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || 'Payment initiation failed');

                btn.innerHTML = `${SPINNER_SVG} Waiting for M-Pesa PIN...`;
                statusEl.style.color = '#007BFF';
                statusEl.textContent = 'Check your phone and enter your M-Pesa PIN. Unlocking automatically...';

                let attempts = 0;
                clearInterval(pollTimer);
                pollTimer = setInterval(async () => {
                    attempts++;
                    resetIdleTimer();
                    try {
                        const checkRes = await fetch(`${API_BILLING}/wallet-status`, {
                            headers: { 'Authorization': `Bearer ${ispToken}` }
                        });
                        if (checkRes.ok) {
                            const checkData = await checkRes.json();
                            if (!checkData.is_suspended) {
                                clearInterval(pollTimer);
                                const iconEl = document.getElementById('guardIcon');
                                const ringEl = document.getElementById('guardIconRing');
                                iconEl.classList.add('unlocked');
                                ringEl.classList.add('unlocked');
                                iconEl.innerHTML = CHECK_SVG;
                                document.getElementById('guardTitle').textContent = isTrial ? 'Account Activated' : 'Subscription Restored';
                                btn.innerHTML = 'Unlocked!';
                                statusEl.style.color = '#00B37E';
                                statusEl.textContent = 'Payment confirmed! Loading your dashboard...';
                                setTimeout(() => window.location.reload(), 1200);
                            }
                        }
                    } catch (_) {}

                    if (attempts >= 30) {
                        clearInterval(pollTimer);
                        btn.disabled = false;
                        btn.textContent = defaultBtnLabel;
                        statusEl.style.color = '#D97706';
                        statusEl.textContent = 'Still waiting. If you already paid, refresh the page.';
                    }
                }, 4000);
            } catch (err) {
                btn.disabled = false;
                btn.textContent = defaultBtnLabel;
                statusEl.style.color = '#EF4444';
                statusEl.textContent = err.message || 'Failed to send STK Push.';
            }
        });
    }

    async function verifySubscription() {
        try {
            const res = await fetch(`${API_BILLING}/wallet-status`, {
                headers: { 'Authorization': `Bearer ${ispToken}` }
            });
            if (res.status === 401 || res.status === 403) {
                forceLogout();
                return;
            }
            if (!res.ok) return;
            const data = await res.json();
            if (data.is_suspended) {
                showHardPaywall(data.support_phone, data.monthly_fee || 1300, Boolean(data.is_trial));
            }
        } catch (err) {
            console.error('Guard check failed:', err);
        }
    }

    // =========================================================
    // 3. GLOBAL MANUAL PAYMENT NOTIFICATIONS (SIDEBAR + BELL + PRE-SHOW)
    // =========================================================
    const SEEN_STORAGE_KEY = 'isp_seen_manual_payment_ids_v1';
    let mpPendingItems = [];
    let mpPollTimer = null;

    function isAdminShellPage() {
        const path = (window.location.pathname || '').toLowerCase();
        if (path.includes('portal.html') || path.includes('register.html') || path.includes('login.html')) {
            return false;
        }
        return Boolean(document.querySelector('.sidebar, .nav-menu, .header-profile'));
    }

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatTimeAgo(isoStr) {
        if (!isoStr) return 'Just now';
        const diffSec = Math.max(0, Math.floor((Date.now() - new Date(isoStr).getTime()) / 1000));
        if (diffSec < 60) return 'Just now';
        const mins = Math.floor(diffSec / 60);
        if (mins < 60) return `${mins}m ago`;
        const hrs = Math.floor(mins / 60);
        if (hrs < 24) return `${hrs}h ago`;
        return new Date(isoStr).toLocaleDateString('en-KE', { month: 'short', day: 'numeric' });
    }

    function getMatchMeta(item) {
        const ms = String(item.match_status || 'review').toLowerCase();
        if (ms === 'verified_match') return { cls: 'ok', text: 'Amount & Name Matched' };
        if (ms === 'amount_mismatch') return { cls: 'bad', text: 'Amount Mismatch' };
        if (ms === 'name_mismatch') return { cls: 'warn', text: 'Check Recipient' };
        return { cls: 'warn', text: 'Manual Review' };
    }

    function notifyFeedback(msg, type = 'success') {
        if (typeof window.showToast === 'function') {
            window.showToast(msg, type);
            return;
        }
        const t = document.createElement('div');
        t.style.cssText = `position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:#1E293B;color:#fff;padding:12px 16px;border-radius:10px;font-size:0.84rem;font-weight:600;z-index:99990;border-left:4px solid ${type === 'error' ? '#EF4444' : '#00B37E'};box-shadow:0 12px 24px rgba(15,23,42,0.22);`;
        t.textContent = msg;
        document.body.appendChild(t);
        setTimeout(() => t.remove(), 3500);
    }

    function playSubtleChime() {
        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;
            const ctx = new Ctx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(880, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(1174, ctx.currentTime + 0.12);
            gain.gain.setValueAtTime(0.06, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.26);
        } catch (_) {}
    }

    function getSeenManualIds() {
        try {
            const parsed = JSON.parse(sessionStorage.getItem(SEEN_STORAGE_KEY) || '[]');
            return new Set(Array.isArray(parsed) ? parsed : []);
        } catch (_) {
            return new Set();
        }
    }

    function markSeenManualIds(ids) {
        try {
            const set = getSeenManualIds();
            ids.forEach(id => set.add(String(id)));
            sessionStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(Array.from(set).slice(-80)));
        } catch (_) {}
    }

    function ensureSidebarPaymentsBadge() {
        const payLink = document.querySelector('.sidebar a[href="payments.html"], .sidebar a[href="/payments.html"], .nav-menu a[href="payments.html"]');
        if (!payLink) return null;
        let badge = payLink.querySelector('.isp-sidebar-mp-badge');
        if (!badge) {
            badge = document.createElement('span');
            badge.className = 'isp-sidebar-mp-badge';
            badge.id = 'ispSidebarMpBadge';
            payLink.appendChild(badge);
        }
        return badge;
    }

    function ensureHeaderBellAndPanel() {
        let bellBadge = document.getElementById('ispBellBadge');
        let bellHost = document.querySelector('.isp-bell-host');

        if (!bellHost) {
            const header = document.querySelector('.header') || document.querySelector('header');
            if (header) {
                const existingBellIcon = header.querySelector(
                    'svg.lucide-bell, [data-lucide="bell"], .notification-btn, #notificationBtn, #notifBtn'
                );
                if (existingBellIcon) {
                    const candidate = existingBellIcon.closest('button, a, .notification-btn, .notif-btn, .icon-btn') || existingBellIcon.parentElement;
                    if (candidate && !candidate.classList.contains('header-profile') && !candidate.classList.contains('header')) {
                        bellHost = candidate;
                        bellHost.classList.add('isp-bell-host');
                    }
                }

                if (!bellHost) {
                    const headerProfile = header.querySelector('.header-profile');
                    if (headerProfile) {
                        const btn = document.createElement('button');
                        btn.type = 'button';
                        btn.className = 'isp-injected-bell-btn isp-bell-host';
                        btn.setAttribute('aria-label', 'Manual Payment Notifications');
                        btn.innerHTML = BELL_SVG;
                        headerProfile.insertBefore(btn, headerProfile.firstChild);
                        bellHost = btn;
                    }
                }
            }
        }

        if (bellHost && !bellBadge) {
            bellBadge = document.createElement('span');
            bellBadge.id = 'ispBellBadge';
            bellBadge.className = 'isp-bell-badge';
            bellHost.appendChild(bellBadge);

            bellHost.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const panel = document.getElementById('ispNotifPanel');
                if (panel) {
                    const willOpen = !panel.classList.contains('open');
                    panel.classList.toggle('open', willOpen);
                    if (willOpen) renderNotifDropdown();
                }
            });
        }

        if (!document.getElementById('ispNotifPanel')) {
            const panel = document.createElement('div');
            panel.id = 'ispNotifPanel';
            panel.innerHTML = `
                <div class="isp-notif-head">
                    <h4>Manual Payment Alerts (<span id="ispNotifCountTitle">0</span>)</h4>
                    <a href="payments.html?tab=manual">Open Queue &rarr;</a>
                </div>
                <div class="isp-notif-list" id="ispNotifList">
                    <div class="isp-notif-empty">No pending manual M-Pesa approvals.</div>
                </div>
            `;
            document.body.appendChild(panel);

            document.addEventListener('click', (e) => {
                const p = document.getElementById('ispNotifPanel');
                const h = document.querySelector('.isp-bell-host');
                if (p && p.classList.contains('open') && !p.contains(e.target) && !(h && h.contains(e.target))) {
                    p.classList.remove('open');
                }
            });
        }

        if (!document.getElementById('ispLiveAlertStack')) {
            const stack = document.createElement('div');
            stack.id = 'ispLiveAlertStack';
            document.body.appendChild(stack);
        }

        return bellBadge;
    }

    async function handleQuickManualAction(manualId, action, containerEl) {
        const buttons = containerEl ? containerEl.querySelectorAll('button') : [];
        buttons.forEach(b => { b.disabled = true; });

        try {
            const url = action === 'approve'
                ? `${API_ADMIN}/manual-payments/${encodeURIComponent(manualId)}/approve`
                : `${API_ADMIN}/manual-payments/${encodeURIComponent(manualId)}/reject`;

            const opts = {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${ispToken}` }
            };
            if (action === 'reject') {
                opts.headers['Content-Type'] = 'application/json';
                opts.body = JSON.stringify({
                    reason: 'Payment could not be confirmed. Check your M-Pesa message or contact support.'
                });
            }

            const res = await fetch(url, opts);
            if (res.status === 401 || res.status === 403) {
                forceLogout();
                return;
            }
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.detail || `Failed to ${action} manual payment.`);

            notifyFeedback(
                data.message || (action === 'approve' ? 'Manual payment approved & user connected!' : 'Manual payment rejected.'),
                'success'
            );

            // Remove matching pre-show popup card immediately if open
            const liveCard = document.querySelector(`.isp-live-mp-card[data-manual-id="${manualId}"]`);
            if (liveCard) liveCard.remove();

            window.dispatchEvent(new CustomEvent('isp:manual-payments-updated', { detail: { id: manualId, action } }));
            await pollManualPayments();
        } catch (err) {
            notifyFeedback(err.message || 'Action failed.', 'error');
            buttons.forEach(b => { b.disabled = false; });
        }
    }

    function renderNotifDropdown() {
        const listEl = document.getElementById('ispNotifList');
        const titleCount = document.getElementById('ispNotifCountTitle');
        if (titleCount) titleCount.textContent = String(mpPendingItems.length);
        if (!listEl) return;

        if (!mpPendingItems.length) {
            listEl.innerHTML = `<div class="isp-notif-empty">All caught up — no pending manual M-Pesa confirmations.</div>`;
            return;
        }

        listEl.innerHTML = mpPendingItems.slice(0, 12).map(item => {
            const m = getMatchMeta(item);
            return `
                <div class="isp-notif-item" data-manual-id="${escapeHtml(item.id)}">
                    <div class="isp-notif-row">
                        <span class="isp-notif-phone">${escapeHtml(item.phone || 'Customer')} • KES ${Number(item.expected_amount || 0).toLocaleString()}</span>
                        <span class="isp-notif-time">${escapeHtml(formatTimeAgo(item.created_at))}</span>
                    </div>
                    <div class="isp-notif-meta">
                        <span>${escapeHtml(item.package_name || 'Wi-Fi Plan')}</span>
                        <span class="isp-notif-code">${escapeHtml(item.mpesa_code || '--')}</span>
                        <span class="isp-notif-match ${m.cls}">${m.text}</span>
                    </div>
                    <div class="isp-notif-sms">${escapeHtml((item.raw_sms || '').slice(0, 180))}</div>
                    <div class="isp-notif-actions">
                        <button type="button" class="isp-mp-btn-ok" data-action="approve">Approve &amp; Connect</button>
                        <button type="button" class="isp-mp-btn-no" data-action="reject">Reject</button>
                    </div>
                </div>
            `;
        }).join('');

        listEl.querySelectorAll('.isp-notif-item').forEach(row => {
            const id = row.getAttribute('data-manual-id');
            row.querySelector('[data-action="approve"]')?.addEventListener('click', () => handleQuickManualAction(id, 'approve', row));
            row.querySelector('[data-action="reject"]')?.addEventListener('click', () => handleQuickManualAction(id, 'reject', row));
        });
    }

    function showPreShowPopup(item) {
        const stack = document.getElementById('ispLiveAlertStack');
        if (!stack || !item || !item.id) return;
        if (stack.querySelector(`.isp-live-mp-card[data-manual-id="${item.id}"]`)) return;

        const m = getMatchMeta(item);
        const card = document.createElement('div');
        card.className = 'isp-live-mp-card';
        card.setAttribute('data-manual-id', item.id);
        card.innerHTML = `
            <div class="isp-live-mp-head">
                <span class="isp-live-mp-badge"><span class="isp-live-mp-dot"></span> New Manual M-Pesa</span>
                <button type="button" class="isp-live-mp-close" aria-label="Dismiss">&times;</button>
            </div>
            <div class="isp-notif-row">
                <span class="isp-notif-phone">${escapeHtml(item.phone || 'Customer')}</span>
                <span style="font-size:0.82rem;font-weight:800;color:#059669;">KES ${Number(item.expected_amount || 0).toLocaleString()}</span>
            </div>
            <div class="isp-notif-meta">
                <span>${escapeHtml(item.package_name || 'Wi-Fi Plan')}</span>
                <span class="isp-notif-code">${escapeHtml(item.mpesa_code || '--')}</span>
                <span class="isp-notif-match ${m.cls}">${m.text}</span>
            </div>
            <div class="isp-notif-sms">${escapeHtml((item.raw_sms || '').slice(0, 150))}</div>
            <div class="isp-notif-actions">
                <button type="button" class="isp-mp-btn-ok" data-action="approve">Approve &amp; Connect</button>
                <button type="button" class="isp-mp-btn-no" data-action="reject">Reject</button>
                <a href="payments.html?tab=manual" class="isp-mp-btn-view">View</a>
            </div>
        `;

        card.querySelector('.isp-live-mp-close')?.addEventListener('click', () => card.remove());
        card.querySelector('[data-action="approve"]')?.addEventListener('click', () => handleQuickManualAction(item.id, 'approve', card));
        card.querySelector('[data-action="reject"]')?.addEventListener('click', () => handleQuickManualAction(item.id, 'reject', card));

        stack.prepend(card);
        while (stack.children.length > 3) {
            stack.lastElementChild.remove();
        }
    }

    function updateGlobalBadges(pendingCount) {
        const label = pendingCount > 99 ? '99+' : String(pendingCount);
        const sidebarBadge = ensureSidebarPaymentsBadge();
        if (sidebarBadge) {
            sidebarBadge.textContent = label;
            sidebarBadge.classList.toggle('visible', pendingCount > 0);
        }
        const bellBadge = ensureHeaderBellAndPanel();
        if (bellBadge) {
            bellBadge.textContent = label;
            bellBadge.classList.toggle('visible', pendingCount > 0);
        }
    }

    async function pollManualPayments() {
        if (!isAdminShellPage() || document.hidden) return;
        try {
            const res = await fetch(`${API_ADMIN}/manual-payments?status=pending`, {
                headers: { 'Authorization': `Bearer ${ispToken}` }
            });
            if (res.status === 401 || res.status === 403) return;
            if (!res.ok) return;

            const data = await res.json();
            const items = Array.isArray(data.items) ? data.items : [];
            const pendingCount = Number((data.counts && data.counts.pending) ?? items.length);

            mpPendingItems = items;
            updateGlobalBadges(pendingCount);

            const panel = document.getElementById('ispNotifPanel');
            if (panel && panel.classList.contains('open')) {
                renderNotifDropdown();
            }

            // Detect unseen submissions and pre-show live popup card(s)
            const seen = getSeenManualIds();
            const newlyArrived = items.filter(it => it && it.id && !seen.has(String(it.id)));
            if (newlyArrived.length > 0) {
                markSeenManualIds(newlyArrived.map(it => it.id));
                playSubtleChime();
                newlyArrived.slice(0, 2).forEach(showPreShowPopup);
                window.dispatchEvent(new CustomEvent('isp:manual-payments-updated', { detail: { count: pendingCount } }));
            }
        } catch (_) {}
    }

    function initGlobalManualNotifications() {
        if (!isAdminShellPage()) return;
        injectGuardStyles();
        ensureSidebarPaymentsBadge();
        ensureHeaderBellAndPanel();
        pollManualPayments();

        clearInterval(mpPollTimer);
        mpPollTimer = setInterval(pollManualPayments, 15000);

        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) pollManualPayments();
        });
    }

    function bootGuard() {
        verifySubscription();
        // Slight delay lets lucide.createIcons() finish rendering header icons before attaching to the bell
        setTimeout(initGlobalManualNotifications, 150);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bootGuard);
    } else {
        bootGuard();
    }
})();
