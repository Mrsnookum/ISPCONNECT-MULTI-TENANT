document.addEventListener("DOMContentLoaded", () => {
    const API_GM = "https://api.ispconnect.co.ke/api/godmode";
    const API_SUPPORT_ADMIN = "https://api.ispconnect.co.ke/api/support/admin";
    const IDLE_LIMIT_MS = 30 * 60 * 1000; // 30 minutes

    let gmToken = localStorage.getItem("godmode_token") || "";
    let currentPeriod = "monthly";
    let currentMonth = new Date().toISOString().slice(0, 7);
    let currentView = "overview";
    let tenantStatusFilter = "all";
    let ledgerTypeFilter = "all";
    let adsFilter = "all";

    let cachedOverview = null;
    let cachedTenants = [];
    let cachedAds = [];
    let cachedLedger = [];
    let cachedRouters = [];
    let cachedAudit = [];
    let cachedSupportAgents = [];
    let cachedSupportComms = [];
    let cachedSupportAudit = [];
    let cachedSupportSessions = [];
    let cachedSupportIncidents = [];

    const charts = {};
    let idleTimer = null;

    // =========================================================
    // 1. UTILITIES, THEME & TOASTS
    // =========================================================
    function escapeHtml(val) {
        return String(val ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function fmtKES(num) {
        const n = Number(num || 0);
        return `KES ${n.toLocaleString("en-KE", { maximumFractionDigits: 2 })}`;
    }

    function fmtCompactKES(num) {
        const n = Number(num || 0);
        if (n >= 1_000_000) return `KES ${(n / 1_000_000).toFixed(2)}M`;
        if (n >= 1_000) return `KES ${(n / 1_000).toFixed(1)}k`;
        return `KES ${Math.round(n)}`;
    }

    function fmtDate(iso) {
        if (!iso) return "—";
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return "—";
        return d.toLocaleString("en-KE", {
            month: "short", day: "numeric", hour: "2-digit", minute: "2-digit"
        });
    }

    function fmtDuration(secs) {
        const s = Math.max(0, Number(secs || 0));
        const h = Math.floor(s / 3600);
        const m = Math.floor((s % 3600) / 60);
        return h > 0 ? `${h}h ${m}m` : `${m}m`;
    }

    function toDatetimeLocalVal(iso) {
        if (!iso) return "";
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return "";
        const pad = n => String(n).padStart(2, "0");
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }

    function showToast(msg, type = "success") {
        const container = document.getElementById("toastContainer");
        if (!container) return;
        const el = document.createElement("div");
        el.className = `toast ${type}`;
        const icon = type === "error" ? "alert-circle" : "check-circle-2";
        el.innerHTML = `<i data-lucide="${icon}" width="17"></i><span>${escapeHtml(msg)}</span>`;
        container.appendChild(el);
        lucide.createIcons({ root: el });
        setTimeout(() => el.classList.add("show"), 15);
        setTimeout(() => {
            el.classList.remove("show");
            setTimeout(() => el.remove(), 260);
        }, 3500);
    }

    function applyTheme(theme) {
        document.documentElement.setAttribute("data-theme", theme);
        localStorage.setItem("godmode_theme", theme);
        const icon = document.getElementById("themeIcon");
        if (icon) {
            icon.setAttribute("data-lucide", theme === "dark" ? "sun" : "moon");
            lucide.createIcons({ root: document.getElementById("themeToggleBtn") });
        }
        if (cachedOverview) renderCharts(cachedOverview);
    }

    const savedTheme = localStorage.getItem("godmode_theme") || "dark";
    applyTheme(savedTheme);

    document.getElementById("themeToggleBtn")?.addEventListener("click", () => {
        const curr = document.documentElement.getAttribute("data-theme");
        applyTheme(curr === "dark" ? "light" : "dark");
    });

    // =========================================================
    // 2. AUTH & API WRAPPER
    // =========================================================
    function logoutGodMode(reasonMsg) {
        gmToken = "";
        localStorage.removeItem("godmode_token");
        localStorage.removeItem("godmode_email");
        clearTimeout(idleTimer);
        document.getElementById("appShell")?.classList.add("hidden");
        document.getElementById("authGate")?.classList.remove("hidden");
        if (reasonMsg) showToast(reasonMsg, "error");
    }

    function resetIdle() {
        if (!gmToken) return;
        clearTimeout(idleTimer);
        idleTimer = setTimeout(() => logoutGodMode("God Mode locked due to inactivity."), IDLE_LIMIT_MS);
    }

    ["mousemove", "keydown", "click", "touchstart"].forEach(ev => window.addEventListener(ev, resetIdle, { passive: true }));

    async function apiFetch(path, options = {}) {
        const res = await fetch(`${API_GM}${path}`, {
            ...options,
            headers: {
                "Content-Type": "application/json",
                ...(gmToken ? { Authorization: `Bearer ${gmToken}` } : {}),
                ...(options.headers || {})
            }
        });
        if (res.status === 401 || res.status === 403) {
            logoutGodMode("Super Admin session expired.");
            throw new Error("Unauthorized");
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.detail || "Request failed");
        return data;
    }

    async function supportAdminFetch(path, options = {}) {
        const res = await fetch(`${API_SUPPORT_ADMIN}${path}`, {
            ...options,
            headers: {
                "Content-Type": "application/json",
                ...(gmToken ? { Authorization: `Bearer ${gmToken}` } : {}),
                ...(options.headers || {})
            }
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.detail || "Support admin request failed");
        return data;
    }

    // Login Form
    document.getElementById("loginForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const email = document.getElementById("loginEmail").value.trim();
        const password = document.getElementById("loginPassword").value;
        const errBox = document.getElementById("authError");
        const btn = document.getElementById("loginSubmitBtn");

        errBox.classList.remove("show");
        btn.disabled = true;
        btn.innerHTML = `<i data-lucide="loader-2" width="16"></i> Authenticating...`;
        lucide.createIcons({ root: btn });

        try {
            const res = await fetch(`${API_GM}/login`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email, password })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.detail || "Invalid credentials");

            gmToken = data.token;
            localStorage.setItem("godmode_token", gmToken);
            localStorage.setItem("godmode_email", data.email);
            document.getElementById("loginPassword").value = "";
            enterApp(data.email);
        } catch (err) {
            errBox.textContent = err.message;
            errBox.classList.add("show");
        } finally {
            btn.disabled = false;
            btn.innerHTML = `<i data-lucide="lock" width="16"></i> Unlock God Mode`;
            lucide.createIcons({ root: btn });
        }
    });

    document.getElementById("logoutSuperBtn")?.addEventListener("click", () => logoutGodMode("Signed out of God Mode."));

    async function enterApp(email) {
        document.getElementById("authGate")?.classList.add("hidden");
        document.getElementById("appShell")?.classList.remove("hidden");
        const lbl = document.getElementById("superEmailLabel");
        if (lbl) lbl.textContent = email || "Super Admin";
        const mp = document.getElementById("monthPicker");
        if (mp && !mp.value) mp.value = currentMonth;
        resetIdle();
        lucide.createIcons();
        await refreshEverything();
    }

    // Verify existing token on boot
    (async function boot() {
        lucide.createIcons();
        if (!gmToken) return;
        try {
            const info = await apiFetch("/verify");
            enterApp(info.email || localStorage.getItem("godmode_email"));
        } catch (_) {
            logoutGodMode();
        }
    })();

    // =========================================================
    // 3. NAVIGATION, SIDEBAR & DRAWER
    // =========================================================
    const sidebar = document.getElementById("sidebar");
    const mobileOverlay = document.getElementById("mobileOverlay");

    function closeSidebar() {
        sidebar?.classList.remove("open");
        mobileOverlay?.classList.remove("active");
    }

    document.getElementById("menuToggleBtn")?.addEventListener("click", () => {
        sidebar?.classList.toggle("open");
        mobileOverlay?.classList.toggle("active");
    });
    document.getElementById("mobileMoreBtn")?.addEventListener("click", () => {
        sidebar?.classList.add("open");
        mobileOverlay?.classList.add("active");
    });
    mobileOverlay?.addEventListener("click", closeSidebar);

    function switchView(viewName) {
        currentView = viewName;
        document.querySelectorAll(".view-section").forEach(sec => sec.classList.remove("active"));
        document.getElementById(`view-${viewName}`)?.classList.add("active");

        document.querySelectorAll(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.view === viewName));
        document.querySelectorAll(".mob-nav-btn[data-view]").forEach(b => b.classList.toggle("active", b.dataset.view === viewName));
        closeSidebar();

        if (viewName === "ads") loadAds();
        if (viewName === "ledger" && !cachedLedger.length) loadLedger();
        if (viewName === "routers" && !cachedRouters.length) loadRouters();
        if (viewName === "audit" && !cachedAudit.length) loadAuditLogs();
        if (viewName === "broadcast") updateBroadcastPreview();
        if (viewName === "support") loadSupportTeam();
    }

    document.querySelectorAll(".nav-btn[data-view], .mob-nav-btn[data-view]").forEach(btn => {
        btn.addEventListener("click", () => switchView(btn.dataset.view));
    });
    document.getElementById("viewAllTenantsBtn")?.addEventListener("click", () => switchView("tenants"));

    // Alert Notification Drawer
    const alertDrawer = document.getElementById("alertDrawer");
    const drawerBackdrop = document.getElementById("drawerBackdrop");
    function toggleDrawer(open) {
        alertDrawer?.classList.toggle("open", open);
        drawerBackdrop?.classList.toggle("open", open);
    }
    document.getElementById("alertsToggleBtn")?.addEventListener("click", () => toggleDrawer(true));
    document.getElementById("closeDrawerBtn")?.addEventListener("click", () => toggleDrawer(false));
    drawerBackdrop?.addEventListener("click", () => toggleDrawer(false));

    // Custom Modals Close Handlers
    document.querySelectorAll("[data-close-modal]").forEach(btn => {
        btn.addEventListener("click", () => {
            document.getElementById(btn.dataset.closeModal)?.classList.remove("open");
        });
    });

    // =========================================================
    // 4. DATA LOADERS
    // =========================================================
    async function refreshEverything() {
        try {
            await Promise.all([loadOverview(), loadTenants(), loadAds(), loadLedger(), loadRouters(), loadAuditLogs(), loadSupportTeam()]);
        } catch (err) {
            if (err.message !== "Unauthorized") showToast(err.message, "error");
        }
    }

    async function loadOverview() {
        const data = await apiFetch(`/overview?period=${currentPeriod}&month=${encodeURIComponent(currentMonth)}`);
        cachedOverview = data;
        renderOverview(data);
    }

    async function loadTenants() {
        const data = await apiFetch("/tenants");
        cachedTenants = data.tenants || [];
        document.getElementById("navTenantCount").textContent = String(cachedTenants.length);
        renderTenantsTables();
        updateBroadcastPreview();
    }

    async function loadLedger() {
        const data = await apiFetch(`/ledger?tx_type=${encodeURIComponent(ledgerTypeFilter)}&limit=150`);
        cachedLedger = data.transactions || [];
        renderLedgerTable();
    }

    async function loadRouters() {
        const data = await apiFetch("/routers");
        cachedRouters = data.routers || [];
        document.getElementById("navRouterCount").textContent = String(cachedRouters.length);
        document.getElementById("totalRoutersLabel").textContent = String(cachedRouters.length);
        renderRoutersTable();
    }

    async function loadAuditLogs() {
        const data = await apiFetch("/audit-logs?limit=120");
        cachedAudit = data.logs || [];
        renderAuditTable();
    }

    // Period & Month Controls
    document.getElementById("periodToggle")?.addEventListener("click", (e) => {
        const btn = e.target.closest("button[data-period]");
        if (!btn) return;
        currentPeriod = btn.dataset.period;
        document.querySelectorAll("#periodToggle button").forEach(b => b.classList.toggle("active", b === btn));
        loadOverview().catch(err => showToast(err.message, "error"));
    });

    document.getElementById("monthPicker")?.addEventListener("change", (e) => {
        if (e.target.value) {
            currentMonth = e.target.value;
            currentPeriod = "monthly";
            document.querySelectorAll("#periodToggle button").forEach(b => b.classList.toggle("active", b.dataset.period === "monthly"));
            loadOverview().catch(err => showToast(err.message, "error"));
        }
    });

    document.getElementById("refreshAllBtn")?.addEventListener("click", async () => {
        const btn = document.getElementById("refreshAllBtn");
        btn.disabled = true;
        await refreshEverything();
        btn.disabled = false;
        showToast("Dashboard synced with live data.");
    });

    // Global Search
    document.getElementById("globalSearchInput")?.addEventListener("input", (e) => {
        const q = e.target.value;
        if (currentView === "overview" && q.trim().length >= 2) switchView("tenants");
        if (currentView === "tenants") {
            document.getElementById("tenantSearchInput").value = q;
            renderTenantsTables();
        } else if (currentView === "ads") {
            const adsInp = document.getElementById("adsSearchInput");
            if (adsInp) adsInp.value = q;
            renderAdsTable();
        } else if (currentView === "ledger") {
            document.getElementById("ledgerSearchInput").value = q;
            renderLedgerTable();
        } else if (currentView === "routers") {
            document.getElementById("routerSearchInput").value = q;
            renderRoutersTable();
        }
    });

    // =========================================================
    // 5. OVERVIEW RENDERING & CHART.JS ENGINE
    // =========================================================
    const trackBackgroundPlugin = {
        id: "trackBackground",
        beforeDatasetsDraw(chart, args, pluginOptions) {
            if (!pluginOptions || !pluginOptions.enabled) return;
            const { ctx, chartArea, scales } = chart;
            if (!chartArea || !scales.x) return;
            const meta = chart.getDatasetMeta(0);
            if (!meta || !meta.data) return;

            ctx.save();
            ctx.fillStyle = pluginOptions.color || "rgba(148,163,184,0.12)";
            meta.data.forEach((bar) => {
                const w = bar.width || 10;
                const x = bar.x - w / 2;
                const y = chartArea.top;
                const h = chartArea.bottom - chartArea.top;
                ctx.beginPath();
                if (ctx.roundRect) ctx.roundRect(x, y, w, h, 4);
                else ctx.rect(x, y, w, h);
                ctx.fill();
            });
            ctx.restore();
        }
    };
    Chart.register(trackBackgroundPlugin);

    function renderOverview(data) {
        const k = data.kpis;
        document.getElementById("kpiSaasRev").textContent = fmtKES(k.saas_revenue.value);
        document.getElementById("kpiSaasGrowth").textContent = `${k.saas_revenue.growth_pct >= 0 ? "+" : ""}${k.saas_revenue.growth_pct}%`;

        document.getElementById("kpiActiveIsps").textContent = String(k.active_isps.total);
        document.getElementById("kpiIspSub").textContent = `${k.active_isps.trial} on trial · ${k.active_isps.suspended} suspended · ${k.active_isps.pending} pending`;

        document.getElementById("kpiGmv").textContent = fmtCompactKES(k.ecosystem_gmv.value);
        document.getElementById("kpiGmvGrowth").textContent = `${k.ecosystem_gmv.growth_pct >= 0 ? "+" : ""}${k.ecosystem_gmv.growth_pct}%`;

        document.getElementById("kpiOnlineUsers").textContent = `${k.live_network.online_users.toLocaleString()} Users`;
        document.getElementById("kpiRoutersSub").textContent = `${k.live_network.online_routers} / ${k.live_network.total_routers} MikroTik routers online`;

        // Perf footer
        const pf = data.performance_chart.footer;
        document.getElementById("footSubs").textContent = fmtKES(pf.subscriptions);
        document.getElementById("footWallets").textContent = fmtKES(pf.wallet_topups);
        document.getElementById("footOnbSms").textContent = fmtKES(pf.onboarding_sms);

        // Donut center & legend
        document.getElementById("donutTotalVal").textContent = fmtCompactKES(data.revenue_streams.total);
        const legendEl = document.getElementById("streamLegend");
        legendEl.innerHTML = data.revenue_streams.items.map(it => `
            <div class="stream-item">
                <div class="stream-left"><span class="stream-dot" style="background:${it.color};"></span>${escapeHtml(it.label)}</div>
                <span class="stream-pct">${it.pct}%</span>
            </div>
        `).join("");

        // Daily Inflows summary
        document.getElementById("dailyTxBadge").textContent = `${data.daily_inflows.total_tx} tx`;
        document.getElementById("dailyHighest").textContent = String(data.daily_inflows.highest_day);
        document.getElementById("dailyAvg").textContent = String(data.daily_inflows.avg_per_day);

        // Peak hour pill
        document.getElementById("peakHourBadge").textContent = `Peak: ${data.peak_hours.peak_label}`;

        // Top ISPs Ranked List
        const topEl = document.getElementById("topIspsList");
        topEl.innerHTML = data.top_isps.length ? data.top_isps.map((isp, idx) => `
            <div class="ranked-row">
                <div class="ranked-top">
                    <div class="ranked-name"><span class="rank-num">${idx + 1}</span><span>${escapeHtml(isp.business_name)}</span></div>
                    <strong style="font-size:0.78rem;">${fmtKES(isp.revenue)}</strong>
                </div>
                <div class="rank-track"><div class="rank-fill" style="width:${Math.max(4, isp.percent)}%;"></div></div>
            </div>
        `).join("") : `<div style="font-size:0.82rem;color:var(--text-muted);text-align:center;padding:24px 0;">No ISP sales recorded in this period.</div>`;

        // Alerts Drawer + Badge
        const alerts = data.alerts || [];
        const badge = document.getElementById("alertCountBadge");
        badge.textContent = String(alerts.length);
        badge.classList.toggle("show", alerts.length > 0);
        const drawerBody = document.getElementById("alertDrawerBody");
        drawerBody.innerHTML = alerts.length ? alerts.map(a => {
            const color = a.type === "warning" ? "#F59E0B" : a.type === "pending" ? "#94A3B8" : "#3B82F6";
            const bg = a.type === "warning" ? "rgba(245,158,11,0.16)" : a.type === "pending" ? "rgba(148,163,184,0.16)" : "rgba(37,99,235,0.16)";
            const icon = a.type === "warning" ? "alarm-clock" : a.type === "pending" ? "user-plus" : "wallet";
            return `
                <div class="alert-item" data-jump-tenant="${escapeHtml(a.tenant_id || "")}">
                    <div class="alert-icon" style="background:${bg};color:${color};"><i data-lucide="${icon}" width="16"></i></div>
                    <div>
                        <div style="font-size:0.82rem;font-weight:600;">${escapeHtml(a.title)}</div>
                        <div style="font-size:0.74rem;color:var(--text-muted);margin-top:2px;">${escapeHtml(a.subtitle)}</div>
                    </div>
                </div>
            `;
        }).join("") : `<div style="text-align:center;color:var(--text-muted);font-size:0.82rem;padding:28px 0;">All systems healthy. No active alerts.</div>`;

        drawerBody.querySelectorAll("[data-jump-tenant]").forEach(item => {
            item.addEventListener("click", () => {
                toggleDrawer(false);
                switchView("tenants");
            });
        });

        // Expiring Soon in Watchdog tab
        const expEl = document.getElementById("expiringSoonList");
        const expList = data.expiring_soon || [];
        expEl.innerHTML = expList.length ? expList.map(x => `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;background:var(--surface-2);border:1px solid var(--border);flex-wrap:wrap;">
                <div>
                    <div style="font-weight:600;font-size:0.84rem;">${escapeHtml(x.business_name)}</div>
                    <div style="font-size:0.74rem;color:var(--text-muted);">${escapeHtml(x.status.toUpperCase())} · ${x.days_left} day(s) left</div>
                </div>
                <div style="display:flex;gap:6px;">
                    <button class="btn btn-outline btn-sm" onclick="window.__gmSub('${escapeHtml(x.tenant_id)}')">Extend</button>
                    <button class="btn btn-primary btn-sm" onclick="window.__gmSms('${escapeHtml(x.tenant_id)}')">SMS</button>
                </div>
            </div>
        `).join("") : `<div style="font-size:0.82rem;color:var(--text-muted);padding:12px 0;">No active or trial ISPs expiring in the next 3 days.</div>`;

        renderCharts(data);
        lucide.createIcons();
    }

    function destroyChart(key) {
        if (charts[key]) {
            charts[key].destroy();
            delete charts[key];
        }
    }

    function drawSpark(key, canvasId, arr, color) {
        destroyChart(key);
        const canvas = document.getElementById(canvasId);
        if (!canvas) return;
        const pts = (arr && arr.length) ? arr : [0, 0, 0, 0, 0];
        charts[key] = new Chart(canvas.getContext("2d"), {
            type: "line",
            data: {
                labels: pts.map((_, i) => i),
                datasets: [{ data: pts, borderColor: color, borderWidth: 2, pointRadius: 0, tension: 0.4 }]
            },
            options: {
                responsive: true, maintainAspectRatio: false, animation: false,
                plugins: { legend: { display: false }, tooltip: { enabled: false } },
                scales: { x: { display: false }, y: { display: false } }
            }
        });
    }

    function renderCharts(data) {
        const isDark = document.documentElement.getAttribute("data-theme") === "dark";
        const gridColor = isDark ? "rgba(148,163,184,0.1)" : "#F1F5F9";
        const tickColor = isDark ? "#94A3B8" : "#64748B";
        const surfaceBg = isDark ? "#121826" : "#FFFFFF";
        const trackColor = isDark ? "rgba(148,163,184,0.12)" : "#EEF2F7";
        const tooltipBg = isDark ? "#1E293B" : "#FFFFFF";
        const tooltipText = isDark ? "#F8FAFC" : "#0F172A";

        // 1. KPI Sparklines
        drawSpark("s1", "sparkSaas", data.kpis.saas_revenue.sparkline, "#00B37E");
        drawSpark("s2", "sparkIsps", [1, 2, 2, 3, Math.max(1, data.kpis.active_isps.total)], "#2563EB");
        drawSpark("s3", "sparkGmv", data.kpis.ecosystem_gmv.sparkline, "#8B5CF6");
        drawSpark("s4", "sparkNet", [1, 2, 3, Math.max(1, data.kpis.live_network.total_routers)], "#F59E0B");

        // 2. Platform Revenue Performance Combo Chart (Bars + Hollow-Node Line)
        destroyChart("perf");
        const perfCanvas = document.getElementById("perfChart");
        if (perfCanvas) {
            charts.perf = new Chart(perfCanvas.getContext("2d"), {
                data: {
                    labels: data.performance_chart.labels,
                    datasets: [
                        {
                            type: "bar",
                            label: "SaaS Revenue (KES)",
                            data: data.performance_chart.revenue_bars,
                            backgroundColor: "#2563EB",
                            borderRadius: 5,
                            maxBarThickness: 18,
                            yAxisID: "y"
                        },
                        {
                            type: "line",
                            label: "Transactions",
                            data: data.performance_chart.tx_line,
                            borderColor: "#38BDF8",
                            backgroundColor: surfaceBg,
                            pointBackgroundColor: surfaceBg,
                            pointBorderColor: "#38BDF8",
                            pointBorderWidth: 2,
                            pointRadius: 3.5,
                            tension: 0.35,
                            yAxisID: "y1"
                        }
                    ]
                },
                options: {
                    responsive: true, maintainAspectRatio: false,
                    interaction: { mode: "index", intersect: false },
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            backgroundColor: tooltipBg, titleColor: tickColor, bodyColor: tooltipText,
                            borderColor: gridColor, borderWidth: 1, padding: 10
                        }
                    },
                    scales: {
                        x: { grid: { display: false }, ticks: { color: tickColor, maxTicksLimit: 8 } },
                        y: {
                            position: "left", beginAtZero: true, suggestedMax: 1000,
                            grid: { color: gridColor }, border: { display: false },
                            ticks: {
                                color: tickColor,
                                callback: (v) => v === 0 ? "0" : (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v)
                            }
                        },
                        y1: { position: "right", beginAtZero: true, suggestedMax: 5, grid: { display: false }, ticks: { display: false }, border: { display: false } }
                    }
                }
            });
        }

        // 3. Revenue by Stream Donut
        destroyChart("donut");
        const donutCanvas = document.getElementById("streamDonut");
        if (donutCanvas) {
            const vals = data.revenue_streams.items.map(i => i.amount);
            const hasAny = vals.some(v => v > 0);
            charts.donut = new Chart(donutCanvas.getContext("2d"), {
                type: "doughnut",
                data: {
                    labels: hasAny ? data.revenue_streams.items.map(i => i.label) : ["No Revenue Yet"],
                    datasets: [{
                        data: hasAny ? vals : [1],
                        backgroundColor: hasAny ? data.revenue_streams.items.map(i => i.color) : [trackColor],
                        borderWidth: 0, hoverOffset: 5
                    }]
                },
                options: {
                    responsive: true, maintainAspectRatio: false, cutout: "70%",
                    plugins: { legend: { display: false }, tooltip: { enabled: hasAny } }
                }
            });
        }

        // 4. Daily Platform Inflows (With Background Tracks)
        destroyChart("inflows");
        const infCanvas = document.getElementById("dailyInflowsChart");
        if (infCanvas) {
            charts.inflows = new Chart(infCanvas.getContext("2d"), {
                type: "bar",
                data: {
                    labels: data.daily_inflows.labels,
                    datasets: [{
                        label: "Transactions",
                        data: data.daily_inflows.values,
                        backgroundColor: "#2563EB",
                        borderRadius: 4,
                        maxBarThickness: 12
                    }]
                },
                options: {
                    responsive: true, maintainAspectRatio: false,
                    plugins: {
                        legend: { display: false },
                        trackBackground: { enabled: true, color: trackColor }
                    },
                    scales: {
                        x: { grid: { display: false }, ticks: { color: tickColor, maxTicksLimit: 6 } },
                        y: { beginAtZero: true, suggestedMax: 5, grid: { color: gridColor }, border: { display: false }, ticks: { color: tickColor, precision: 0 } }
                    }
                }
            });
        }

        // 5. Peak Hotspot Activity by Hour (24h With Background Tracks)
        destroyChart("peak");
        const peakCanvas = document.getElementById("peakHourChart");
        if (peakCanvas) {
            charts.peak = new Chart(peakCanvas.getContext("2d"), {
                type: "bar",
                data: {
                    labels: data.peak_hours.labels,
                    datasets: [{
                        label: "Customer Sales",
                        data: data.peak_hours.values,
                        backgroundColor: "#2563EB",
                        borderRadius: 3,
                        maxBarThickness: 9
                    }]
                },
                options: {
                    responsive: true, maintainAspectRatio: false,
                    plugins: {
                        legend: { display: false },
                        trackBackground: { enabled: true, color: trackColor }
                    },
                    scales: {
                        x: { grid: { display: false }, ticks: { color: tickColor, maxTicksLimit: 8 } },
                        y: { beginAtZero: true, suggestedMax: 5, grid: { color: gridColor }, border: { display: false }, ticks: { color: tickColor, precision: 0 } }
                    }
                }
            });
        }
    }

    // =========================================================
    // 6. TENANT COMMAND CENTER & GOD POWERS
    // =========================================================
    function statusBadgeHtml(status, daysLeft) {
        const s = (status || "pending").toLowerCase();
        const cls = s === "active" ? "st-active" : s === "trial" ? "st-trial" : s === "suspended" ? "st-suspended" : "st-pending";
        const lbl = s === "trial" ? `14d Trial${daysLeft !== null ? ` (${daysLeft}d)` : ""}`
                  : s === "active" ? `Active${daysLeft !== null ? ` (${daysLeft}d)` : ""}`
                  : s.charAt(0).toUpperCase() + s.slice(1);
        return `<span class="status-badge ${cls}"><span class="dot"></span>${escapeHtml(lbl)}</span>`;
    }

    function renderTenantsTables() {
        // Overview quick table (top 6)
        const ovBody = document.getElementById("overviewTenantsBody");
        if (ovBody) {
            const slice = cachedTenants.slice(0, 6);
            ovBody.innerHTML = slice.length ? slice.map(t => `
                <tr>
                    <td>
                        <div class="isp-cell">
                            <span class="isp-name">${escapeHtml(t.business_name)}</span>
                            <span class="isp-meta">${escapeHtml(t.support_phone || t.admin_email || "—")}</span>
                        </div>
                    </td>
                    <td>${statusBadgeHtml(t.status, t.days_left)}</td>
                    <td><strong>${fmtKES(t.payment_wallet_balance)}</strong></td>
                    <td>${fmtKES(t.sms_wallet_balance)} <span class="isp-meta">(${t.sms_units} SMS)</span></td>
                    <td>${t.routers_count}</td>
                    <td>
                        <div class="action-row">
                            <button class="btn btn-primary btn-sm" onclick="window.__gmWallet('${escapeHtml(t.id)}')">Credit Wallet</button>
                            <button class="btn btn-outline btn-sm" onclick="window.__gmSub('${escapeHtml(t.id)}')">Extend</button>
                            <button class="btn btn-outline btn-sm" onclick="window.__gmImpersonate('${escapeHtml(t.id)}')">Login As ISP</button>
                            <button class="btn btn-outline btn-sm" onclick="window.__gmSms('${escapeHtml(t.id)}')">SMS</button>
                        </div>
                    </td>
                </tr>
            `).join("") : `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:24px;">No tenants found.</td></tr>`;
        }

        // Full Tenants Fleet Table
        const q = (document.getElementById("tenantSearchInput")?.value || "").trim().toLowerCase();
        const filtered = cachedTenants.filter(t => {
            const matchStatus = tenantStatusFilter === "all" || t.status === tenantStatusFilter;
            const matchQuery = !q ||
                (t.business_name || "").toLowerCase().includes(q) ||
                (t.admin_email || "").toLowerCase().includes(q) ||
                (t.support_phone || "").toLowerCase().includes(q);
            return matchStatus && matchQuery;
        });

        const fullBody = document.getElementById("fullTenantsBody");
        if (fullBody) {
            fullBody.innerHTML = filtered.length ? filtered.map(t => `
                <tr>
                    <td>
                        <div class="isp-cell">
                            <span class="isp-name">${escapeHtml(t.business_name)}</span>
                            <span class="isp-meta">${escapeHtml(t.admin_email || "No admin")} · ${escapeHtml(t.support_phone || "No phone")}</span>
                        </div>
                    </td>
                    <td>
                        ${statusBadgeHtml(t.status, t.days_left)}
                        <div class="isp-meta" style="margin-top:4px;">Exp: ${fmtDate(t.subscription_expires_at)}</div>
                    </td>
                    <td><strong>${fmtKES(t.payment_wallet_balance)}</strong></td>
                    <td><strong>${fmtKES(t.sms_wallet_balance)}</strong><div class="isp-meta">${t.sms_units} SMS left</div></td>
                    <td>
                        <div class="isp-meta">Routers: <strong>${t.routers_count}</strong> · Pkgs: <strong>${t.packages_count}</strong></div>
                        <div class="isp-meta">PayHero: <strong style="color:${t.payhero_configured ? "#10B981" : "#F59E0B"};">${t.payhero_configured ? "Ready" : "Not Set"}</strong></div>
                    </td>
                    <td>
                        <div class="action-row">
                            <button class="btn btn-primary btn-sm" onclick="window.__gmWallet('${escapeHtml(t.id)}')">Wallet</button>
                            <button class="btn btn-outline btn-sm" onclick="window.__gmSub('${escapeHtml(t.id)}')">Plan</button>
                            <button class="btn btn-outline btn-sm" onclick="window.__gmImpersonate('${escapeHtml(t.id)}')">Impersonate</button>
                            <button class="btn btn-outline btn-sm" onclick="window.__gmSms('${escapeHtml(t.id)}')">SMS</button>
                            <button class="btn btn-danger btn-sm" onclick="window.__gmDelete('${escapeHtml(t.id)}')" title="Purge Tenant"><i data-lucide="trash-2" width="13"></i></button>
                        </div>
                    </td>
                </tr>
            `).join("") : `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:28px;">No ISPs match the current filter.</td></tr>`;
        }
        lucide.createIcons();
    }

    document.getElementById("tenantFilterPills")?.addEventListener("click", (e) => {
        const btn = e.target.closest("button[data-status]");
        if (!btn) return;
        tenantStatusFilter = btn.dataset.status;
        document.querySelectorAll("#tenantFilterPills button").forEach(b => b.classList.toggle("active", b === btn));
        renderTenantsTables();
    });
    document.getElementById("tenantSearchInput")?.addEventListener("input", renderTenantsTables);

    function findTenant(id) {
        return cachedTenants.find(t => t.id === id);
    }

    // God Power 1: Wallet Adjust Modal
    window.__gmWallet = (id) => {
        const t = findTenant(id);
        if (!t) return;
        document.getElementById("wmTenantId").value = t.id;
        document.getElementById("wmTenantName").textContent = t.business_name;
        document.getElementById("wmAmount").value = "";
        document.getElementById("wmReason").value = "";
        document.getElementById("walletModal").classList.add("open");
    };

    document.getElementById("walletModalForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const tid = document.getElementById("wmTenantId").value;
        const btn = document.getElementById("wmSubmitBtn");
        btn.disabled = true;
        try {
            const res = await apiFetch(`/tenants/${tid}/wallet`, {
                method: "POST",
                body: JSON.stringify({
                    wallet_type: document.getElementById("wmType").value,
                    operation: document.getElementById("wmOp").value,
                    amount: parseFloat(document.getElementById("wmAmount").value),
                    reason: document.getElementById("wmReason").value.trim(),
                    notify_sms: document.getElementById("wmNotify").checked
                })
            });
            document.getElementById("walletModal").classList.remove("open");
            showToast(`Wallet updated! New balance: ${fmtKES(res.new_balance)}`);
            await refreshEverything();
        } catch (err) {
            showToast(err.message, "error");
        } finally {
            btn.disabled = false;
        }
    });

    // God Power 2: Subscription Override Modal
    const smActionEl = document.getElementById("smAction");
    function syncSubFields() {
        const v = smActionEl.value;
        document.getElementById("smDaysWrap").style.display = v === "extend_days" ? "block" : "none";
        document.getElementById("smDateWrap").style.display = v === "set_expiry" ? "block" : "none";
    }
    smActionEl?.addEventListener("change", syncSubFields);

    window.__gmSub = (id) => {
        const t = findTenant(id);
        if (!t) return;
        document.getElementById("smTenantId").value = t.id;
        document.getElementById("smTenantName").textContent = `${t.business_name} (${t.status.toUpperCase()})`;
        smActionEl.value = t.status === "pending" ? "activate_onboarding" : "activate_30d";
        document.getElementById("smReason").value = "";
        syncSubFields();
        document.getElementById("subModal").classList.add("open");
    };

    document.getElementById("subModalForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const tid = document.getElementById("smTenantId").value;
        const action = smActionEl.value;
        const btn = document.getElementById("smSubmitBtn");
        btn.disabled = true;
        try {
            await apiFetch(`/tenants/${tid}/subscription`, {
                method: "POST",
                body: JSON.stringify({
                    action,
                    days: action === "extend_days" ? parseInt(document.getElementById("smDays").value, 10) : null,
                    custom_expiry: action === "set_expiry" ? document.getElementById("smExpiry").value : null,
                    reason: document.getElementById("smReason").value.trim(),
                    notify_sms: document.getElementById("smNotify").checked
                })
            });
            document.getElementById("subModal").classList.remove("open");
            showToast("Tenant subscription updated successfully.");
            await refreshEverything();
        } catch (err) {
            showToast(err.message, "error");
        } finally {
            btn.disabled = false;
        }
    });

    // God Power 3: Impersonate ("Login As ISP")
    window.__gmImpersonate = async (id) => {
        try {
            const data = await apiFetch(`/tenants/${id}/impersonate`, { method: "POST" });
            localStorage.setItem("isp_token", data.isp_token);
            localStorage.setItem("adminName", data.admin_name);
            localStorage.setItem("companyName", data.company_name);
            localStorage.setItem("isp_last_activity", String(Date.now()));
            showToast(`Opening ${data.company_name} dashboard...`);
            window.open("dashboard.html", "_blank", "noopener");
            loadAuditLogs();
        } catch (err) {
            showToast(err.message, "error");
        }
    };

    // God Power 4: Direct SMS
    window.__gmSms = (id) => {
        const t = findTenant(id);
        if (!t) return;
        document.getElementById("smsTenantId").value = t.id;
        document.getElementById("smsTenantLabel").textContent = `${t.business_name} (${t.support_phone || "No Phone"})`;
        document.getElementById("smsModalMsg").value = "";
        document.getElementById("smsModal").classList.add("open");
    };

    document.getElementById("smsModalForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const tid = document.getElementById("smsTenantId").value;
        const btn = document.getElementById("smsSubmitBtn");
        btn.disabled = true;
        try {
            await apiFetch(`/tenants/${tid}/sms`, {
                method: "POST",
                body: JSON.stringify({ message: document.getElementById("smsModalMsg").value.trim() })
            });
            document.getElementById("smsModal").classList.remove("open");
            showToast("SMS sent successfully via TalkSasa.");
            loadAuditLogs();
        } catch (err) {
            showToast(err.message, "error");
        } finally {
            btn.disabled = false;
        }
    });

    // God Power 5: Delete Tenant
    window.__gmDelete = (id) => {
        const t = findTenant(id);
        if (!t) return;
        document.getElementById("dmTenantId").value = t.id;
        document.getElementById("dmTenantName").textContent = t.business_name;
        document.getElementById("dmConfirmInput").value = "";
        document.getElementById("deleteModal").classList.add("open");
    };

    document.getElementById("deleteModalForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const tid = document.getElementById("dmTenantId").value;
        const btn = document.getElementById("dmSubmitBtn");
        btn.disabled = true;
        try {
            await apiFetch(`/tenants/${tid}`, {
                method: "DELETE",
                body: JSON.stringify({ confirm_name: document.getElementById("dmConfirmInput").value.trim() })
            });
            document.getElementById("deleteModal").classList.remove("open");
            showToast("Tenant permanently deleted.");
            await refreshEverything();
        } catch (err) {
            showToast(err.message, "error");
        } finally {
            btn.disabled = false;
        }
    });

    // =========================================================
    // 6B. PORTAL ADS MANAGER (LOCAL SPONSORS & REWARDED VIDEOS)
    // =========================================================
    async function loadAds() {
        try {
            const data = await apiFetch("/ads");
            cachedAds = data.ads || [];
            const cnt = document.getElementById("navAdsCount");
            if (cnt) cnt.textContent = String(cachedAds.length);
            renderAdsKpis();
            renderAdsTable();
        } catch (_) {
            // Silently ignore on initial load if ads_api is not yet mounted
        }
    }

    function renderAdsKpis() {
        const activeAds = cachedAds.filter(a => a.is_active && !a.is_expired);
        const banners = activeAds.filter(a => a.ad_type === "banner").length;
        const videos = activeAds.filter(a => a.ad_type === "rewarded_video").length;
        const totalImpr = cachedAds.reduce((sum, a) => sum + Number(a.impressions || 0), 0);
        const totalClicks = cachedAds.reduce((sum, a) => sum + Number(a.clicks || 0), 0);
        const totalStarts = cachedAds.reduce((sum, a) => sum + Number(a.starts || 0), 0);
        const totalComps = cachedAds.reduce((sum, a) => sum + Number(a.completions || 0), 0);
        const compRate = totalStarts > 0 ? Math.round((totalComps / totalStarts) * 100) : 0;

        const elActive = document.getElementById("adsKpiActive");
        const elBreak = document.getElementById("adsKpiBreakdown");
        const elImpr = document.getElementById("adsKpiImpressions");
        const elComp = document.getElementById("adsKpiCompletions");
        const elRate = document.getElementById("adsKpiCompRate");
        const elClicks = document.getElementById("adsKpiClicks");

        if (elActive) elActive.textContent = String(activeAds.length);
        if (elBreak) elBreak.textContent = `${banners} banner${banners === 1 ? "" : "s"} · ${videos} rewarded video${videos === 1 ? "" : "s"}`;
        if (elImpr) elImpr.textContent = totalImpr.toLocaleString();
        if (elComp) elComp.textContent = totalComps.toLocaleString();
        if (elRate) elRate.textContent = `${compRate}% full-watch rate (${totalStarts.toLocaleString()} starts)`;
        if (elClicks) elClicks.textContent = totalClicks.toLocaleString();
    }

    function renderAdsTable() {
        const body = document.getElementById("adsTableBody");
        if (!body) return;

        const q = (document.getElementById("adsSearchInput")?.value || "").trim().toLowerCase();
        const filtered = cachedAds.filter(a => {
            const matchFilter =
                adsFilter === "all" ||
                (adsFilter === "active" && a.is_active && !a.is_expired) ||
                (adsFilter === "banner" && a.ad_type === "banner") ||
                (adsFilter === "rewarded_video" && a.ad_type === "rewarded_video");
            const targetsStr = (a.target_tenant_names || []).join(" ").toLowerCase();
            const matchQuery = !q ||
                (a.advertiser_name || "").toLowerCase().includes(q) ||
                (a.title || "").toLowerCase().includes(q) ||
                targetsStr.includes(q);
            return matchFilter && matchQuery;
        });

        body.innerHTML = filtered.length ? filtered.map(a => {
            const isVideo = a.ad_type === "rewarded_video";
            const thumb = isVideo
                ? `<div class="ad-thumb"><i data-lucide="film" width="18"></i></div>`
                : `<div class="ad-thumb"><img src="${escapeHtml(a.media_url)}" alt="" loading="lazy"></div>`;

            const targetNames = a.target_tenant_names || [];
            const targetHtml = a.target_mode === "all"
                ? `<span class="ad-target-chip">All ISPs</span>`
                : targetNames.slice(0, 2).map(n => `<span class="ad-target-chip">${escapeHtml(n)}</span>`).join(" ") +
                  (targetNames.length > 2 ? ` <span class="isp-meta">+${targetNames.length - 2} more</span>` : "");

            const perfHtml = isVideo
                ? `<div><strong>${Number(a.completions || 0).toLocaleString()}</strong> watched · <strong>${Number(a.clicks || 0).toLocaleString()}</strong> clicks</div>
                   <div class="isp-meta">${Number(a.impressions || 0).toLocaleString()} views · ${a.completion_rate_pct || 0}% completion</div>`
                : `<div><strong>${Number(a.impressions || 0).toLocaleString()}</strong> views · <strong>${Number(a.clicks || 0).toLocaleString()}</strong> clicks</div>
                   <div class="isp-meta">${a.ctr_pct || 0}% CTR</div>`;

            const statusCls = a.is_expired ? "st-suspended" : a.is_active ? "st-active" : "st-pending";
            const statusLbl = a.is_expired ? "Expired" : a.is_active ? "Live" : "Paused";

            return `
                <tr>
                    <td>
                        <div class="ad-thumb-row">
                            ${thumb}
                            <div class="isp-cell">
                                <span class="isp-name">${escapeHtml(a.advertiser_name)}</span>
                                <span class="isp-meta" style="max-width:230px;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(a.title)}</span>
                            </div>
                        </div>
                    </td>
                    <td>
                        <span class="mini-pill ${isVideo ? "pill-amber" : "pill-blue"}">${isVideo ? "Rewarded Video" : "Banner"}</span>
                        <div class="isp-meta" style="margin-top:4px;">${isVideo ? `${a.duration_seconds}s ad → ${a.reward_minutes}m Wi-Fi (${a.cooldown_hours}h cd)` : escapeHtml(a.cta_text || "Banner")}</div>
                    </td>
                    <td>${targetHtml}</td>
                    <td>${perfHtml}</td>
                    <td>
                        <span class="status-badge ${statusCls}"><span class="dot"></span>${statusLbl}</span>
                        <div class="isp-meta" style="margin-top:4px;">${a.expires_at ? `Exp: ${fmtDate(a.expires_at)}` : "No expiry"}</div>
                    </td>
                    <td>
                        <div class="action-row">
                            <button class="btn btn-outline btn-sm" onclick="window.__gmEditAd('${escapeHtml(a.id)}')">Edit</button>
                            <button class="btn ${a.is_active ? "btn-outline" : "btn-emerald"} btn-sm" onclick="window.__gmToggleAd('${escapeHtml(a.id)}')">${a.is_active ? "Pause" : "Resume"}</button>
                            <button class="btn btn-danger btn-sm" onclick="window.__gmDeleteAd('${escapeHtml(a.id)}', this)" title="Delete Campaign"><i data-lucide="trash-2" width="13"></i></button>
                        </div>
                    </td>
                </tr>
            `;
        }).join("") : `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:26px;">No portal ad campaigns match the current filter.</td></tr>`;

        lucide.createIcons({ root: body });
    }

    document.getElementById("adsFilterPills")?.addEventListener("click", (e) => {
        const btn = e.target.closest("button[data-filter]");
        if (!btn) return;
        adsFilter = btn.dataset.filter;
        document.querySelectorAll("#adsFilterPills button").forEach(b => b.classList.toggle("active", b === btn));
        renderAdsTable();
    });
    document.getElementById("adsSearchInput")?.addEventListener("input", renderAdsTable);
    document.getElementById("refreshAdsBtn")?.addEventListener("click", async () => {
        await loadAds();
        showToast("Portal ads refreshed.");
    });

    // Ad Modal Controls
    const adTypeEl = document.getElementById("adType");
    const adTargetModeEl = document.getElementById("adTargetMode");
    const adMediaUrlEl = document.getElementById("adMediaUrl");
    const adMediaPreviewEl = document.getElementById("adMediaPreview");
    const adUploadBoxEl = document.getElementById("adUploadBox");
    const adMediaFileEl = document.getElementById("adMediaFile");
    const adUploadLabelEl = document.getElementById("adUploadLabel");

    function setCustomDdValue(targetId, value) {
        const hiddenInput = document.getElementById(targetId);
        if (hiddenInput) hiddenInput.value = value;
        const dd = document.querySelector(`.custom-dd[data-dd-target="${targetId}"]`);
        if (!dd) return;
        const opts = dd.querySelectorAll(".custom-dd-opt");
        let matchedLabel = "";
        opts.forEach(opt => {
            const isMatch = opt.dataset.value === value;
            opt.classList.toggle("selected", isMatch);
            if (isMatch) matchedLabel = opt.textContent.trim();
        });
        const lbl = dd.querySelector(".custom-dd-label");
        if (lbl && matchedLabel) lbl.textContent = matchedLabel;
    }

    document.querySelectorAll(".custom-dd").forEach(dd => {
        const trigger = dd.querySelector(".custom-dd-trigger");
        const targetId = dd.dataset.ddTarget;
        trigger?.addEventListener("click", (e) => {
            e.stopPropagation();
            const wasOpen = dd.classList.contains("open");
            document.querySelectorAll(".custom-dd.open").forEach(o => o.classList.remove("open"));
            if (!wasOpen) dd.classList.add("open");
        });
        dd.querySelectorAll(".custom-dd-opt").forEach(opt => {
            opt.addEventListener("click", () => {
                setCustomDdValue(targetId, opt.dataset.value);
                dd.classList.remove("open");
                syncAdModalFields();
            });
        });
    });

    document.addEventListener("click", (e) => {
        if (!e.target.closest(".custom-dd")) {
            document.querySelectorAll(".custom-dd.open").forEach(o => o.classList.remove("open"));
        }
    });

    function syncAdModalFields() {
        const isVideo = adTypeEl?.value === "rewarded_video";
        const videoWrap = document.getElementById("adVideoSettingsWrap");
        if (videoWrap) videoWrap.style.display = isVideo ? "block" : "none";

        const isSpecific = adTargetModeEl?.value === "specific";
        const tenantsWrap = document.getElementById("adTargetTenantsWrap");
        if (tenantsWrap) tenantsWrap.style.display = isSpecific ? "block" : "none";
    }

    function renderAdMediaPreview(url, forceType) {
        if (!adMediaPreviewEl) return;
        const cleanUrl = (url || "").trim();
        if (!cleanUrl) {
            adMediaPreviewEl.classList.remove("show");
            adMediaPreviewEl.innerHTML = "";
            return;
        }
        const isVid = forceType === "video" || /\.(mp4|webm)(\?.*)?$/i.test(cleanUrl);
        adMediaPreviewEl.innerHTML = isVid
            ? `<video src="${escapeHtml(cleanUrl)}" controls playsinline muted></video>`
            : `<img src="${escapeHtml(cleanUrl)}" alt="Ad preview">`;
        adMediaPreviewEl.classList.add("show");
    }

    function populateAdTenantChecklist(selectedIds = []) {
        const listEl = document.getElementById("adTenantChecklist");
        if (!listEl) return;
        const selSet = new Set((selectedIds || []).map(String));
        if (!cachedTenants.length) {
            listEl.innerHTML = `<div style="font-size:0.78rem;color:var(--text-muted);padding:6px;">No ISPs loaded yet.</div>`;
            return;
        }
        listEl.innerHTML = cachedTenants.map(t => `
            <label class="ad-tenant-opt">
                <input type="checkbox" class="ad-tenant-cb" value="${escapeHtml(t.id)}" ${selSet.has(String(t.id)) ? "checked" : ""}>
                <span><strong>${escapeHtml(t.business_name)}</strong> <span style="color:var(--text-muted);font-size:0.72rem;">(${escapeHtml(t.status)})</span></span>
            </label>
        `).join("");
    }

    adTypeEl?.addEventListener("change", syncAdModalFields);
    adTargetModeEl?.addEventListener("change", syncAdModalFields);
    adMediaUrlEl?.addEventListener("input", () => renderAdMediaPreview(adMediaUrlEl.value));

    adUploadBoxEl?.addEventListener("click", () => adMediaFileEl?.click());
    adMediaFileEl?.addEventListener("change", async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const origLabel = adUploadLabelEl?.textContent || "";
        if (adUploadLabelEl) adUploadLabelEl.textContent = `Uploading ${file.name}...`;

        try {
            const fd = new FormData();
            fd.append("file", file);
            const res = await fetch(`${API_GM}/ads/upload`, {
                method: "POST",
                headers: gmToken ? { Authorization: `Bearer ${gmToken}` } : {},
                body: fd
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.detail || "Upload failed");

            if (adMediaUrlEl) adMediaUrlEl.value = data.media_url;
            if (data.media_type === "video" && adTypeEl) {
                setCustomDdValue("adType", "rewarded_video");
                syncAdModalFields();
            } else if (data.media_type === "image" && adTypeEl && !document.getElementById("adEditId").value) {
                setCustomDdValue("adType", "banner");
                syncAdModalFields();
            }
            renderAdMediaPreview(data.media_url, data.media_type);
            showToast("Creative uploaded & optimized on VPS!");
        } catch (err) {
            showToast(err.message || "Media upload failed.", "error");
        } finally {
            if (adUploadLabelEl) adUploadLabelEl.textContent = origLabel;
            adMediaFileEl.value = "";
        }
    });

    document.getElementById("openCreateAdBtn")?.addEventListener("click", () => {
        document.getElementById("adModalForm")?.reset();
        document.getElementById("adEditId").value = "";
        document.getElementById("adModalTitle").textContent = "Create Portal Ad Campaign";
        document.getElementById("adCtaText").value = "Contact Advertiser";
        document.getElementById("adDuration").value = "15";
        document.getElementById("adRewardMins").value = "15";
        document.getElementById("adRateLimit").value = "2M/2M";
        document.getElementById("adCooldownHours").value = "6";
        document.getElementById("adIsActive").checked = true;
        setCustomDdValue("adType", "banner");
        setCustomDdValue("adTargetMode", "all");
        renderAdMediaPreview("");
        populateAdTenantChecklist([]);
        syncAdModalFields();
        document.getElementById("adModal")?.classList.add("open");
    });

    window.__gmEditAd = (adId) => {
        const ad = cachedAds.find(a => a.id === adId);
        if (!ad) return;
        document.getElementById("adEditId").value = ad.id;
        document.getElementById("adModalTitle").textContent = `Edit Campaign — ${ad.advertiser_name}`;
        document.getElementById("adAdvertiser").value = ad.advertiser_name || "";
        setCustomDdValue("adType", ad.ad_type || "banner");
        document.getElementById("adTitle").value = ad.title || "";
        document.getElementById("adMediaUrl").value = ad.media_url || "";
        document.getElementById("adCtaText").value = ad.cta_text || "Contact Advertiser";
        document.getElementById("adCtaUrl").value = ad.cta_url || "";
        document.getElementById("adDuration").value = String(ad.duration_seconds || 15);
        document.getElementById("adRewardMins").value = String(ad.reward_minutes || 15);
        document.getElementById("adRateLimit").value = ad.reward_rate_limit || "2M/2M";
        document.getElementById("adCooldownHours").value = String(ad.cooldown_hours || 6);
        setCustomDdValue("adTargetMode", ad.target_mode || "all");
        document.getElementById("adExpiresAt").value = toDatetimeLocalVal(ad.expires_at);
        document.getElementById("adIsActive").checked = Boolean(ad.is_active);
        renderAdMediaPreview(ad.media_url);
        populateAdTenantChecklist(ad.target_tenant_ids || []);
        syncAdModalFields();
        document.getElementById("adModal")?.classList.add("open");
    };

    document.getElementById("adModalForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const editId = document.getElementById("adEditId").value.trim();
        const targetMode = document.getElementById("adTargetMode").value;
        const selectedTenants = Array.from(document.querySelectorAll(".ad-tenant-cb:checked")).map(cb => cb.value);

        if (targetMode === "specific" && !selectedTenants.length) {
            showToast("Select at least one ISP for specific targeting.", "error");
            return;
        }

        const rawExp = document.getElementById("adExpiresAt").value.trim();
        const payload = {
            advertiser_name: document.getElementById("adAdvertiser").value.trim(),
            title: document.getElementById("adTitle").value.trim(),
            ad_type: document.getElementById("adType").value,
            media_url: document.getElementById("adMediaUrl").value.trim(),
            cta_text: document.getElementById("adCtaText").value.trim() || "Contact Advertiser",
            cta_url: document.getElementById("adCtaUrl").value.trim(),
            target_mode: targetMode,
            target_tenant_ids: targetMode === "specific" ? selectedTenants : [],
            duration_seconds: parseInt(document.getElementById("adDuration").value, 10) || 15,
            reward_minutes: parseInt(document.getElementById("adRewardMins").value, 10) || 15,
            reward_rate_limit: document.getElementById("adRateLimit").value.trim() || "2M/2M",
            cooldown_hours: parseInt(document.getElementById("adCooldownHours").value, 10) || 6,
            expires_at: rawExp ? new Date(rawExp).toISOString() : "",
            is_active: document.getElementById("adIsActive").checked
        };

        const btn = document.getElementById("adSubmitBtn");
        btn.disabled = true;
        try {
            if (editId) {
                await apiFetch(`/ads/${editId}`, { method: "PATCH", body: JSON.stringify(payload) });
                showToast("Ad campaign updated.");
            } else {
                await apiFetch("/ads", { method: "POST", body: JSON.stringify(payload) });
                showToast("Ad campaign published to targeted portals!");
            }
            document.getElementById("adModal")?.classList.remove("open");
            await loadAds();
            loadAuditLogs();
        } catch (err) {
            showToast(err.message, "error");
        } finally {
            btn.disabled = false;
        }
    });

    window.__gmToggleAd = async (adId) => {
        const ad = cachedAds.find(a => a.id === adId);
        if (!ad) return;
        try {
            await apiFetch(`/ads/${adId}`, {
                method: "PATCH",
                body: JSON.stringify({ is_active: !ad.is_active })
            });
            showToast(ad.is_active ? "Campaign paused." : "Campaign resumed.");
            await loadAds();
        } catch (err) {
            showToast(err.message, "error");
        }
    };

    window.__gmDeleteAd = async (adId, btnEl) => {
        if (btnEl && btnEl.dataset.confirming !== "1") {
            btnEl.dataset.confirming = "1";
            btnEl.textContent = "Confirm?";
            setTimeout(() => {
                if (btnEl && btnEl.dataset.confirming === "1") {
                    btnEl.dataset.confirming = "0";
                    btnEl.innerHTML = `<i data-lucide="trash-2" width="13"></i>`;
                    lucide.createIcons({ root: btnEl });
                }
            }, 4000);
            return;
        }
        try {
            await apiFetch(`/ads/${adId}`, { method: "DELETE" });
            showToast("Ad campaign deleted.");
            await loadAds();
            loadAuditLogs();
        } catch (err) {
            showToast(err.message, "error");
        }
    };

    // =========================================================
    // 7. LEDGER, BROADCAST, ROUTERS, WATCHDOG, AUDIT
    // =========================================================
    function renderLedgerTable() {
        const q = (document.getElementById("ledgerSearchInput")?.value || "").trim().toLowerCase();
        const rows = cachedLedger.filter(r => !q ||
            (r.business_name || "").toLowerCase().includes(q) ||
            (r.mpesa_receipt || "").toLowerCase().includes(q) ||
            (r.reference || "").toLowerCase().includes(q) ||
            (r.note || "").toLowerCase().includes(q)
        );
        const body = document.getElementById("ledgerTableBody");
        body.innerHTML = rows.length ? rows.map(r => {
            const amt = Number(r.amount || 0);
            const amtColor = amt >= 0 ? "#10B981" : "#F87171";
            return `
                <tr>
                    <td>${fmtDate(r.created_at)}</td>
                    <td><strong>${escapeHtml(r.business_name)}</strong></td>
                    <td><span class="mini-pill pill-blue">${escapeHtml(r.tx_type)}</span></td>
                    <td style="color:${amtColor};font-weight:700;">${amt >= 0 ? "+" : ""}${fmtKES(amt)}</td>
                    <td>${escapeHtml(r.source || "payhero")}</td>
                    <td style="font-family:monospace;font-size:0.78rem;">${escapeHtml(r.mpesa_receipt || r.reference || "—")}</td>
                    <td class="isp-meta">${escapeHtml(r.note || "—")}</td>
                </tr>
            `;
        }).join("") : `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:24px;">No platform transactions logged yet.</td></tr>`;
    }

    document.getElementById("ledgerFilterPills")?.addEventListener("click", (e) => {
        const btn = e.target.closest("button[data-type]");
        if (!btn) return;
        ledgerTypeFilter = btn.dataset.type;
        document.querySelectorAll("#ledgerFilterPills button").forEach(b => b.classList.toggle("active", b === btn));
        loadLedger().catch(err => showToast(err.message, "error"));
    });
    document.getElementById("ledgerSearchInput")?.addEventListener("input", renderLedgerTable);

    // Broadcast preview & submit
    function updateBroadcastPreview() {
        const seg = document.getElementById("broadcastSegment")?.value || "all";
        const phones = new Set();
        cachedTenants.forEach(t => {
            if (!t.support_phone) return;
            if (seg !== "all" && t.status !== seg) return;
            phones.add(t.support_phone.trim());
        });
        const el = document.getElementById("broadcastMatchCount");
        if (el) el.textContent = String(phones.size);
    }

    document.getElementById("broadcastSegment")?.addEventListener("change", updateBroadcastPreview);
    document.getElementById("broadcastMessage")?.addEventListener("input", (e) => {
        document.getElementById("broadcastCharCount").textContent = String(e.target.value.length);
    });

    document.getElementById("broadcastForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const btn = document.getElementById("broadcastSendBtn");
        const seg = document.getElementById("broadcastSegment").value;
        const msg = document.getElementById("broadcastMessage").value.trim();
        btn.disabled = true;
        try {
            const res = await apiFetch("/broadcast", {
                method: "POST",
                body: JSON.stringify({ segment: seg, message: msg })
            });
            document.getElementById("broadcastResultBox").innerHTML = `
                <div style="padding:14px;border-radius:12px;background:rgba(0,179,126,0.12);border:1px solid rgba(0,179,126,0.3);color:var(--text);">
                    <div style="font-weight:700;margin-bottom:6px;">Broadcast Completed</div>
                    <div>Segment: <strong>${escapeHtml(seg.toUpperCase())}</strong></div>
                    <div>Targeted: <strong>${res.targeted}</strong> · Delivered: <strong style="color:#10B981;">${res.sent}</strong> · Failed: <strong style="color:#F87171;">${res.failed}</strong></div>
                </div>
            `;
            document.getElementById("broadcastMessage").value = "";
            document.getElementById("broadcastCharCount").textContent = "0";
            showToast(`Broadcast sent to ${res.sent} ISP(s).`);
            loadAuditLogs();
        } catch (err) {
            showToast(err.message, "error");
        } finally {
            btn.disabled = false;
        }
    });

    // Global Routers Table
    function renderRoutersTable() {
        const q = (document.getElementById("routerSearchInput")?.value || "").trim().toLowerCase();
        const rows = cachedRouters.filter(r => !q ||
            (r.name || "").toLowerCase().includes(q) ||
            (r.ip_address || "").toLowerCase().includes(q) ||
            (r.business_name || "").toLowerCase().includes(q)
        );
        const body = document.getElementById("routersTableBody");
        body.innerHTML = rows.length ? rows.map(r => `
            <tr>
                <td><strong>${escapeHtml(r.name)}</strong></td>
                <td style="font-family:monospace;">${escapeHtml(r.ip_address)}</td>
                <td>${escapeHtml(r.business_name)}</td>
                <td>${statusBadgeHtml(r.tenant_status, null)}</td>
                <td><span class="status-badge ${String(r.status).toLowerCase() === "offline" ? "st-suspended" : "st-active"}"><span class="dot"></span>${escapeHtml(r.status)}</span></td>
                <td>${fmtDate(r.created_at)}</td>
            </tr>
        `).join("") : `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:24px;">No routers found.</td></tr>`;
    }
    document.getElementById("routerSearchInput")?.addEventListener("input", renderRoutersTable);

    // Watchdog Triggers
    async function triggerWatchdog(force) {
        const box = document.getElementById("watchdogResultBox");
        try {
            showToast(force ? "Running forced watchdog sweep..." : "Running standard watchdog sweep...");
            const res = await apiFetch(`/watchdog/run?force=${force ? "true" : "false"}`, { method: "POST" });
            const s = res.summary;
            if (box) {
                box.innerHTML = `
                    <div style="color:var(--text);font-weight:600;margin-bottom:4px;">Sweep completed at ${fmtDate(s.ran_at)}</div>
                    <div>Tenants checked: <strong>${s.checked}</strong> · Suspended: <strong style="color:#F87171;">${s.suspended.length}</strong> · Reminded: <strong style="color:#F59E0B;">${s.reminded.length}</strong></div>
                `;
            }
            showToast(`Watchdog finished: ${s.suspended.length} suspended, ${s.reminded.length} reminded.`);
            await refreshEverything();
        } catch (err) {
            showToast(err.message, "error");
        }
    }

    document.getElementById("topWatchdogBtn")?.addEventListener("click", () => triggerWatchdog(false));
    document.getElementById("runWatchdogNormalBtn")?.addEventListener("click", () => triggerWatchdog(false));
    document.getElementById("runWatchdogForceBtn")?.addEventListener("click", () => triggerWatchdog(true));

    // Audit Logs Table
    function renderAuditTable() {
        const body = document.getElementById("auditTableBody");
        body.innerHTML = cachedAudit.length ? cachedAudit.map(l => `
            <tr>
                <td>${fmtDate(l.created_at)}</td>
                <td>${escapeHtml(l.admin_email)}</td>
                <td><span class="mini-pill pill-blue">${escapeHtml(l.action_type)}</span></td>
                <td><strong>${escapeHtml(l.business_name)}</strong></td>
                <td class="isp-meta" style="max-width:340px;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(JSON.stringify(l.details || {}))}</td>
            </tr>
        `).join("") : `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:24px;">No audit logs yet.</td></tr>`;
    }

    // =========================================================
    // 8. SUPPORT TEAM MANAGEMENT (PRESENCE, SESSIONS & COMMISSIONS)
    // =========================================================
    async function loadSupportTeam() {
        try {
            const [agentsRes, logsRes, commsRes, sessRes, incRes] = await Promise.all([
                supportAdminFetch("/agents"),
                supportAdminFetch("/audit-logs?limit=80"),
                supportAdminFetch("/commissions").catch(() => ({ commissions: [] })),
                supportAdminFetch("/sessions?limit=40").catch(() => ({ sessions: [] })),
                supportAdminFetch("/incidents?limit=40").catch(() => ({ incidents: [] }))
            ]);
            cachedSupportAgents = agentsRes.agents || [];
            cachedSupportAudit = logsRes.logs || [];
            cachedSupportComms = commsRes.commissions || [];
            cachedSupportSessions = sessRes.sessions || [];
            cachedSupportIncidents = incRes.incidents || [];
            const cnt = document.getElementById("navSupportCount");
            if (cnt) cnt.textContent = String(cachedSupportAgents.length);
            renderSupportTeam();
        } catch (_) {
            // Silently ignore on overview load if support_api is not yet mounted
        }
    }

    function renderSupportTeam() {
        const agentMap = Object.fromEntries(cachedSupportAgents.map(a => [a.id, a.full_name]));

        const aBody = document.getElementById("supportAgentsBody");
        if (aBody) {
            aBody.innerHTML = cachedSupportAgents.length ? cachedSupportAgents.map(a => `
                <tr>
                    <td>
                        <div class="isp-cell">
                            <span class="isp-name">${escapeHtml(a.full_name)} <span class="mini-pill pill-blue">${escapeHtml(a.referral_code)}</span></span>
                            <span class="isp-meta">${escapeHtml(a.email)}${a.phone ? ` · ${escapeHtml(a.phone)}` : ""}</span>
                        </div>
                    </td>
                    <td>
                        <span class="status-badge ${!a.is_active ? "st-suspended" : a.live_online ? "st-active" : "st-pending"}">
                            <span class="dot"></span>${!a.is_active ? "Suspended" : a.live_online ? "Online Now" : "Offline"}
                        </span>
                    </td>
                    <td><strong>${fmtDuration(a.online_seconds_today)}</strong></td>
                    <td><strong>${a.served_today || 0}</strong></td>
                    <td>
                        <div class="isp-meta">In: ${fmtDate(a.last_login_at)}</div>
                        <div class="isp-meta">Out: ${fmtDate(a.last_logout_at)} ${a.last_logout_reason ? `(${escapeHtml(a.last_logout_reason)})` : ""}</div>
                    </td>
                    <td>
                        <div class="action-row">
                            <button class="btn btn-outline btn-sm" onclick="window.__gmResetAgentPw('${escapeHtml(a.id)}')">Reset PW</button>
                            <button class="btn ${a.is_active ? "btn-danger" : "btn-emerald"} btn-sm" onclick="window.__gmToggleAgent('${escapeHtml(a.id)}')">
                                ${a.is_active ? "Suspend" : "Activate"}
                            </button>
                        </div>
                    </td>
                </tr>
            `).join("") : `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:24px;">No support agents created yet. Click "Add Support Agent" above.</td></tr>`;
        }

        const sBody = document.getElementById("supportSessionsBody");
        if (sBody) {
            sBody.innerHTML = cachedSupportSessions.length ? cachedSupportSessions.map(s => `
                <tr>
                    <td><strong>${escapeHtml(s.agent_name)}</strong></td>
                    <td>${fmtDate(s.login_at)}</td>
                    <td>${fmtDuration(s.duration_seconds)}</td>
                    <td><span class="mini-pill ${s.logout_reason === "active" ? "pill-blue" : "pill-amber"}">${escapeHtml(s.logout_reason || "—")}</span></td>
                </tr>
            `).join("") : `<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:20px;">No shifts logged yet.</td></tr>`;
        }

        const iBody = document.getElementById("supportIncidentsBody");
        if (iBody) {
            iBody.innerHTML = cachedSupportIncidents.length ? cachedSupportIncidents.map(inc => `
                <tr>
                    <td><strong>${escapeHtml(inc.business_name)}</strong><div class="isp-meta">${escapeHtml(inc.message)}</div></td>
                    <td><span class="status-badge ${inc.status === "resolved" ? "st-active" : "st-suspended"}"><span class="dot"></span>${escapeHtml(inc.status)}</span></td>
                    <td>
                        <div class="isp-meta">SMS: ${escapeHtml(inc.sms_sent_to || "—")}</div>
                        ${inc.escalated_to_admin ? `<div style="color:#F87171;font-size:0.75rem;font-weight:600;">${escapeHtml(inc.escalation_note)}</div>` : ""}
                    </td>
                </tr>
            `).join("") : `<tr><td colspan="3" style="text-align:center;color:var(--text-muted);padding:20px;">No failure alerts recorded.</td></tr>`;
        }

        const cBody = document.getElementById("supportCommsBody");
        if (cBody) {
            cBody.innerHTML = cachedSupportComms.length ? cachedSupportComms.map(c => `
                <tr>
                    <td>${fmtDate(c.created_at)}</td>
                    <td><strong>${escapeHtml(agentMap[c.agent_id] || c.agent_id)}</strong></td>
                    <td><span class="mini-pill pill-blue">${escapeHtml(String(c.commission_type || "").replace("_", " "))}</span></td>
                    <td style="font-weight:700;color:#10B981;">${fmtKES(c.amount)}</td>
                    <td><span class="status-badge ${c.status === "paid" ? "st-active" : c.status === "approved" ? "st-trial" : "st-pending"}"><span class="dot"></span>${escapeHtml(c.status)}</span></td>
                    <td class="isp-meta">${escapeHtml(c.notes || "—")}</td>
                    <td>${c.status !== "paid" ? `<button class="btn btn-emerald btn-sm" onclick="window.__gmPayComm('${escapeHtml(c.id)}')">Mark Paid</button>` : `<span class="isp-meta">${fmtDate(c.paid_at)}</span>`}</td>
                </tr>
            `).join("") : `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:24px;">No commission entries recorded yet.</td></tr>`;
        }

        const lBody = document.getElementById("supportAuditBody");
        if (lBody) {
            lBody.innerHTML = cachedSupportAudit.length ? cachedSupportAudit.map(l => `
                <tr>
                    <td>${fmtDate(l.created_at)}</td>
                    <td><strong>${escapeHtml(l.agent_name)}</strong></td>
                    <td><span class="mini-pill pill-blue">${escapeHtml(l.action)}</span></td>
                    <td>${escapeHtml(l.target || "—")}</td>
                    <td class="isp-meta" style="max-width:300px;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(JSON.stringify(l.details || {}))}</td>
                </tr>
            `).join("") : `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:24px;">No support activity logged yet.</td></tr>`;
        }
    }

    document.getElementById("testIncidentBtn")?.addEventListener("click", async () => {
        try {
            const res = await supportAdminFetch("/test-incident", { method: "POST", body: JSON.stringify({}) });
            showToast(`Test alert created! SMS routed to: ${res.incident.sms_sent_to || "logged only"}`);
            loadSupportTeam();
        } catch (err) {
            showToast(err.message, "error");
        }
    });

    function showAgentCreds(titleText, email, tempPw) {
        const box = document.getElementById("agentCredsBox");
        if (box) {
            box.textContent = `${titleText}\nLogin URL: https://ispconnect.co.ke/support.html\nEmail: ${email}\nTemporary Password: ${tempPw}\n\n(You will be asked to set your own password on login.)`;
        }
        document.getElementById("agentCredsModal")?.classList.add("open");
    }

    document.getElementById("copyAgentCredsBtn")?.addEventListener("click", async () => {
        const txt = document.getElementById("agentCredsBox")?.textContent || "";
        await navigator.clipboard.writeText(txt);
        showToast("Credentials copied — ready to paste on WhatsApp!");
    });

    document.getElementById("openCreateAgentBtn")?.addEventListener("click", () => {
        document.getElementById("createAgentForm")?.reset();
        document.getElementById("createAgentModal")?.classList.add("open");
    });

    document.getElementById("createAgentForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const btn = document.getElementById("caSubmitBtn");
        btn.disabled = true;
        try {
            const res = await supportAdminFetch("/agents", {
                method: "POST",
                body: JSON.stringify({
                    full_name: document.getElementById("caName").value.trim(),
                    email: document.getElementById("caEmail").value.trim(),
                    phone: document.getElementById("caPhone").value.trim(),
                    temp_password: document.getElementById("caTempPw").value.trim() || null
                })
            });
            document.getElementById("createAgentModal").classList.remove("open");
            showToast(`Support agent ${res.agent.full_name} created!`);
            showAgentCreds(`Welcome to ISPConnect Support, ${res.agent.full_name}!`, res.agent.email, res.temp_password);
            await loadSupportTeam();
        } catch (err) {
            showToast(err.message, "error");
        } finally {
            btn.disabled = false;
        }
    });

    window.__gmToggleAgent = async (agentId) => {
        try {
            const res = await supportAdminFetch(`/agents/${agentId}/toggle`, { method: "PATCH" });
            showToast(res.is_active ? "Agent account reactivated." : "Agent suspended immediately.");
            await loadSupportTeam();
        } catch (err) {
            showToast(err.message, "error");
        }
    };

    window.__gmResetAgentPw = async (agentId) => {
        const agent = cachedSupportAgents.find(a => a.id === agentId);
        try {
            const res = await supportAdminFetch(`/agents/${agentId}/reset-password`, {
                method: "POST",
                body: JSON.stringify({})
            });
            showToast("Temporary password generated.");
            showAgentCreds(`Password Reset for ${agent ? agent.full_name : "Agent"}`, agent ? agent.email : "", res.temp_password);
        } catch (err) {
            showToast(err.message, "error");
        }
    };

    document.getElementById("openAwardCommBtn")?.addEventListener("click", () => {
        const sel = document.getElementById("acAgentId");
        if (!cachedSupportAgents.length) {
            showToast("Create a support agent first.", "error");
            return;
        }
        sel.innerHTML = cachedSupportAgents.map(a => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.full_name)} (${escapeHtml(a.referral_code)})</option>`).join("");
        document.getElementById("awardCommForm")?.reset();
        document.getElementById("awardCommModal")?.classList.add("open");
    });

    document.getElementById("awardCommForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const btn = document.getElementById("acSubmitBtn");
        btn.disabled = true;
        try {
            await supportAdminFetch("/commissions", {
                method: "POST",
                body: JSON.stringify({
                    agent_id: document.getElementById("acAgentId").value,
                    commission_type: document.getElementById("acType").value,
                    amount: parseFloat(document.getElementById("acAmount").value),
                    status: document.getElementById("acStatus").value,
                    notes: document.getElementById("acNotes").value.trim()
                })
            });
            document.getElementById("awardCommModal").classList.remove("open");
            showToast("Commission recorded for agent.");
            await loadSupportTeam();
        } catch (err) {
            showToast(err.message, "error");
        } finally {
            btn.disabled = false;
        }
    });

    window.__gmPayComm = async (commId) => {
        try {
            await supportAdminFetch(`/commissions/${commId}/pay`, { method: "PATCH" });
            showToast("Commission marked as paid.");
            await loadSupportTeam();
        } catch (err) {
            showToast(err.message, "error");
        }
    };
});
