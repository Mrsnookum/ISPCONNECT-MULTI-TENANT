document.addEventListener("DOMContentLoaded", () => {
    if (typeof lucide !== 'undefined') {
        lucide.createIcons();
    }

    const API_BASE = "https://api.ispconnect.co.ke";
    const INCLUDED_ROUTERS = 5;
    const EXTRA_ROUTER_FEE = 250;

    // --- AUTHENTICATION & UI ---
    const adminName = localStorage.getItem("adminName");
    const ispToken = localStorage.getItem("isp_token");
    const companyName = localStorage.getItem("companyName");

    if (!adminName || !ispToken) {
        window.location.href = 'register.html?view=login';
        return;
    }

    document.getElementById("navName").textContent = adminName;
    document.getElementById("navAvatar").textContent = adminName.substring(0, 2).toUpperCase();

    if (companyName) {
        const sidebarLogo = document.getElementById("sidebar-logo-text");
        const navCompany = document.getElementById("navCompany");
        if (sidebarLogo) sidebarLogo.textContent = companyName;
        if (navCompany) navCompany.textContent = companyName;
    }

    // --- STANDARD TEMPLATE LOGIC ---
    const mobileToggle = document.getElementById('mobileToggle');
    const sidebar = document.getElementById('sidebar');
    const mobileOverlay = document.getElementById('mobileOverlay');
    const profileToggleBtn = document.getElementById('profileToggleBtn');
    const profileDropdown = document.getElementById('profileDropdown');

    if (mobileToggle && sidebar && mobileOverlay) {
        mobileToggle.addEventListener('click', () => {
            sidebar.classList.add('open');
            mobileOverlay.classList.add('active');
        });
    }

    if (mobileOverlay && sidebar) {
        mobileOverlay.addEventListener('click', () => {
            sidebar.classList.remove('open');
            mobileOverlay.classList.remove('active');
        });
    }

    if (profileToggleBtn && profileDropdown) {
        profileToggleBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            profileDropdown.classList.toggle('active');
        });
        document.addEventListener('click', () => {
            if (profileDropdown) profileDropdown.classList.remove('active');
        });
    }

    document.getElementById("logoutBtn").addEventListener("click", () => {
        localStorage.removeItem("adminName");
        localStorage.removeItem("isp_token");
        localStorage.removeItem("companyName");
        window.location.href = 'register.html?view=login';
    });

    function checkAuthError(res) {
        if (res.status === 401 || res.status === 403) {
            localStorage.removeItem("adminName");
            localStorage.removeItem("isp_token");
            window.location.href = 'register.html?view=login';
            return true;
        }
        return false;
    }

    // --- CUSTOM TOAST SYSTEM ---
    function showToast(message, type = 'success') {
        const container = document.getElementById('toastContainer');
        if (!container) return; 

        const toast = document.createElement('div');
        toast.className = `toast ${type}`;

        const iconName = type === 'success' ? 'check-circle' : 'alert-circle';
        const iconColor = type === 'success' ? 'var(--primary)' : '#EF4444';

        toast.innerHTML = `
            <i data-lucide="${iconName}" width="18" style="color: ${iconColor}"></i> 
            <span>${message}</span>
        `;
        container.appendChild(toast);
        if (typeof lucide !== 'undefined') lucide.createIcons({ root: toast });

        setTimeout(() => toast.classList.add('show'), 10);
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function isLiteBoardClient(r) {
        if (!r) return false;
        if (r.is_lite_board) return true;
        const b = String(r.board_name || '').trim().toLowerCase();
        return b === 'hap' || b.includes('rb941') || b.includes('941-2nd') || b.includes('hap lite') || b.includes('hap-lite');
    }

    function renderLiteBadge(r) {
        if (r.lite_mode) {
            return `<span style="display:inline-flex;align-items:center;gap:4px;margin-left:6px;padding:2px 7px;border-radius:999px;font-size:0.68rem;font-weight:700;background:#ECFDF5;color:#059669;border:1px solid #A7F3D0;vertical-align:middle;">Lite Mode</span>`;
        }
        if (isLiteBoardClient(r)) {
            return `<span style="display:inline-flex;align-items:center;gap:4px;margin-left:6px;padding:2px 7px;border-radius:999px;font-size:0.68rem;font-weight:700;background:#FFFBEB;color:#B45309;border:1px solid #FDE68A;vertical-align:middle;" title="Low-RAM RB941 detected — open Manage to enable Lite Mode">Lite Ready</span>`;
        }
        return '';
    }

    function formatLogTime(isoStr) {
        if (!isoStr) return '--';
        try {
            return new Date(isoStr).toLocaleString('en-KE', {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
                hour12: false
            });
        } catch {
            return isoStr;
        }
    }

    function formatKes(val) {
        const num = Number(val || 0);
        return `KES ${num.toLocaleString('en-KE', { minimumFractionDigits: num % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;
    }

    // --- SECTION SWITCHER (ROUTERS | LIVE LOGS | PAYMENT ROUTING) ---
    let currentSection = 'routers';
    const sectionSwitcher = document.getElementById('mikrotikSectionSwitcher');
    const dashboardView = document.getElementById('routers-dashboard-view');
    const logsDedicatedView = document.getElementById('logs-dedicated-view');
    const paymentsRoutingView = document.getElementById('payments-routing-view');
    const wizardView = document.getElementById('onboarding-wizard-view');

    function parseSectionFromHash() {
        const h = (window.location.hash || '').replace(/^#/, '').toLowerCase();
        if (h === 'logs') return 'logs';
        if (h === 'payments' || h === 'payment-routing') return 'payments';
        return 'routers';
    }

    function switchSection(section, updateHash = true) {
        const normalized = section === 'logs' ? 'logs' : (section === 'payments' ? 'payments' : 'routers');
        currentSection = normalized;

        if (wizardView) wizardView.style.display = 'none';
        if (sectionSwitcher) sectionSwitcher.style.display = 'inline-flex';
        if (dashboardView) dashboardView.style.display = currentSection === 'routers' ? 'block' : 'none';
        if (logsDedicatedView) logsDedicatedView.style.display = currentSection === 'logs' ? 'block' : 'none';
        if (paymentsRoutingView) paymentsRoutingView.style.display = currentSection === 'payments' ? 'block' : 'none';

        document.querySelectorAll('.section-tab-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.section === currentSection);
        });

        if (updateHash) {
            const targetHash = currentSection === 'logs' ? '#logs' : (currentSection === 'payments' ? '#payments' : '');
            if (window.location.hash !== targetHash) {
                history.replaceState(null, '', targetHash || window.location.pathname + window.location.search);
            }
        }

        if (currentSection === 'logs') {
            loadFleetLogs(false);
        } else if (currentSection === 'payments') {
            loadPaymentRoutingAndRevenue(false);
        }
    }

    document.querySelectorAll('.section-tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            switchSection(btn.dataset.section, true);
        });
    });

    window.addEventListener('hashchange', () => {
        switchSection(parseSectionFromHash(), false);
    });

    // --- ROUTER QUOTA STRIP & EXTRA-ROUTER NOTICE ---
    function renderRouterQuotaStrip(totalCount) {
        const anchor = document.querySelector('.filter-tabs') || document.querySelector('#routers-dashboard-view table');
        if (!anchor || !anchor.parentNode) return;

        let strip = document.getElementById('routerQuotaStrip');
        if (!strip) {
            strip = document.createElement('div');
            strip.id = 'routerQuotaStrip';
            anchor.parentNode.insertBefore(strip, anchor);
        }

        const extra = Math.max(0, totalCount - INCLUDED_ROUTERS);
        const addonFee = extra * EXTRA_ROUTER_FEE;

        if (extra > 0) {
            strip.style.cssText = 'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;background:#FFFBEB;border:1px solid #FDE68A;color:#92400E;border-radius:10px;padding:10px 14px;margin-bottom:14px;font-size:0.85rem;';
            strip.innerHTML = `
                <div style="display:flex;align-items:center;gap:8px;">
                    <i data-lucide="info" width="16" style="color:#D97706;flex-shrink:0;"></i>
                    <span><strong>${totalCount} routers connected</strong> (${INCLUDED_ROUTERS} included + <strong>${extra} extra</strong>)</span>
                </div>
                <span style="font-weight:600;color:#B45309;">+KES ${addonFee.toLocaleString()}/mo added to next renewal</span>
            `;
        } else {
            const remaining = INCLUDED_ROUTERS - totalCount;
            strip.style.cssText = 'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;background:#F8FAFC;border:1px solid #E2E8F0;color:#334155;border-radius:10px;padding:10px 14px;margin-bottom:14px;font-size:0.85rem;';
            strip.innerHTML = `
                <div style="display:flex;align-items:center;gap:8px;">
                    <i data-lucide="router" width="16" style="color:var(--primary);flex-shrink:0;"></i>
                    <span><strong>${totalCount} / ${INCLUDED_ROUTERS}</strong> included routers used${remaining > 0 ? ` (${remaining} slot${remaining === 1 ? '' : 's'} left)` : ' (plan limit reached)'}</span>
                </div>
                <span style="color:#64748B;">Extra routers: KES ${EXTRA_ROUTER_FEE}/mo each</span>
            `;
        }

        if (typeof lucide !== 'undefined') lucide.createIcons({ root: strip });
    }

    function updateWizardExtraRouterNotice() {
        const s1 = document.getElementById('wizard-step-1');
        if (!s1 || !s1.parentNode) return;

        let notice = document.getElementById('wizardExtraRouterNotice');
        if (allRouters.length >= INCLUDED_ROUTERS) {
            if (!notice) {
                notice = document.createElement('div');
                notice.id = 'wizardExtraRouterNotice';
                notice.style.cssText = 'display:flex;align-items:flex-start;gap:10px;background:#FFFBEB;border:1px solid #FDE68A;color:#92400E;border-radius:10px;padding:12px 14px;margin-bottom:16px;font-size:0.85rem;line-height:1.4;';
                s1.parentNode.insertBefore(notice, s1);
            }
            const nextNum = allRouters.length + 1;
            const newExtra = nextNum - INCLUDED_ROUTERS;
            const newAddon = newExtra * EXTRA_ROUTER_FEE;
            notice.innerHTML = `
                <i data-lucide="alert-circle" width="18" style="color:#D97706;flex-shrink:0;margin-top:1px;"></i>
                <div>
                    <strong>Additional Router Billing (+KES ${EXTRA_ROUTER_FEE}/mo):</strong> You have used all ${INCLUDED_ROUTERS} routers included in your base plan. Connecting router #${nextNum} is allowed immediately and will add <strong>+KES ${newAddon.toLocaleString()}/mo</strong> (${newExtra} extra router${newExtra === 1 ? '' : 's'}) to your next monthly renewal.
                </div>
            `;
            notice.style.display = 'flex';
            if (typeof lucide !== 'undefined') lucide.createIcons({ root: notice });
        } else if (notice) {
            notice.style.display = 'none';
        }
    }

    // --- HEALTH TELEMETRY HELPERS ---
    function getHealthClass(val) {
        const num = Number(val);
        if (num >= 85) return 'health-crit';
        if (num >= 70) return 'health-warn';
        return 'health-good';
    }

    function renderHealthCell(r) {
        if (r.status === 'Offline') {
            const meta = r.board_name ? `<div class="health-meta">${r.board_name} • Offline</div>` : '';
            return `<div style="color: var(--text-muted); font-size: 0.75rem;">No live telemetry${meta}</div>`;
        }

        const hasCpu = r.cpu_load !== null && r.cpu_load !== undefined;
        const hasMem = r.memory_used_pct !== null && r.memory_used_pct !== undefined;

        if (!hasCpu && !hasMem) {
            return `<span style="color: var(--text-muted); font-size: 0.75rem;">Not enabled</span>`;
        }

        const cpu = hasCpu ? Math.min(100, Math.max(0, Number(r.cpu_load))) : 0;
        const mem = hasMem ? Math.min(100, Math.max(0, Number(r.memory_used_pct))) : 0;
        const metaParts = [];
        if (r.uptime) metaParts.push(`Up: ${r.uptime}`);
        if (r.board_name) metaParts.push(r.board_name);

        return `
            <div class="health-cell">
                <div class="health-bar-row">
                    <span class="h-lbl">CPU</span>
                    <div class="health-track"><div class="health-fill ${getHealthClass(cpu)}" style="width: ${cpu}%;"></div></div>
                    <span class="health-pct">${hasCpu ? cpu + '%' : '--'}</span>
                </div>
                <div class="health-bar-row">
                    <span class="h-lbl">RAM</span>
                    <div class="health-track"><div class="health-fill ${getHealthClass(mem)}" style="width: ${mem}%;"></div></div>
                    <span class="health-pct">${hasMem ? mem + '%' : '--'}</span>
                </div>
                ${metaParts.length ? `<div class="health-meta">${metaParts.join(' • ')}</div>` : ''}
            </div>
        `;
    }

    // --- PER-ROUTER PAYMENT ROUTING & REVENUE LOGIC ---
    let routerRevenueMap = {};

    function renderPaymentRoutingSection() {
        const gridEl = document.getElementById('paymentRoutingCards');
        if (!gridEl) return;

        let totalToday = 0;
        let totalMonth = 0;
        let customCount = 0;

        (allRouters || []).forEach(r => {
            if (r.use_custom_payment) customCount++;
            const rev = routerRevenueMap[r.identity] || { today_kes: 0, today_tx: 0, month_kes: 0, month_tx: 0 };
            totalToday += Number(rev.today_kes || 0);
            totalMonth += Number(rev.month_kes || 0);
        });

        const todayEl = document.getElementById('pr-total-today');
        const monthEl = document.getElementById('pr-total-month');
        const customEl = document.getElementById('pr-custom-count');
        if (todayEl) todayEl.textContent = formatKes(totalToday);
        if (monthEl) monthEl.textContent = formatKes(totalMonth);
        if (customEl) customEl.textContent = String(customCount);

        if (!allRouters || allRouters.length === 0) {
            gridEl.innerHTML = `
                <div class="card" style="grid-column: 1 / -1; text-align: center; padding: 44px 20px; color: var(--text-muted); font-size: 0.85rem;">
                    No routers linked yet. Link a MikroTik first to configure per-router payments or track site revenue.
                </div>`;
            return;
        }

        gridEl.innerHTML = allRouters.map(r => {
            const rid = escapeHtml(r.id);
            const rName = escapeHtml(r.name || r.identity || 'Router');
            const rIdent = escapeHtml(r.identity || '');
            const isCustom = Boolean(r.use_custom_payment);
            const chanId = escapeHtml(r.payhero_channel_id || '');
            const labelVal = escapeHtml(r.payhero_account_label || '');
            const phoneVal = escapeHtml(r.support_phone || '');
            const hasKey = Boolean(r.has_custom_payhero_key);
            const rev = routerRevenueMap[r.identity] || { today_kes: 0, today_tx: 0, month_kes: 0, month_tx: 0 };

            const pillHtml = isCustom
                ? `<span class="route-pill route-pill-custom"><i data-lucide="check-circle-2" width="12"></i> Custom Channel${chanId ? ` #${chanId}` : ''}</span>`
                : `<span class="route-pill route-pill-global"><i data-lucide="globe" width="12"></i> Global Fallback</span>`;

            return `
                <div class="payroute-card" data-router-id="${rid}">
                    <div class="payroute-card-top">
                        <div>
                            <div class="payroute-router-title">${rName}</div>
                            <div class="payroute-router-sub">Identity: <code>${rIdent}</code> • ${r.status === 'Online' ? '<span style="color:var(--primary);font-weight:600;">Online</span>' : '<span style="color:var(--text-muted);">Offline</span>'}</div>
                        </div>
                        ${pillHtml}
                    </div>

                    <div class="payroute-rev-strip">
                        <div>
                            <div class="payroute-rev-label">Today</div>
                            <div class="payroute-rev-val" style="color:var(--primary);">${formatKes(rev.today_kes)} <span style="font-size:0.72rem;font-weight:500;color:var(--text-muted);">(${rev.today_tx || 0} tx)</span></div>
                        </div>
                        <div>
                            <div class="payroute-rev-label">Last 30 Days</div>
                            <div class="payroute-rev-val">${formatKes(rev.month_kes)} <span style="font-size:0.72rem;font-weight:500;color:var(--text-muted);">(${rev.month_tx || 0} tx)</span></div>
                        </div>
                    </div>

                    <div class="winbox-top" style="padding:2px 0;">
                        <div>
                            <div style="font-size:0.84rem;font-weight:700;color:var(--text-dark);">Use Custom PayHero Channel</div>
                            <div style="font-size:0.73rem;color:var(--text-muted);">Off = silently uses global PayHero settings.</div>
                        </div>
                        <label class="switch">
                            <input type="checkbox" class="pr-toggle-custom" data-id="${rid}" ${isCustom ? 'checked' : ''}>
                            <span class="slider"></span>
                        </label>
                    </div>

                    <div class="pr-custom-fields" data-id="${rid}" style="display:${isCustom ? 'grid' : 'none'};grid-template-columns:1fr 1fr;gap:10px;">
                        <div>
                            <label class="payroute-field-label">PayHero Channel ID *</label>
                            <input type="text" inputmode="numeric" class="manage-input pr-channel-id" data-id="${rid}" value="${chanId}" placeholder="e.g. 1420">
                        </div>
                        <div>
                            <label class="payroute-field-label">Account / Partner Label</label>
                            <input type="text" class="manage-input pr-account-label" data-id="${rid}" value="${labelVal}" placeholder="e.g. Hostel B Till">
                        </div>
                        <div style="grid-column:1 / -1;">
                            <label class="payroute-field-label">PayHero Auth Token / API Key ${hasKey ? '(Saved)' : '*'}</label>
                            <input type="password" class="manage-input pr-api-key" data-id="${rid}" placeholder="${hasKey ? '•••••••• (leave blank to keep saved key)' : 'Basic ... or Bearer ...'}" autocomplete="new-password">
                        </div>
                    </div>

                    <div>
                        <label class="payroute-field-label">Site Support Phone (Optional Override)</label>
                        <input type="tel" class="manage-input pr-support-phone" data-id="${rid}" value="${phoneVal}" placeholder="Blank = uses global ISP support number">
                    </div>

                    <div class="payroute-actions">
                        <button type="button" class="payroute-link-btn pr-portal-link-btn" data-id="${rid}">
                            <i data-lucide="link" width="13"></i> Refresh Portal Link Script
                        </button>
                        <button type="button" class="btn-primary pr-save-btn" data-id="${rid}" style="padding:8px 16px;font-size:0.82rem;">
                            Save Routing
                        </button>
                    </div>

                    <div class="winbox-addr-row pr-link-box" data-id="${rid}" style="display:none;align-items:flex-start;">
                        <span class="pr-link-text" data-id="${rid}" style="word-break:break-all;font-size:0.72rem;line-height:1.45;"></span>
                        <button type="button" class="btn-copy pr-copy-link-btn" data-id="${rid}" style="padding:6px;" title="Copy Portal Link Script">
                            <i data-lucide="copy" width="14"></i>
                        </button>
                    </div>
                </div>
            `;
        }).join('');

        gridEl.querySelectorAll('.pr-toggle-custom').forEach(chk => {
            chk.addEventListener('change', (e) => {
                const id = e.target.dataset.id;
                const fields = gridEl.querySelector(`.pr-custom-fields[data-id="${CSS.escape(id)}"]`);
                if (fields) fields.style.display = e.target.checked ? 'grid' : 'none';
            });
        });

        gridEl.querySelectorAll('.pr-save-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const id = btn.dataset.id;
                const card = gridEl.querySelector(`.payroute-card[data-router-id="${CSS.escape(id)}"]`);
                if (!card) return;

                const useCustom = Boolean(card.querySelector('.pr-toggle-custom')?.checked);
                const channelId = (card.querySelector('.pr-channel-id')?.value || '').trim();
                const accountLabel = (card.querySelector('.pr-account-label')?.value || '').trim();
                const apiKey = (card.querySelector('.pr-api-key')?.value || '').trim();
                const supportPhone = (card.querySelector('.pr-support-phone')?.value || '').trim();

                if (useCustom && (!channelId || !/^\d+$/.test(channelId))) {
                    showToast("Enter a valid numeric PayHero Channel ID.", "error");
                    return;
                }

                const origText = btn.textContent;
                btn.disabled = true;
                btn.textContent = 'Saving...';

                try {
                    const res = await fetch(`${API_BASE}/api/provision/routers/${encodeURIComponent(id)}/payment-routing`, {
                        method: 'PATCH',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${ispToken}`
                        },
                        body: JSON.stringify({
                            use_custom_payment: useCustom,
                            payhero_channel_id: channelId || null,
                            payhero_account_label: accountLabel || null,
                            payhero_api_key: apiKey || null,
                            support_phone: supportPhone || null
                        })
                    });
                    if (checkAuthError(res)) return;
                    const data = await res.json();
                    if (!res.ok) throw new Error(data.detail || 'Failed to save payment routing');

                    const idx = allRouters.findIndex(item => String(item.id) === String(id));
                    if (idx !== -1 && data.data) {
                        allRouters[idx] = { ...allRouters[idx], ...data.data };
                    }
                    showToast("Payment routing updated!");
                    renderPaymentRoutingSection();
                } catch (err) {
                    showToast(err.message, 'error');
                } finally {
                    btn.disabled = false;
                    btn.textContent = origText;
                }
            });
        });

        gridEl.querySelectorAll('.pr-portal-link-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const id = btn.dataset.id;
                const card = gridEl.querySelector(`.payroute-card[data-router-id="${CSS.escape(id)}"]`);
                const box = card?.querySelector('.pr-link-box');
                const txt = card?.querySelector('.pr-link-text');
                if (!box || !txt) return;

                btn.disabled = true;
                try {
                    const res = await fetch(`${API_BASE}/api/provision/routers/${encodeURIComponent(id)}/portal-link-script`, {
                        headers: { 'Authorization': `Bearer ${ispToken}` }
                    });
                    if (checkAuthError(res)) return;
                    const data = await res.json();
                    if (!res.ok) throw new Error(data.detail || 'Failed to generate portal link script');
                    txt.textContent = data.script;
                    box.style.display = 'flex';
                    if (typeof lucide !== 'undefined') lucide.createIcons({ root: box });
                    showToast("Portal link command ready — paste in WinBox Terminal");
                } catch (err) {
                    showToast(err.message, 'error');
                } finally {
                    btn.disabled = false;
                }
            });
        });

        gridEl.querySelectorAll('.pr-copy-link-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.dataset.id;
                const card = gridEl.querySelector(`.payroute-card[data-router-id="${CSS.escape(id)}"]`);
                const script = card?.querySelector('.pr-link-text')?.textContent || '';
                if (!script) return;
                navigator.clipboard.writeText(script).then(() => showToast("Portal link script copied!"));
            });
        });

        if (typeof lucide !== 'undefined') lucide.createIcons({ root: gridEl });
    }

    async function loadPaymentRoutingAndRevenue(silent = false) {
        try {
            const res = await fetch(`${API_BASE}/api/provision/routers/revenue`, {
                headers: {
                    "Authorization": `Bearer ${ispToken}`,
                    "ngrok-skip-browser-warning": "true"
                }
            });
            if (checkAuthError(res)) return;
            const result = await res.json();
            if (res.ok && result.status === 'success') {
                routerRevenueMap = result.data || {};
            }
        } catch (err) {
            if (!silent) console.error("Failed to load per-router revenue:", err);
        }
        renderPaymentRoutingSection();
    }

    document.getElementById('btnRefreshPaymentRouting')?.addEventListener('click', async () => {
        await loadDashboardRouters();
        await loadPaymentRoutingAndRevenue(false);
    });

    // --- LIVE MIKROTIK DEVICE LOGS & CUSTOM DROPDOWN LOGIC ---
    let activeLogRouterId = 'all';
    let activeLogSeverity = 'all';
    let cachedFleetLogs = [];
    let clearLogsConfirmArmed = false;

    const routerDropdown = document.getElementById('routerDropdown');
    const routerDropdownBtn = document.getElementById('routerDropdownBtn');
    const routerDropdownMenu = document.getElementById('routerDropdownMenu');
    const routerDropdownLabel = document.getElementById('routerDropdownLabel');
    const routerDropdownDot = document.getElementById('routerDropdownDot');

    function closeRouterDropdown() {
        if (!routerDropdown) return;
        routerDropdown.classList.remove('open');
        if (routerDropdownBtn) routerDropdownBtn.setAttribute('aria-expanded', 'false');
    }

    if (routerDropdownBtn && routerDropdown) {
        routerDropdownBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const isOpen = routerDropdown.classList.toggle('open');
            routerDropdownBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        });
        document.addEventListener('click', (e) => {
            if (!routerDropdown.contains(e.target)) closeRouterDropdown();
        });
    }

    function updateDropdownTriggerUI() {
        if (!routerDropdownLabel || !routerDropdownDot) return;
        if (activeLogRouterId === 'all') {
            routerDropdownLabel.textContent = 'All Routers';
            routerDropdownDot.className = 'dd-status-dot dd-dot-all';
            return;
        }
        const match = allRouters.find(r => String(r.id) === String(activeLogRouterId));
        if (match) {
            routerDropdownLabel.textContent = match.name || match.identity || 'Router';
            routerDropdownDot.className = `dd-status-dot ${match.status === 'Online' ? 'dd-dot-online' : 'dd-dot-offline'}`;
        } else {
            activeLogRouterId = 'all';
            routerDropdownLabel.textContent = 'All Routers';
            routerDropdownDot.className = 'dd-status-dot dd-dot-all';
        }
    }

    function populateLogRouterFilter(routers) {
        if (!routerDropdownMenu) return;

        const stillExists = activeLogRouterId === 'all' || (routers || []).some(r => String(r.id) === String(activeLogRouterId));
        if (!stillExists) activeLogRouterId = 'all';

        const items = [
            { id: 'all', label: 'All Routers', dotClass: 'dd-dot-all' },
            ...(routers || []).map(r => ({
                id: String(r.id),
                label: r.name || r.identity || 'Router',
                dotClass: r.status === 'Online' ? 'dd-dot-online' : 'dd-dot-offline'
            }))
        ];

        routerDropdownMenu.innerHTML = items.map(item => {
            const isSelected = String(activeLogRouterId) === item.id;
            return `
                <button type="button" class="custom-dd-item${isSelected ? ' selected' : ''}" data-value="${escapeHtml(item.id)}" role="option" aria-selected="${isSelected}">
                    <span class="custom-dd-item-left">
                        <span class="dd-status-dot ${item.dotClass}"></span>
                        <span>${escapeHtml(item.label)}</span>
                    </span>
                    ${isSelected ? '<i data-lucide="check" width="14"></i>' : ''}
                </button>
            `;
        }).join('');

        routerDropdownMenu.querySelectorAll('.custom-dd-item').forEach(btn => {
            btn.addEventListener('click', () => {
                activeLogRouterId = btn.dataset.value || 'all';
                populateLogRouterFilter(allRouters);
                closeRouterDropdown();
                loadFleetLogs(false);
            });
        });

        updateDropdownTriggerUI();
        if (typeof lucide !== 'undefined') lucide.createIcons({ root: routerDropdownMenu });
    }

    function renderFleetLogsList() {
        const listEl = document.getElementById('fleetLogsList');
        const countEl = document.getElementById('fleetLogsCount');
        const searchVal = (document.getElementById('searchLogsInput')?.value || '').trim().toLowerCase();
        if (!listEl) return;

        const filtered = searchVal
            ? cachedFleetLogs.filter(log => {
                const hay = `${log.router_name || ''} ${log.router_identity || ''} ${log.event_label || ''} ${log.summary || ''} ${log.raw_message || ''} ${log.severity || ''}`.toLowerCase();
                return hay.includes(searchVal);
            })
            : cachedFleetLogs;

        if (countEl) {
            countEl.textContent = `${filtered.length} ${filtered.length === 1 ? 'event' : 'events'}`;
        }

        if (filtered.length === 0) {
            listEl.innerHTML = `
                <div style="text-align: center; padding: 48px 20px; color: var(--text-muted); font-size: 0.85rem;">
                    ${searchVal
                        ? `No logs matching "<strong>${escapeHtml(searchVal)}</strong>".`
                        : 'No router logs yet for this filter. Open <strong>Manage</strong> on any router and click <strong>Enable Logs</strong> to start streaming live events.'}
                </div>`;
            return;
        }

        listEl.innerHTML = filtered.map(log => {
            const sev = (log.severity || 'info').toLowerCase();
            const sevClass = ['critical', 'error', 'warning', 'info'].includes(sev) ? `log-sev-${sev}` : 'log-sev-info';
            const routerName = escapeHtml(log.router_name || log.router_identity || 'Router');
            const eventLabel = escapeHtml(log.event_label || 'System Event');
            const summary = escapeHtml(log.summary || '');
            const rawMsg = escapeHtml(log.raw_message || '');
            const showRaw = rawMsg && rawMsg !== summary;

            return `
                <div class="log-item">
                    <div class="log-item-top">
                        <div class="log-badges">
                            <span class="log-router-pill">${routerName}</span>
                            <span class="log-sev-pill ${sevClass}">${escapeHtml(sev)}</span>
                            <span class="log-event-label">${eventLabel}</span>
                        </div>
                        <span class="log-time">${escapeHtml(formatLogTime(log.created_at))}</span>
                    </div>
                    ${summary ? `<div class="log-summary">${summary}</div>` : ''}
                    ${showRaw ? `<div class="log-raw">${rawMsg}</div>` : ''}
                </div>
            `;
        }).join('');
    }

    async function loadFleetLogs(silent = false) {
        const listEl = document.getElementById('fleetLogsList');
        if (!listEl) return;

        if (!silent) {
            listEl.innerHTML = `<div style="text-align: center; padding: 44px 20px; color: var(--text-muted); font-size: 0.85rem;">Loading live router logs...</div>`;
        }

        try {
            const params = new URLSearchParams({ limit: '100' });
            if (activeLogRouterId && activeLogRouterId !== 'all') params.set('router_id', activeLogRouterId);
            if (activeLogSeverity && activeLogSeverity !== 'all') params.set('severity', activeLogSeverity);

            const res = await fetch(`${API_BASE}/api/provision/logs?${params.toString()}`, {
                headers: {
                    "Authorization": `Bearer ${ispToken}`,
                    "ngrok-skip-browser-warning": "true"
                }
            });
            if (checkAuthError(res)) return;
            const result = await res.json();
            if (!res.ok || result.status !== 'success') {
                throw new Error(result.detail || 'Failed to load router logs');
            }

            cachedFleetLogs = result.data || [];
            renderFleetLogsList();
        } catch (err) {
            if (!silent) {
                listEl.innerHTML = `<div style="text-align: center; padding: 44px 20px; color: #EF4444; font-size: 0.85rem;">Could not load live logs.</div>`;
            }
            console.error("Failed to load fleet logs:", err);
        }
    }

    async function loadModalRouterLogs(routerId) {
        const listEl = document.getElementById('m-router-logs-list');
        if (!listEl || !routerId) return;

        listEl.innerHTML = `<div style="font-size:0.78rem;color:var(--text-muted);text-align:center;padding:12px 0;">Loading logs...</div>`;
        try {
            const res = await fetch(`${API_BASE}/api/provision/logs?router_id=${encodeURIComponent(routerId)}&limit=30`, {
                headers: {
                    "Authorization": `Bearer ${ispToken}`,
                    "ngrok-skip-browser-warning": "true"
                }
            });
            if (checkAuthError(res)) return;
            const result = await res.json();
            if (!res.ok || result.status !== 'success') {
                throw new Error(result.detail || 'Failed to load router logs');
            }

            const logs = result.data || [];
            if (logs.length === 0) {
                listEl.innerHTML = `<div style="font-size:0.78rem;color:var(--text-muted);text-align:center;padding:14px 8px;">No logs received from this router yet. Click <strong>Enable Logs</strong> above and paste the command in WinBox Terminal.</div>`;
                return;
            }

            listEl.innerHTML = logs.map(log => {
                const sev = (log.severity || 'info').toLowerCase();
                const sevClass = ['critical', 'error', 'warning', 'info'].includes(sev) ? `log-sev-${sev}` : 'log-sev-info';
                const eventLabel = escapeHtml(log.event_label || 'System Event');
                const summary = escapeHtml(log.summary || '');
                const rawMsg = escapeHtml(log.raw_message || '');
                const showRaw = rawMsg && rawMsg !== summary;

                return `
                    <div class="modal-log-row">
                        <div class="log-item-top">
                            <div class="log-badges">
                                <span class="log-sev-pill ${sevClass}">${escapeHtml(sev)}</span>
                                <span class="log-event-label" style="font-size:0.78rem;">${eventLabel}</span>
                            </div>
                            <span class="log-time" style="font-size:0.68rem;">${escapeHtml(formatLogTime(log.created_at))}</span>
                        </div>
                        ${summary ? `<div class="log-summary" style="font-size:0.76rem;">${summary}</div>` : ''}
                        ${showRaw ? `<div class="log-raw" style="font-size:0.69rem;">${rawMsg}</div>` : ''}
                    </div>
                `;
            }).join('');
        } catch (err) {
            listEl.innerHTML = `<div style="font-size:0.78rem;color:#EF4444;text-align:center;padding:12px 0;">Failed to load logs.</div>`;
            console.error("Failed to load modal router logs:", err);
        }
    }

    document.querySelectorAll('.log-sev-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.log-sev-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            activeLogSeverity = btn.dataset.severity || 'all';
            loadFleetLogs(false);
        });
    });

    document.getElementById('searchLogsInput')?.addEventListener('input', () => {
        renderFleetLogsList();
    });

    document.getElementById('btnRefreshFleetLogs')?.addEventListener('click', () => {
        loadFleetLogs(false);
    });

    // --- DASHBOARD DATA & LIVE FILTERING LOGIC ---
    let allRouters = [];

    function renderRouters(filterType) {
        const tbody = document.querySelector('table tbody');
        if (!tbody) return;

        let filtered = allRouters;
        if (filterType === 'Online') filtered = allRouters.filter(r => r.status === 'Online');
        if (filterType === 'Offline') filtered = allRouters.filter(r => r.status === 'Offline');
        if (filterType === 'Onboarding') filtered = allRouters.filter(r => r.provisioning_status === 'Awaiting_Services');

        if (filtered.length === 0) {
            const emptyText = filterType === 'All' ? 'routers' : filterType.toLowerCase() + ' routers';
            tbody.innerHTML = `
                <tr>
                    <td colspan="7" style="text-align: center; padding: 48px 20px; color: var(--text-muted);">
                        <i data-lucide="hard-drive" width="40" style="margin-bottom: 12px; opacity: 0.5;"></i>
                        <p style="margin: 0; font-size: 0.9rem;">No ${emptyText} found.</p>
                    </td>
                </tr>`;
        } else {
            tbody.innerHTML = filtered.map(r => `
                <tr>
                    <td>${new Date(r.created_at).toLocaleDateString()}</td>
                    <td><strong>${escapeHtml(r.name || r.identity)}</strong>${renderLiteBadge(r)}</td>
                    <td>${escapeHtml(r.identity)}</td>
                    <td>${escapeHtml(r.ip_address || 'Unknown')}</td>
                    <td>${renderHealthCell(r)}</td>
                    <td><span class="badge" style="padding: 4px 8px; border-radius: 12px; font-size: 0.75rem; background: ${r.status === 'Online' ? 'var(--primary-light)' : '#FEE2E2'}; color: ${r.status === 'Online' ? 'var(--primary)' : '#EF4444'};">${r.status}</span></td>
                    <td style="text-align: right;"><button class="btn btn-sm action-btn btn-manage-router" data-id="${r.id}" style="padding: 4px 10px; border: 1px solid #E2E8F0; background: transparent; border-radius: 6px; cursor: pointer; color: var(--text-dark); font-weight: 500; transition: all 0.2s;" onmouseover="this.style.background='#F1F5F9'" onmouseout="this.style.background='transparent'">Manage</button></td>
                </tr>
            `).join('');

            tbody.querySelectorAll('.btn-manage-router').forEach(btn => {
                btn.addEventListener('click', () => openManageModal(btn.dataset.id));
            });
        }
        if (typeof lucide !== 'undefined') lucide.createIcons();
    }

    // --- LITE MODE (RB941) MANAGE MODAL SECTION ---
    function renderManageLiteModeSection(r) {
        const existing = document.getElementById('liteModeManageBox');
        const showLite = Boolean(r && (r.lite_mode || isLiteBoardClient(r)));

        if (!showLite) {
            if (existing) existing.style.display = 'none';
            return;
        }

        let box = existing;
        if (!box) {
            box = document.createElement('div');
            box.id = 'liteModeManageBox';
            const healthScriptBox = document.getElementById('healthScriptBox');
            const anchorParent = healthScriptBox?.parentElement;
            if (anchorParent && anchorParent.parentNode) {
                anchorParent.parentNode.insertBefore(box, anchorParent.nextSibling);
            } else {
                const formEl = document.getElementById('formManageRouter');
                if (formEl && formEl.parentNode) {
                    formEl.parentNode.insertBefore(box, formEl);
                } else {
                    return;
                }
            }
        }

        box.style.display = 'block';
        const isActive = Boolean(r.lite_mode);

        if (isActive) {
            box.style.cssText = 'display:block;margin:14px 0;padding:12px 14px;border-radius:12px;background:#ECFDF5;border:1px solid #A7F3D0;';
            box.innerHTML = `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                    <div>
                        <div style="display:flex;align-items:center;gap:6px;font-size:0.84rem;font-weight:700;color:#065F46;">
                            <i data-lucide="zap" width="15" style="color:#059669;"></i>
                            Lite Mode Active (RB941)
                        </div>
                        <div style="font-size:0.74rem;color:#047857;margin-top:2px;">
                            Low-RAM &amp; CPU optimizations are locked in. Active sessions stay protected.
                        </div>
                    </div>
                    <button type="button" id="btnGenerateLiteScript" style="padding:6px 11px;border-radius:8px;border:1px solid #6EE7B7;background:#FFFFFF;color:#047857;font-size:0.74rem;font-weight:600;cursor:pointer;">
                        Get Script
                    </button>
                </div>
                <div style="margin-top:8px;font-size:0.72rem;color:#047857;background:rgba(255,255,255,0.65);border-radius:8px;padding:7px 9px;line-height:1.4;">
                    <strong>Tip:</strong> On RouterOS v7, an optional off-peak reboot (e.g. 3 AM) frees any previously cached RAM.
                </div>
                <div class="winbox-addr-row" id="liteScriptBox" style="display:none;margin-top:10px;align-items:flex-start;">
                    <span id="liteScriptText" style="word-break:break-all;font-size:0.72rem;line-height:1.45;"></span>
                    <button type="button" class="btn-copy" id="btnCopyLiteScript" style="padding:6px;" title="Copy Lite Mode Script">
                        <i data-lucide="copy" width="14"></i>
                    </button>
                </div>
            `;
        } else {
            box.style.cssText = 'display:block;margin:14px 0;padding:12px 14px;border-radius:12px;background:#FFFBEB;border:1px solid #FDE68A;';
            box.innerHTML = `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                    <div style="flex:1;min-width:190px;">
                        <div style="display:flex;align-items:center;gap:6px;font-size:0.84rem;font-weight:700;color:#92400E;">
                            <i data-lucide="cpu" width="15" style="color:#D97706;"></i>
                            Low-RAM Router Detected (${escapeHtml(r.board_name || 'RB941')})
                        </div>
                        <div style="font-size:0.74rem;color:#B45309;margin-top:2px;line-height:1.4;">
                            Switch to <strong>Lite Mode</strong> to cap DNS/log RAM and stop crashes—<strong>zero online customers dropped</strong>.
                        </div>
                    </div>
                    <button type="button" id="btnGenerateLiteScript" style="padding:8px 13px;border-radius:8px;border:none;background:#D97706;color:#FFFFFF;font-size:0.76rem;font-weight:700;cursor:pointer;white-space:nowrap;">
                        Enable Lite Mode
                    </button>
                </div>
                <div class="winbox-addr-row" id="liteScriptBox" style="display:none;margin-top:10px;align-items:flex-start;">
                    <span id="liteScriptText" style="word-break:break-all;font-size:0.72rem;line-height:1.45;"></span>
                    <button type="button" class="btn-copy" id="btnCopyLiteScript" style="padding:6px;" title="Copy Lite Mode Script">
                        <i data-lucide="copy" width="14"></i>
                    </button>
                </div>
                <div id="liteRebootTip" style="display:none;margin-top:8px;font-size:0.72rem;color:#92400E;background:rgba(255,255,255,0.75);border-radius:8px;padding:7px 9px;line-height:1.4;"></div>
            `;
        }

        const genBtn = box.querySelector('#btnGenerateLiteScript');
        const copyBtn = box.querySelector('#btnCopyLiteScript');

        genBtn?.addEventListener('click', async () => {
            if (!activeRouter) return;
            const origLabel = genBtn.textContent;
            genBtn.disabled = true;
            genBtn.textContent = 'Loading...';
            try {
                const res = await fetch(`${API_BASE}/api/provision/routers/${encodeURIComponent(activeRouter.id)}/lite-optimize-script`, {
                    headers: { 'Authorization': `Bearer ${ispToken}` }
                });
                if (checkAuthError(res)) return;
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || 'Failed to generate Lite Mode script');

                const scriptTextEl = box.querySelector('#liteScriptText');
                const scriptBoxEl = box.querySelector('#liteScriptBox');
                const tipEl = box.querySelector('#liteRebootTip');

                if (scriptTextEl) scriptTextEl.textContent = data.script || '';
                if (scriptBoxEl) scriptBoxEl.style.display = 'flex';
                if (tipEl) {
                    const tipMsg = data.reboot_tip || 'Paste in WinBox Terminal (0 customers dropped). Optional off-peak reboot (e.g. 3 AM) frees cached RAM on RouterOS v7.';
                    tipEl.innerHTML = `<strong>Next:</strong> Paste this in WinBox Terminal—your router will confirm <strong>Lite Mode Active</strong> on its next heartbeat (~60s). ${escapeHtml(tipMsg)}`;
                    tipEl.style.display = 'block';
                }

                if (data.script && navigator.clipboard) {
                    navigator.clipboard.writeText(data.script).catch(() => {});
                }
                if (typeof lucide !== 'undefined') lucide.createIcons({ root: box });
                showToast('Lite Mode command copied — paste in WinBox Terminal (0 users dropped)');
            } catch (err) {
                showToast(err.message, 'error');
            } finally {
                genBtn.disabled = false;
                genBtn.textContent = origLabel;
            }
        });

        copyBtn?.addEventListener('click', () => {
            const script = box.querySelector('#liteScriptText')?.textContent || '';
            if (!script) return;
            navigator.clipboard.writeText(script).then(() => showToast('Lite Mode script copied!'));
        });

        if (typeof lucide !== 'undefined') lucide.createIcons({ root: box });
    }

    // --- MANAGE ROUTER MODAL LOGIC ---
    let activeRouter = null;
    let deleteConfirmArmed = false;

    function openManageModal(routerId) {
        activeRouter = allRouters.find(r => r.id === routerId);
        if (!activeRouter) return;
        deleteConfirmArmed = false;
        clearLogsConfirmArmed = false;

        document.getElementById('manageModalTitle').textContent = activeRouter.name || activeRouter.identity;
        const statusEl = document.getElementById('m-status');
        statusEl.textContent = activeRouter.status || 'Unknown';
        statusEl.style.color = activeRouter.status === 'Online' ? 'var(--primary)' : '#EF4444';
        document.getElementById('m-lastseen').textContent = activeRouter.last_seen_at
            ? new Date(activeRouter.last_seen_at).toLocaleString('en-KE', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
            : 'Never';
        document.getElementById('m-wgip').textContent = activeRouter.wg_ip || 'Not assigned';
        document.getElementById('m-wanip').textContent = activeRouter.ip_address || 'Unknown';
        document.getElementById('m-input-name').value = activeRouter.name || activeRouter.identity || '';
        document.getElementById('m-input-location').value = activeRouter.location || '';

        // Populate Live Health Telemetry
        const hasCpu = activeRouter.cpu_load !== null && activeRouter.cpu_load !== undefined;
        const hasMem = activeRouter.memory_used_pct !== null && activeRouter.memory_used_pct !== undefined;
        const cpu = hasCpu ? Math.min(100, Math.max(0, Number(activeRouter.cpu_load))) : 0;
        const mem = hasMem ? Math.min(100, Math.max(0, Number(activeRouter.memory_used_pct))) : 0;

        const healthMeta = document.getElementById('m-health-meta');
        if (healthMeta) {
            const model = activeRouter.board_name || 'Unknown';
            const ver = activeRouter.routeros_version && activeRouter.routeros_version !== 'Unknown' ? ` (v${activeRouter.routeros_version})` : '';
            const up = activeRouter.uptime || '--';
            healthMeta.textContent = `Model: ${model}${ver} • Uptime: ${up}`;
        }

        const cpuBar = document.getElementById('m-cpu-bar');
        const cpuVal = document.getElementById('m-cpu-val');
        const memBar = document.getElementById('m-mem-bar');
        const memVal = document.getElementById('m-mem-val');
        if (cpuBar && cpuVal) {
            cpuBar.style.width = `${hasCpu ? cpu : 0}%`;
            cpuBar.className = `health-fill ${getHealthClass(cpu)}`;
            cpuVal.textContent = hasCpu ? `${cpu}%` : '--';
        }
        if (memBar && memVal) {
            memBar.style.width = `${hasMem ? mem : 0}%`;
            memBar.className = `health-fill ${getHealthClass(mem)}`;
            memVal.textContent = hasMem ? `${mem}%` : '--';
        }

        const healthScriptBox = document.getElementById('healthScriptBox');
        if (healthScriptBox) healthScriptBox.style.display = 'none';

        renderManageLiteModeSection(activeRouter);

        const syslogScriptBox = document.getElementById('syslogScriptBox');
        if (syslogScriptBox) syslogScriptBox.style.display = 'none';
        const clearLogsBtn = document.getElementById('btnClearModalLogs');
        if (clearLogsBtn) clearLogsBtn.innerHTML = `<i data-lucide="trash-2" width="13"></i>`;

        const toggle = document.getElementById('toggleRemoteWinbox');
        const addrBox = document.getElementById('winboxAddrBox');
        const addrText = document.getElementById('winboxAddrText');
        const pppoeBox = document.getElementById('pppoeScriptBox');
        const antiTetherBox = document.getElementById('antiTetherScriptBox');
        const delBtn = document.getElementById('btnDeleteRouter');
        if (delBtn) delBtn.innerHTML = `<i data-lucide="trash-2" width="14"></i> Unlink Router`;
        if (pppoeBox) pppoeBox.style.display = 'none';
        if (antiTetherBox) antiTetherBox.style.display = 'none';

        toggle.checked = !!activeRouter.remote_access_enabled;
        if (activeRouter.remote_access_enabled && activeRouter.remote_port) {
            addrText.textContent = `212.95.56.131:${activeRouter.remote_port}`;
            addrBox.style.display = 'flex';
        } else {
            addrBox.style.display = 'none';
        }

        document.getElementById('manageModal').classList.add('active');
        if (typeof lucide !== 'undefined') lucide.createIcons();
        loadModalRouterLogs(activeRouter.id);
    }

    document.getElementById('btnCloseManage')?.addEventListener('click', () => {
        document.getElementById('manageModal').classList.remove('active');
    });

    document.getElementById('btnGenerateSyslogScript')?.addEventListener('click', async () => {
        if (!activeRouter) return;
        const btn = document.getElementById('btnGenerateSyslogScript');
        btn.disabled = true;
        btn.textContent = 'Loading...';
        try {
            const res = await fetch(`${API_BASE}/api/provision/routers/${activeRouter.id}/syslog-script`, {
                headers: { 'Authorization': `Bearer ${ispToken}` }
            });
            if (checkAuthError(res)) return;
            const data = await res.json();
            if (!res.ok) throw new Error(data.detail || 'Failed to generate syslog script');
            document.getElementById('syslogScriptText').textContent = data.script;
            document.getElementById('syslogScriptBox').style.display = 'flex';
            if (typeof lucide !== 'undefined') lucide.createIcons();
            showToast('Syslog command ready — paste in WinBox Terminal');
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            btn.disabled = false;
            btn.textContent = 'Enable Logs';
        }
    });

    document.getElementById('btnCopySyslogScript')?.addEventListener('click', () => {
        const script = document.getElementById('syslogScriptText').textContent;
        if (!script) return;
        navigator.clipboard.writeText(script).then(() => showToast('Syslog script copied!'));
    });

    document.getElementById('btnRefreshModalLogs')?.addEventListener('click', () => {
        if (!activeRouter) return;
        loadModalRouterLogs(activeRouter.id);
    });

    document.getElementById('btnClearModalLogs')?.addEventListener('click', async () => {
        if (!activeRouter) return;
        const btn = document.getElementById('btnClearModalLogs');
        if (!clearLogsConfirmArmed) {
            clearLogsConfirmArmed = true;
            btn.textContent = 'Confirm?';
            setTimeout(() => {
                if (clearLogsConfirmArmed) {
                    clearLogsConfirmArmed = false;
                    btn.innerHTML = `<i data-lucide="trash-2" width="13"></i>`;
                    if (typeof lucide !== 'undefined') lucide.createIcons({ root: btn });
                }
            }, 4000);
            return;
        }
        clearLogsConfirmArmed = false;
        btn.disabled = true;
        try {
            const res = await fetch(`${API_BASE}/api/provision/routers/${activeRouter.id}/logs`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${ispToken}` }
            });
            if (checkAuthError(res)) return;
            if (!res.ok) throw new Error('Failed to clear router logs');
            showToast('Router logs cleared');
            loadModalRouterLogs(activeRouter.id);
            if (currentSection === 'logs') loadFleetLogs(true);
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = `<i data-lucide="trash-2" width="13"></i>`;
            if (typeof lucide !== 'undefined') lucide.createIcons({ root: btn });
        }
    });

    document.getElementById('btnGenerateHealthScript')?.addEventListener('click', async () => {
        if (!activeRouter) return;
        const btn = document.getElementById('btnGenerateHealthScript');
        btn.disabled = true;
        btn.textContent = 'Loading...';
        try {
            const res = await fetch(`${API_BASE}/api/provision/routers/${activeRouter.id}/health-script`, {
                headers: { 'Authorization': `Bearer ${ispToken}` }
            });
            if (checkAuthError(res)) return;
            const data = await res.json();
            if (!res.ok) throw new Error(data.detail || 'Failed to generate telemetry script');
            document.getElementById('healthScriptText').textContent = data.script;
            document.getElementById('healthScriptBox').style.display = 'flex';
            if (typeof lucide !== 'undefined') lucide.createIcons();
            showToast('Health telemetry command ready — paste in WinBox Terminal');
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            btn.disabled = false;
            btn.textContent = 'Enable Telemetry';
        }
    });

    document.getElementById('btnCopyHealthScript')?.addEventListener('click', () => {
        const script = document.getElementById('healthScriptText').textContent;
        if (!script) return;
        navigator.clipboard.writeText(script).then(() => showToast('Health telemetry script copied!'));
    });

    document.getElementById('toggleRemoteWinbox')?.addEventListener('change', async (e) => {
        if (!activeRouter) return;
        const enabled = e.target.checked;
        e.target.disabled = true;
        try {
            const res = await fetch(`${API_BASE}/api/provision/routers/${activeRouter.id}/remote-access`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${ispToken}` },
                body: JSON.stringify({ enabled })
            });
            if (checkAuthError(res)) return;
            const data = await res.json();
            if (!res.ok) throw new Error(data.detail || 'Failed to toggle remote access');

            activeRouter.remote_access_enabled = data.enabled;
            const addrBox = document.getElementById('winboxAddrBox');
            document.getElementById('winboxAddrText').textContent = data.winbox_address;
            addrBox.style.display = data.enabled ? 'flex' : 'none';
            showToast(data.enabled ? `Remote WinBox enabled (${data.winbox_address})` : 'Remote WinBox disabled');
        } catch (err) {
            e.target.checked = !enabled;
            showToast(err.message, 'error');
        } finally {
            e.target.disabled = false;
        }
    });

    document.getElementById('btnCopyWinbox')?.addEventListener('click', () => {
        const addr = document.getElementById('winboxAddrText').textContent;
        navigator.clipboard.writeText(addr).then(() => showToast(`Copied ${addr}`));
    });

    document.getElementById('btnGeneratePppoeScript')?.addEventListener('click', async () => {
        if (!activeRouter) return;
        const btn = document.getElementById('btnGeneratePppoeScript');
        const iface = (document.getElementById('m-pppoe-iface')?.value || 'ispconnect-bridge').trim();
        btn.disabled = true;
        btn.textContent = 'Loading...';
        try {
            const res = await fetch(`${API_BASE}/api/provision/routers/${activeRouter.id}/pppoe-script?interface=${encodeURIComponent(iface)}`, {
                headers: { 'Authorization': `Bearer ${ispToken}` }
            });
            if (checkAuthError(res)) return;
            const data = await res.json();
            if (!res.ok) throw new Error(data.detail || 'Failed to generate PPPoE script');
            document.getElementById('pppoeScriptText').textContent = data.script;
            document.getElementById('pppoeScriptBox').style.display = 'flex';
            if (typeof lucide !== 'undefined') lucide.createIcons();
            showToast('PPPoE WinBox script ready to copy');
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            btn.disabled = false;
            btn.textContent = 'Get Script';
        }
    });

    document.getElementById('btnCopyPppoeScript')?.addEventListener('click', () => {
        const script = document.getElementById('pppoeScriptText').textContent;
        if (!script) return;
        navigator.clipboard.writeText(script).then(() => showToast('PPPoE script copied to clipboard!'));
    });

    async function fetchAntiTetherScript(enabled, btn, defaultLabel) {
        if (!activeRouter) return;
        btn.disabled = true;
        btn.textContent = 'Loading...';
        try {
            const res = await fetch(`${API_BASE}/api/provision/routers/${activeRouter.id}/anti-tether-script?enabled=${enabled}`, {
                headers: { 'Authorization': `Bearer ${ispToken}` }
            });
            if (checkAuthError(res)) return;
            const data = await res.json();
            if (!res.ok) throw new Error(data.detail || 'Failed to generate anti-tethering script');
            document.getElementById('antiTetherScriptText').textContent = data.script;
            document.getElementById('antiTetherScriptBox').style.display = 'flex';
            if (typeof lucide !== 'undefined') lucide.createIcons();
            showToast(enabled
                ? 'Anti-tethering enable command ready — paste in WinBox Terminal'
                : 'Anti-tethering disable command ready — paste in WinBox Terminal');
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            btn.disabled = false;
            btn.textContent = defaultLabel;
        }
    }

    document.getElementById('btnGenerateAntiTetherEnable')?.addEventListener('click', (e) => {
        fetchAntiTetherScript(true, e.currentTarget, 'Enable Script');
    });

    document.getElementById('btnGenerateAntiTetherDisable')?.addEventListener('click', (e) => {
        fetchAntiTetherScript(false, e.currentTarget, 'Disable');
    });

    document.getElementById('btnCopyAntiTetherScript')?.addEventListener('click', () => {
        const script = document.getElementById('antiTetherScriptText').textContent;
        if (!script) return;
        navigator.clipboard.writeText(script).then(() => showToast('Anti-tethering script copied!'));
    });

    document.getElementById('formManageRouter')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!activeRouter) return;
        const btn = document.getElementById('btnSaveRouter');
        btn.disabled = true;
        btn.textContent = 'Saving...';
        try {
            const res = await fetch(`${API_BASE}/api/provision/routers/${activeRouter.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${ispToken}` },
                body: JSON.stringify({
                    name: document.getElementById('m-input-name').value.trim(),
                    location: document.getElementById('m-input-location').value.trim()
                })
            });
            if (checkAuthError(res)) return;
            if (!res.ok) throw new Error('Failed to update router');
            showToast('Router details saved');
            document.getElementById('manageModal').classList.remove('active');
            loadDashboardRouters();
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            btn.disabled = false;
            btn.textContent = 'Save Changes';
        }
    });

    document.getElementById('btnDeleteRouter')?.addEventListener('click', async () => {
        if (!activeRouter) return;
        const btn = document.getElementById('btnDeleteRouter');
        if (!deleteConfirmArmed) {
            deleteConfirmArmed = true;
            btn.innerHTML = `<i data-lucide="alert-triangle" width="14"></i> Click again to confirm`;
            if (typeof lucide !== 'undefined') lucide.createIcons();
            return;
        }
        try {
            const res = await fetch(`${API_BASE}/api/provision/routers/${activeRouter.id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${ispToken}` }
            });
            if (checkAuthError(res)) return;
            if (!res.ok) throw new Error('Failed to unlink router');
            showToast('Router unlinked');
            document.getElementById('manageModal').classList.remove('active');
            loadDashboardRouters();
        } catch (err) {
            showToast(err.message, 'error');
        }
    });

    const filterTabs = document.querySelectorAll('.filter-tabs .filter-btn');
    filterTabs.forEach(btn => {
        btn.addEventListener('click', () => {
            filterTabs.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            renderRouters(btn.getAttribute('data-filter'));
        });
    });

    document.querySelectorAll('.metric-card').forEach(card => {
        card.addEventListener('click', () => {
            const filter = card.getAttribute('data-filter');
            const targetTab = document.querySelector(`.filter-tabs .filter-btn[data-filter="${filter}"]`);
            if (targetTab) targetTab.click();
        });
    });

    async function loadDashboardRouters() {
        try {
            const response = await fetch(`${API_BASE}/api/provision/routers`, {
                headers: { 
                    "Authorization": `Bearer ${ispToken}`,
                    "ngrok-skip-browser-warning": "true" 
                }
            });
            
            if (checkAuthError(response)) return;
            const result = await response.json();

            if (result.status === "success") {
                const now = new Date();
                
                result.data.forEach(r => {
                    if (r.last_seen_at) {
                        const lastSeen = new Date(r.last_seen_at);
                        const diffMinutes = (now - lastSeen) / (1000 * 60);
                        const offlineGraceMins = (r.lite_mode || isLiteBoardClient(r)) ? 4 : 3;
                        if (diffMinutes > offlineGraceMins) {
                            r.status = 'Offline';
                        }
                    }
                });
                
                allRouters = result.data;

                const totalCount = allRouters.length;
                const onlineCount = allRouters.filter(r => r.status === 'Online').length;
                const offlineCount = allRouters.filter(r => r.status === 'Offline').length;
                const onboardingCount = allRouters.filter(r => r.provisioning_status === 'Awaiting_Services').length;

                if(document.getElementById('stat-total')) document.getElementById('stat-total').innerText = totalCount;
                if(document.getElementById('stat-online')) document.getElementById('stat-online').innerText = onlineCount;
                if(document.getElementById('stat-offline')) document.getElementById('stat-offline').innerText = offlineCount;
                if(document.getElementById('stat-onboarding')) document.getElementById('stat-onboarding').innerText = onboardingCount;

                const tabAll = document.querySelector('.filter-tabs .filter-btn[data-filter="All"]');
                const tabOnline = document.querySelector('.filter-tabs .filter-btn[data-filter="Online"]');
                const tabOffline = document.querySelector('.filter-tabs .filter-btn[data-filter="Offline"]');
                const tabOnboarding = document.querySelector('.filter-tabs .filter-btn[data-filter="Onboarding"]');
                
                if(tabAll) tabAll.innerText = `All (${totalCount})`;
                if(tabOnline) tabOnline.innerText = `Online (${onlineCount})`;
                if(tabOffline) tabOffline.innerText = `Offline (${offlineCount})`;
                if(tabOnboarding) tabOnboarding.innerText = `Onboarding (${onboardingCount})`;

                renderRouterQuotaStrip(totalCount);
                updateWizardExtraRouterNotice();
                populateLogRouterFilter(allRouters);
                renderPaymentRoutingSection();

                const activeTab = document.querySelector('.filter-tabs .filter-btn.active');
                renderRouters(activeTab ? activeTab.getAttribute('data-filter') : 'All');
            }
        } catch (err) {
            console.error("Failed to load dashboard routers:", err);
        }
    }

    // Initialize routers + active section (supports #logs and #payments)
    loadDashboardRouters();
    const initialSection = parseSectionFromHash();
    if (initialSection !== 'routers') {
        switchSection(initialSection, false);
    }

    setInterval(loadDashboardRouters, 60000);
    setInterval(() => {
        if (currentSection === 'logs' && logsDedicatedView && logsDedicatedView.style.display !== 'none') {
            loadFleetLogs(true);
        }
    }, 15000);

    // --- WIZARD LOGIC ---
    let activeProvisioningToken = null; 
    let pollingInterval;

    const step1 = document.getElementById('wizard-step-1');
    const step2 = document.getElementById('wizard-step-2');
    const step3 = document.getElementById('wizard-step-3');
    
    const step3Form = document.getElementById('wizard-step-3-form');
    const step3Terminal = document.getElementById('wizard-step-3-terminal');

    const ind1 = document.getElementById('step-1-indicator');
    const ind2 = document.getElementById('step-2-indicator');
    const ind3 = document.getElementById('step-3-indicator'); 

    const btnLinkMikrotik = document.getElementById('btn-link-mikrotik');
    if (btnLinkMikrotik) {
        btnLinkMikrotik.addEventListener('click', () => {
            if (sectionSwitcher) sectionSwitcher.style.display = 'none';
            if (dashboardView) dashboardView.style.display = 'none';
            if (logsDedicatedView) logsDedicatedView.style.display = 'none';
            if (paymentsRoutingView) paymentsRoutingView.style.display = 'none';
            if (wizardView) wizardView.style.display = 'block';
            resetWizard();
            updateWizardExtraRouterNotice();
        });
    }

    const btnCancelOnboarding = document.getElementById('btn-cancel-onboarding');
    if (btnCancelOnboarding) {
        btnCancelOnboarding.addEventListener('click', () => {
            switchSection('routers', true);
            resetWizard();
        });
    }

    const btnNextStep1 = document.getElementById('btn-next-step-1');
    if (btnNextStep1) {
        btnNextStep1.addEventListener('click', () => {
            step1.style.display = 'none';
            step2.style.display = 'block';
            ind2.classList.add('active');
        });
    }

    const btnBackStep2 = document.getElementById('btn-back-step-2');
    if (btnBackStep2) {
        btnBackStep2.addEventListener('click', () => {
            step2.style.display = 'none';
            step1.style.display = 'block';
            ind2.classList.remove('active');
        });
    }

    const btnNextStep2 = document.getElementById('btn-next-step-2');
    if (btnNextStep2) {
        btnNextStep2.addEventListener('click', () => {
            step2.style.display = 'none';
            step3.style.display = 'block';
            ind3.classList.add('active');
        });
    }

    const btnBackStep3 = document.getElementById('btn-back-step-3');
    if (btnBackStep3) {
        btnBackStep3.addEventListener('click', () => {
            step3.style.display = 'none';
            step2.style.display = 'block';
            ind3.classList.remove('active');
        });
    }

    // Step 3: Generate Script & Provision
    const btnGenerateScript = document.getElementById('btn-generate-script');
    if (btnGenerateScript) {
        btnGenerateScript.addEventListener('click', async () => {
            
            const identityInput = document.getElementById('mikrotik-identity');
            const identity = identityInput ? identityInput.value.trim() : '';

            if(!identity) {
                showToast("Please enter a MikroTik Identity.", "error");
                if (identityInput) identityInput.focus();
                return;
            }

            const originalBtnText = btnGenerateScript.innerHTML;
            btnGenerateScript.disabled = true;
            btnGenerateScript.innerHTML = `<div class="spinner" style="width:16px;height:16px;border-width:2px;border-top-color:#fff;display:inline-block;vertical-align:middle;margin-right:8px;"></div> Generating...`;

            try {
                const response = await fetch(`${API_BASE}/api/provision/init`, {
                    method: 'POST',
                    headers: { 
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${ispToken}`
                    },
                    body: JSON.stringify({
                        identity: identity,
                        backend_url: API_BASE
                    })
                });

                if (checkAuthError(response)) return;
                if (!response.ok) throw new Error("Failed to initialize provisioning session");

                const data = await response.json();
                activeProvisioningToken = data.token; 

                if (step3Form) step3Form.style.display = 'none';
                if (step3Terminal) step3Terminal.style.display = 'block';

                const provisioningCommandText = document.getElementById('provisioning-command-text');
                if (provisioningCommandText) {
                    provisioningCommandText.innerText = data.command;
                }

                showToast("Provisioning command generated.");
                startPollingBackend(data.token);

            } catch (err) {
                console.error(err);
                showToast("Failed to connect to backend server.", "error");
            } finally {
                btnGenerateScript.disabled = false;
                btnGenerateScript.innerHTML = originalBtnText;
            }
        });
    }

    // --- UNIVERSAL COPY BUTTON LOGIC ---
    document.querySelectorAll('.btn-copy').forEach(btn => {
        if (btn.id === 'btnCopyWinbox' || btn.id === 'btnCopyPppoeScript' || btn.id === 'btnCopyHealthScript' || btn.id === 'btnCopySyslogScript' || btn.id === 'btnCopyAntiTetherScript' || btn.id === 'btnCopyLiteScript' || btn.classList.contains('pr-copy-link-btn')) return;
        btn.removeAttribute('onclick');
        btn.addEventListener('click', () => {
            let textToCopy = "";
            const dataCommand = btn.getAttribute('data-command');
            
            if (dataCommand) {
                textToCopy = dataCommand; 
            } else if (btn.id === 'btn-copy-command') {
                const textElem = document.getElementById('provisioning-command-text');
                if (textElem) textToCopy = textElem.innerText; 
            } else {
                const prevElem = btn.previousElementSibling;
                if (prevElem && prevElem.tagName === 'CODE') {
                    textToCopy = prevElem.innerText;
                }
            }

            if (!textToCopy) return;

            navigator.clipboard.writeText(textToCopy).then(() => {
                btn.innerHTML = `<i data-lucide="check" width="20" color="var(--primary)"></i>`;
                if (typeof lucide !== 'undefined') lucide.createIcons({ root: btn });
                
                showToast("Command copied to clipboard!");

                setTimeout(() => {
                    btn.innerHTML = `<i data-lucide="copy" width="20"></i>`;
                    if (typeof lucide !== 'undefined') lucide.createIcons({ root: btn });
                }, 2000);
            }).catch(err => {
                console.error("Clipboard copy failed:", err);
                showToast("Failed to copy command.", "error");
            });
        });
    });

    function startPollingBackend(token) {
        clearInterval(pollingInterval);
        const pollingText = document.getElementById('polling-text');
        if (pollingText) pollingText.innerText = "Waiting for router to connect...";

        pollingInterval = setInterval(async () => {
            try {
                const response = await fetch(`${API_BASE}/api/provision/status/${token}`, {
                    headers: {
                        "Authorization": `Bearer ${ispToken}`,
                        "ngrok-skip-browser-warning": "true"
                    }
                });
                if (checkAuthError(response)) return;
                if (!response.ok) return;

                const data = await response.json();
                if (data.status === "connected") {
                    clearInterval(pollingInterval);
                    showToast("Router successfully provisioned and ready!");

                    switchSection('routers', true);
                    loadDashboardRouters();
                    resetWizard();
                }
            } catch (err) {
                console.error("Status check failed:", err);
            }
        }, 2000); 
    }

    function resetWizard() {
        clearInterval(pollingInterval);
        activeProvisioningToken = null; 

        if (step1) step1.style.display = 'block';
        if (step2) step2.style.display = 'none';
        if (step3) step3.style.display = 'none';
        
        if (step3Form) step3Form.style.display = 'block';
        if (step3Terminal) step3Terminal.style.display = 'none';

        if (ind1) ind1.classList.add('active');
        if (ind2) ind2.classList.remove('active');
        if (ind3) ind3.classList.remove('active');

        const identityInput = document.getElementById('mikrotik-identity');
        if (identityInput) identityInput.value = '';
    }
});
