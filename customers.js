document.addEventListener("DOMContentLoaded", () => {
    lucide.createIcons();
    
    // --- AUTHENTICATION & SHELL LOGIC ---
    const adminName = localStorage.getItem("adminName");
    const ispToken = localStorage.getItem("isp_token");
    const companyName = localStorage.getItem("companyName");

    if (!adminName || !ispToken) {
        window.location.href = '/register.html?view=login';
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

    const profileToggleBtn = document.getElementById("profileToggleBtn");
    const profileDropdown = document.getElementById("profileDropdown");
    profileToggleBtn.addEventListener("click", (e) => {
        e.stopPropagation(); 
        profileDropdown.classList.toggle("active");
    });
    document.addEventListener("click", (e) => {
        if (!profileToggleBtn.contains(e.target) && !profileDropdown.contains(e.target)) {
            profileDropdown.classList.remove("active");
        }
    });

    document.getElementById("logoutBtn").addEventListener("click", () => {
        localStorage.removeItem("adminName");
        localStorage.removeItem("isp_token");
        localStorage.removeItem("companyName");
        window.location.href = '/register.html?view=login';
    });

    const sidebar = document.getElementById("sidebar");
    const mobileOverlay = document.getElementById("mobileOverlay");
    const mobileToggle = document.getElementById("mobileToggle");

    function toggleSidebar() {
        sidebar.classList.toggle("open");
        mobileOverlay.classList.toggle("active");
    }
    mobileToggle.addEventListener("click", toggleSidebar);
    mobileOverlay.addEventListener("click", toggleSidebar);

    window.showToast = function(message, type = "error") {
        const container = document.getElementById("toastContainer");
        const toast = document.createElement("div");
        toast.className = `toast ${type}`;
        const icon = type === "error" ? "alert-circle" : "check-circle";
        toast.innerHTML = `<i data-lucide="${icon}" width="18"></i> <span>${message}</span>`;
        container.appendChild(toast);
        lucide.createIcons({ root: toast });
        setTimeout(() => toast.classList.add("show"), 10);
        setTimeout(() => {
            toast.classList.remove("show");
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }

    // --- CUSTOM CONFIRM MODAL LOGIC ---
    const confirmModal = document.getElementById('confirmModal');
    let pendingConfirmCallback = null;

    function showCustomConfirm(title, message, btnText, btnColor, iconName, iconColor, bgLightColor, callback) {
        document.getElementById('confirmTitle').textContent = title;
        document.getElementById('confirmMessage').textContent = message;
        
        const acceptBtn = document.getElementById('acceptConfirmBtn');
        acceptBtn.textContent = btnText;
        acceptBtn.style.background = btnColor;
        
        const icon = document.getElementById('confirmIcon');
        icon.setAttribute('data-lucide', iconName);
        icon.style.color = iconColor;
        
        document.getElementById('confirmIconBg').style.background = bgLightColor;
        
        lucide.createIcons({ root: confirmModal });
        pendingConfirmCallback = callback;
        confirmModal.classList.add('active');
    }

    document.getElementById('cancelConfirmBtn').addEventListener('click', () => {
        confirmModal.classList.remove('active');
        pendingConfirmCallback = null;
    });

    document.getElementById('acceptConfirmBtn').addEventListener('click', () => {
        confirmModal.classList.remove('active');
        if (pendingConfirmCallback) pendingConfirmCallback();
    });

    // --- SHARED HELPERS ---
    const API_BASE = 'https://api.ispconnect.co.ke/api/admin';
    const BILLING_BASE = 'https://api.ispconnect.co.ke/api/billing';

    function formatDate(dateString) {
        if (!dateString) return "N/A";
        return new Date(dateString).toLocaleDateString('en-KE', { month: 'short', day: 'numeric', year: 'numeric' });
    }

    function checkAuthError(res) {
        if (res.status === 401 || res.status === 403) {
            localStorage.removeItem("adminName");
            localStorage.removeItem("isp_token");
            window.location.href = '/register.html?view=login';
            return true;
        }
        return false;
    }

    // --- MODE SWITCHER (HOTSPOT vs PPPOE) ---
    const hotspotSection = document.getElementById('hotspotSection');
    const pppoeSection = document.getElementById('pppoeSection');
    const pppoeHeaderActions = document.getElementById('pppoeHeaderActions');
    const btnAddPppoe = document.getElementById('btnAddPppoe');
    const modeButtons = document.querySelectorAll('#customerModeSwitcher .mode-btn');
    let pppoeLoaded = false;

    modeButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            modeButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            const mode = btn.dataset.mode;

            if (mode === 'pppoe') {
                hotspotSection.style.display = 'none';
                pppoeSection.style.display = 'block';
                if (pppoeHeaderActions) pppoeHeaderActions.style.display = 'flex';
                if (!pppoeLoaded) {
                    pppoeLoaded = true;
                    loadPppoeWallet();
                    loadPppoePackages();
                    loadPppoeUsers();
                } else {
                    loadPppoeWallet();
                }
            } else {
                pppoeSection.style.display = 'none';
                hotspotSection.style.display = 'block';
                if (pppoeHeaderActions) pppoeHeaderActions.style.display = 'none';
            }
        });
    });

    // ==========================================
    // 1. HOTSPOT CUSTOMERS LOGIC
    // ==========================================
    let allCustomers = [];
    let currentFilter = 'all';

    async function loadCustomers() {
        try {
            const res = await fetch(`${API_BASE}/customers`, {
                headers: { "Authorization": `Bearer ${ispToken}` }
            });
            
            if (checkAuthError(res)) return;
            if (!res.ok) throw new Error("Failed to load customers");
            
            allCustomers = await res.json();
            updateKPIs(allCustomers);
            renderCustomers();
        } catch (err) {
            console.error(err);
            showToast("Failed to fetch customers.", "error");
        }
    }

    function updateKPIs(data) {
        let active = 0, inactive = 0, blocked = 0;
        data.forEach(c => {
            const stat = (c.status || '').toLowerCase();
            if (stat === 'active') active++;
            else if (stat === 'blocked') blocked++;
            else inactive++;
        });

        document.getElementById('kpi-total').textContent = data.length;
        document.getElementById('kpi-active').textContent = active;
        document.getElementById('kpi-inactive').textContent = inactive;
        document.getElementById('kpi-blocked').textContent = blocked;
    }

    function renderCustomers() {
        const tbody = document.getElementById('customers-tbody');
        const searchTerm = document.getElementById('searchCustomers').value.toLowerCase();
        
        const filteredData = allCustomers.filter(c => {
            const stat = (c.status || 'inactive').toLowerCase();
            if (currentFilter === 'active' && stat !== 'active') return false;
            if (currentFilter === 'blocked' && stat !== 'blocked') return false;
            
            const phone = (c.phone || '').toLowerCase();
            const name = (c.name || '').toLowerCase();
            return phone.includes(searchTerm) || name.includes(searchTerm);
        });

        tbody.innerHTML = filteredData.map(c => {
            const stat = (c.status || 'inactive').toLowerCase();
            const statusClass = stat === 'active' ? 'status-active' : stat === 'blocked' ? 'status-blocked' : 'status-inactive';
            const macDisplay = c.mac_address ? `<span class="code-pill">${c.mac_address}</span>` : `<span style="color:var(--text-muted); font-size:0.75rem;">None</span>`;
            const serialized = encodeURIComponent(JSON.stringify(c));

            return `
                <tr>
                    <td><div style="font-weight: 500; color: var(--text-dark);">${formatDate(c.created_at)}</div></td>
                    <td style="font-weight: 600;">${c.phone}</td>
                    <td>${c.name || '<span style="color:var(--text-muted); font-size:0.75rem;">Unknown</span>'}</td>
                    <td>${macDisplay}</td>
                    <td><span class="status-pill ${statusClass}"><div class="dot"></div> ${stat.toUpperCase()}</span></td>
                    <td style="text-align: right;">
                        <button class="action-btn" onclick="openCustomerModal('${serialized}')" title="Edit Profile">
                            <i data-lucide="edit-2" width="16"></i>
                        </button>
                        <button class="action-btn delete" onclick="deleteCustomer('${c.id}')" title="Delete">
                            <i data-lucide="trash-2" width="16"></i>
                        </button>
                    </td>
                </tr>
            `;
        }).join('');

        lucide.createIcons();
    }

    const customerModal = document.getElementById('customerModal');
    const form = document.getElementById('customerForm');
    
    window.openCustomerModal = function(encodedData) {
        const cust = JSON.parse(decodeURIComponent(encodedData));
        document.getElementById('custId').value = cust.id;
        document.getElementById('custPhone').value = cust.phone;
        document.getElementById('custName').value = cust.name || '';
        document.getElementById('custMac').value = cust.mac_address || '';
        document.getElementById('custStatus').value = (cust.status || 'inactive').toLowerCase();
        customerModal.classList.add('active');
    };

    document.getElementById('closeModalBtn').addEventListener('click', () => customerModal.classList.remove('active'));
    document.getElementById('cancelModalBtn').addEventListener('click', () => customerModal.classList.remove('active'));

    document.getElementById('btnClearMac').addEventListener('click', () => {
        document.getElementById('custMac').value = '';
        showToast("MAC cleared locally. Click 'Save Profile' to apply.", "success");
    });

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const saveBtn = document.getElementById('saveCustomerBtn');
        saveBtn.textContent = "Saving...";
        saveBtn.disabled = true;

        const id = document.getElementById('custId').value;
        const payload = {
            name: document.getElementById('custName').value,
            mac_address: document.getElementById('custMac').value || null,
            status: document.getElementById('custStatus').value
        };

        try {
            const res = await fetch(`${API_BASE}/customers/${id}`, {
                method: 'PATCH',
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${ispToken}`
                },
                body: JSON.stringify(payload)
            });

            if (checkAuthError(res)) return;
            if (!res.ok) throw new Error("Failed to save customer");

            customerModal.classList.remove('active');
            showToast("Customer profile updated!", "success");
            loadCustomers();
        } catch (err) {
            console.error(err);
            showToast("Failed to update profile.", "error");
        } finally {
            saveBtn.textContent = "Save Profile";
            saveBtn.disabled = false;
        }
    });

    window.deleteCustomer = function(id) {
        showCustomConfirm(
            "Delete Customer", 
            "Are you sure? This will remove them from the CRM. This action cannot be undone.", 
            "Yes, Delete", 
            "#EF4444", 
            "trash-2", 
            "#EF4444", 
            "#FEF2F2",
            async () => {
                try {
                    const res = await fetch(`${API_BASE}/customers/${id}`, { 
                        method: 'DELETE',
                        headers: { "Authorization": `Bearer ${ispToken}` }
                    });
                    if (checkAuthError(res)) return;
                    if (!res.ok) throw new Error("Failed to delete");
                    showToast("Customer deleted successfully.", "success");
                    loadCustomers(); 
                } catch(err) {
                    showToast("Failed to delete customer.", "error");
                }
            }
        );
    };

    const hotspotFilterBtns = document.querySelectorAll('#hotspotFilterTabs .filter-btn');
    hotspotFilterBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            hotspotFilterBtns.forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            currentFilter = e.target.getAttribute('data-filter');
            renderCustomers();
        });
    });
    document.getElementById('searchCustomers').addEventListener('input', renderCustomers);

    // ==========================================
    // 2. PPPOE WALLET & BILLING HELPERS
    // ==========================================
    let pppoeWalletBalance = 0;
    let ispSupportPhone = '';
    let activePollTimer = null;

    function stopActivePoll() {
        if (activePollTimer) {
            clearInterval(activePollTimer);
            activePollTimer = null;
        }
    }

    function updateWalletDisplays() {
        const formatted = `KES ${Number(pppoeWalletBalance || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        const headerEl = document.getElementById('pppoeWalletBalanceText');
        const createHint = document.getElementById('createWalletBalHint');
        const actionHint = document.getElementById('actionWalletBalHint');
        if (headerEl) headerEl.textContent = formatted;
        if (createHint) createHint.textContent = `Balance: ${formatted}`;
        if (actionHint) actionHint.textContent = `Balance: ${formatted}`;
    }

    async function loadPppoeWallet() {
        try {
            const res = await fetch(`${BILLING_BASE}/wallet-status`, {
                headers: { "Authorization": `Bearer ${ispToken}` }
            });
            if (checkAuthError(res)) return;
            if (!res.ok) return;
            const data = await res.json();
            pppoeWalletBalance = Number(data.pppoe_wallet_balance || 0);
            ispSupportPhone = data.support_phone || '';
            updateWalletDisplays();
        } catch (err) {
            console.error("PPPoE Wallet fetch error:", err);
        }
    }

    function pollPppoeActivation(userId, previousExpiry, onActivated, onTimeout) {
        stopActivePoll();
        let attempts = 0;
        activePollTimer = setInterval(async () => {
            attempts++;
            try {
                const res = await fetch(`${API_BASE}/pppoe/${userId}/status`, {
                    headers: { "Authorization": `Bearer ${ispToken}` }
                });
                if (res.ok) {
                    const data = await res.json();
                    const isActivated = data.status === 'active' && (!previousExpiry || data.expires_at !== previousExpiry);
                    if (isActivated) {
                        stopActivePoll();
                        onActivated(data);
                        return;
                    }
                }
            } catch (err) {
                console.error(err);
            }
            if (attempts >= 20) {
                stopActivePoll();
                onTimeout();
            }
        }, 3000);
    }

    // Top Up PPPoE Wallet Modal
    const pppoeTopupModal = document.getElementById('pppoeTopupModal');
    const pppoeTopupForm = document.getElementById('pppoeTopupForm');

    document.getElementById('btnOpenPppoeTopup')?.addEventListener('click', () => {
        document.getElementById('pppoeTopupPhone').value = ispSupportPhone || '';
        pppoeTopupModal.classList.add('active');
    });
    document.getElementById('closePppoeTopupBtn')?.addEventListener('click', () => pppoeTopupModal.classList.remove('active'));
    document.getElementById('cancelPppoeTopupBtn')?.addEventListener('click', () => pppoeTopupModal.classList.remove('active'));

    pppoeTopupForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('submitPppoeTopupBtn');
        const amount = Number(document.getElementById('pppoeTopupAmount').value || 0);
        const phone = document.getElementById('pppoeTopupPhone').value.trim();

        if (amount < 30) {
            showToast("Minimum PPPoE Wallet deposit is KES 30.", "error");
            return;
        }

        btn.textContent = "Sending Prompt...";
        btn.disabled = true;

        try {
            const res = await fetch(`${BILLING_BASE}/pppoe-wallet/topup`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${ispToken}` },
                body: JSON.stringify({ amount, phone })
            });
            if (checkAuthError(res)) return;
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.detail || "Failed to send M-Pesa prompt");

            pppoeTopupModal.classList.remove('active');
            showToast(data.message || "M-Pesa prompt sent! Balance updates automatically after PIN.", "success");
            setTimeout(loadPppoeWallet, 8000);
            setTimeout(loadPppoeWallet, 18000);
        } catch (err) {
            showToast(err.message, "error");
        } finally {
            btn.textContent = "Send M-Pesa Prompt";
            btn.disabled = false;
        }
    });

    // ==========================================
    // 3. PPPOE SUBSCRIBERS LOGIC
    // ==========================================
    let allPppoeUsers = [];
    let pppoeFilter = 'all';
    let pppoePackagesList = [];

    function setPppoePackageSelection(pkgId) {
        const hiddenInput = document.getElementById('pppoePackage');
        const labelEl = document.getElementById('pppoePackageLabel');
        const menuEl = document.getElementById('pppoePackageMenu');
        const pkg = pppoePackagesList.find(p => String(p.id) === String(pkgId));

        if (pkg) {
            hiddenInput.value = pkg.id;
            labelEl.textContent = `${pkg.name} — KSh ${Number(pkg.price).toLocaleString()} (${pkg.rate_limit || 'Unlimited'})`;
            labelEl.classList.remove('placeholder');
        } else {
            hiddenInput.value = '';
            labelEl.textContent = 'Select PPPoE package...';
            labelEl.classList.add('placeholder');
        }

        if (menuEl) {
            menuEl.querySelectorAll('.custom-select-option').forEach(opt => {
                opt.classList.toggle('selected', opt.dataset.id === String(pkgId));
            });
        }
    }

    const pppoeDropdown = document.getElementById('pppoePackageDropdown');
    const pppoeTrigger = document.getElementById('pppoePackageTrigger');
    if (pppoeTrigger && pppoeDropdown) {
        pppoeTrigger.addEventListener('click', (e) => {
            e.stopPropagation();
            pppoeDropdown.classList.toggle('open');
        });
        document.addEventListener('click', (e) => {
            if (!pppoeDropdown.contains(e.target)) {
                pppoeDropdown.classList.remove('open');
            }
        });
    }

    async function loadPppoePackages() {
        const menuEl = document.getElementById('pppoePackageMenu');
        try {
            const res = await fetch(`${API_BASE}/packages?type=PPPOE`, {
                headers: { "Authorization": `Bearer ${ispToken}` }
            });
            if (checkAuthError(res)) return;
            if (!res.ok) return;
            pppoePackagesList = await res.json();

            if (!pppoePackagesList.length) {
                menuEl.innerHTML = `
                    <div class="custom-select-empty">
                        No PPPoE packages created yet.<br>
                        <a href="packages.html">Create a PPPoE Package &rarr;</a>
                    </div>`;
                return;
            }

            menuEl.innerHTML = pppoePackagesList.map(p => `
                <button type="button" class="custom-select-option" data-id="${p.id}">
                    <div>
                        <div class="custom-select-opt-name">${p.name}</div>
                        <div class="custom-select-opt-meta">Speed: ${p.rate_limit || 'Unlimited'}</div>
                    </div>
                    <div class="custom-select-opt-price">KSh ${Number(p.price).toLocaleString()}</div>
                </button>
            `).join('');

            menuEl.querySelectorAll('.custom-select-option').forEach(opt => {
                opt.addEventListener('click', () => {
                    setPppoePackageSelection(opt.dataset.id);
                    pppoeDropdown.classList.remove('open');
                });
            });
        } catch (err) {
            console.error(err);
        }
    }

    async function loadPppoeUsers() {
        try {
            const res = await fetch(`${API_BASE}/pppoe`, {
                headers: { "Authorization": `Bearer ${ispToken}` }
            });
            if (checkAuthError(res)) return;
            if (!res.ok) throw new Error("Failed to load PPPoE users");
            allPppoeUsers = await res.json();
            updatePppoeKPIs(allPppoeUsers);
            renderPppoeUsers();
        } catch (err) {
            console.error(err);
            showToast("Failed to fetch PPPoE subscribers.", "error");
        }
    }

    function updatePppoeKPIs(data) {
        const now = Date.now();
        const threeDays = 3 * 24 * 60 * 60 * 1000;
        let online = 0, expiring = 0, expired = 0;

        data.forEach(u => {
            if (u.is_online) online++;
            const stat = (u.status || '').toLowerCase();
            if (stat === 'expired' || stat === 'suspended' || stat === 'pending_payment') {
                expired++;
            } else if (u.expires_at) {
                const diff = new Date(u.expires_at).getTime() - now;
                if (diff > 0 && diff <= threeDays) expiring++;
            }
        });

        document.getElementById('pppoe-kpi-total').textContent = data.length;
        document.getElementById('pppoe-kpi-online').textContent = online;
        document.getElementById('pppoe-kpi-expiring').textContent = expiring;
        document.getElementById('pppoe-kpi-expired').textContent = expired;
    }

    function renderPppoeUsers() {
        const tbody = document.getElementById('pppoe-tbody');
        const term = (document.getElementById('searchPppoe')?.value || '').trim().toLowerCase();

        const filtered = allPppoeUsers.filter(u => {
            const stat = (u.status || 'active').toLowerCase();
            if (pppoeFilter === 'online' && !u.is_online) return false;
            if (pppoeFilter === 'active' && stat !== 'active') return false;
            if (pppoeFilter === 'pending_payment' && stat !== 'pending_payment') return false;
            if (pppoeFilter === 'expired' && stat !== 'expired') return false;
            if (pppoeFilter === 'suspended' && stat !== 'suspended') return false;
            if (term) {
                return (
                    (u.username || '').toLowerCase().includes(term) ||
                    (u.full_name || '').toLowerCase().includes(term) ||
                    (u.phone || '').toLowerCase().includes(term) ||
                    (u.location || '').toLowerCase().includes(term)
                );
            }
            return true;
        });

        if (!filtered.length) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding: 36px; color: var(--text-muted);">No PPPoE subscribers found. Click <strong>+ Add PPPoE User</strong> to create one.</td></tr>`;
            return;
        }

        tbody.innerHTML = filtered.map(u => {
            const stat = (u.status || 'active').toLowerCase();
            const serialized = encodeURIComponent(JSON.stringify(u));
            let badgeClass = 'status-active', badgeLabel = 'ACTIVE';
            if (u.is_online) { badgeClass = 'status-active'; badgeLabel = 'ONLINE'; }
            else if (stat === 'pending_payment') { badgeClass = 'status-warning'; badgeLabel = 'UNPAID'; }
            else if (stat === 'suspended') { badgeClass = 'status-blocked'; badgeLabel = 'SUSPENDED'; }
            else if (stat === 'expired') { badgeClass = 'status-warning'; badgeLabel = 'EXPIRED'; }
            else { badgeClass = 'status-inactive'; badgeLabel = 'OFFLINE'; }

            const primaryAction = stat === 'pending_payment'
                ? `<button class="btn-pay-inline" onclick="openPppoePayModal('${u.id}', '${u.username}', 'activate', '')"><i data-lucide="zap" width="13"></i> Pay & Activate</button>`
                : `<button class="action-btn renew" onclick="openPppoePayModal('${u.id}', '${u.username}', 'renew', '${u.expires_at || ''}')" title="Renew Plan (KES 30)"><i data-lucide="refresh-cw" width="16"></i></button>`;

            const reconnectAction = stat === 'active'
                ? `<button class="action-btn" onclick="reconnectPppoeUser('${u.id}', '${u.username}', ${u.is_online ? 'true' : 'false'})" title="${u.is_online ? 'Force Reconnect & Push Speed (Free)' : 'Sync Speed to RADIUS (Free)'}" style="${u.is_online ? 'color: var(--blue);' : ''}"><i data-lucide="power" width="16"></i></button>`
                : '';

            return `
                <tr>
                    <td>
                        <span class="code-pill">${u.username}</span>
                        ${u.active_ip ? `<div style="font-size:0.7rem;color:var(--primary);margin-top:4px;">IP: ${u.active_ip}</div>` : (u.static_ip ? `<div style="font-size:0.7rem;color:var(--text-muted);margin-top:4px;">Static: ${u.static_ip}</div>` : '')}
                    </td>
                    <td>
                        <div style="font-weight: 600;">${u.full_name}</div>
                        <div style="font-size: 0.72rem; color: var(--text-muted);">${u.phone || 'No phone'}${u.location ? ` • ${u.location}` : ''}</div>
                    </td>
                    <td>
                        <div style="font-weight: 600;">${u.package_name}</div>
                        <div style="font-size: 0.72rem; color: var(--text-muted);">${u.rate_limit || '--'}</div>
                    </td>
                    <td>${stat === 'pending_payment' ? '<span style="color:#B45309;font-size:0.75rem;font-weight:600;">Awaiting KES 30</span>' : formatDate(u.expires_at)}</td>
                    <td><span class="status-pill ${badgeClass}"><div class="dot"></div> ${badgeLabel}</span></td>
                    <td style="text-align: right;">
                        ${primaryAction}
                        ${reconnectAction}
                        <button class="action-btn" onclick="openPppoeModal('${serialized}')" title="Edit Subscriber">
                            <i data-lucide="edit-2" width="16"></i>
                        </button>
                        <button class="action-btn delete" onclick="deletePppoeUser('${u.id}', '${u.username}')" title="Delete Subscriber">
                            <i data-lucide="trash-2" width="16"></i>
                        </button>
                    </td>
                </tr>
            `;
        }).join('');

        lucide.createIcons();
    }

    // Create / Edit PPPoE Modal
    const pppoeModal = document.getElementById('pppoeModal');
    const pppoeForm = document.getElementById('pppoeForm');
    const createPayChoices = document.querySelectorAll('#createPayChoices .pay-choice-card');
    const createMpesaPhoneWrap = document.getElementById('createMpesaPhoneWrap');
    const createStkWaitBox = document.getElementById('createStkWaitBox');

    function setCreatePayMethod(method) {
        document.getElementById('pppoePayMethod').value = method;
        createPayChoices.forEach(c => c.classList.toggle('active', c.dataset.method === method));
        if (createMpesaPhoneWrap) createMpesaPhoneWrap.style.display = method === 'mpesa' ? 'flex' : 'none';
        const saveBtn = document.getElementById('savePppoeBtn');
        if (!document.getElementById('pppoeId').value && saveBtn) {
            saveBtn.textContent = method === 'mpesa' ? 'Pay KES 30 via M-Pesa' : 'Pay & Activate (KES 30)';
        }
    }

    createPayChoices.forEach(card => {
        card.addEventListener('click', () => setCreatePayMethod(card.dataset.method));
    });

    window.openPppoeModal = function(encodedData = null) {
        stopActivePoll();
        pppoeForm.reset();
        if (pppoeDropdown) pppoeDropdown.classList.remove('open');
        if (createStkWaitBox) createStkWaitBox.classList.remove('active');
        const usernameInput = document.getElementById('pppoeUsername');
        const statusWrap = document.getElementById('pppoeStatusWrap');
        const paySection = document.getElementById('pppoeActivationPaySection');
        const saveBtn = document.getElementById('savePppoeBtn');
        saveBtn.disabled = false;

        if (encodedData) {
            const u = JSON.parse(decodeURIComponent(encodedData));
            document.getElementById('pppoeModalTitle').textContent = `Edit PPPoE: ${u.username}`;
            document.getElementById('pppoeId').value = u.id;
            document.getElementById('pppoeName').value = u.full_name || '';
            document.getElementById('pppoePhone').value = u.phone || '';
            document.getElementById('pppoeLocation').value = u.location || '';
            usernameInput.value = u.username || '';
            usernameInput.readOnly = true;
            document.getElementById('pppoePassword').value = u.password || '';
            setPppoePackageSelection(u.package_id || '');
            document.getElementById('pppoeStaticIp').value = u.static_ip || '';
            document.getElementById('pppoeStatus').value = u.status === 'suspended' ? 'suspended' : 'active';
            statusWrap.style.display = u.status === 'pending_payment' ? 'none' : 'flex';
            if (paySection) paySection.style.display = 'none';
            saveBtn.textContent = 'Save Changes';
        } else {
            document.getElementById('pppoeModalTitle').textContent = 'Add PPPoE Subscriber';
            document.getElementById('pppoeId').value = '';
            usernameInput.readOnly = false;
            setPppoePackageSelection('');
            statusWrap.style.display = 'none';
            if (paySection) paySection.style.display = 'block';
            document.getElementById('createMpesaPhone').value = ispSupportPhone || '';
            setCreatePayMethod(pppoeWalletBalance >= 30 ? 'wallet' : 'mpesa');
        }
        pppoeModal.classList.add('active');
    };

    btnAddPppoe.addEventListener('click', () => openPppoeModal());
    document.getElementById('closePppoeModalBtn').addEventListener('click', () => { stopActivePoll(); pppoeModal.classList.remove('active'); });
    document.getElementById('cancelPppoeModalBtn').addEventListener('click', () => { stopActivePoll(); pppoeModal.classList.remove('active'); });

    pppoeForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!document.getElementById('pppoePackage').value) {
            showToast("Please select a PPPoE package.", "error");
            return;
        }

        const id = document.getElementById('pppoeId').value;
        const payMethod = document.getElementById('pppoePayMethod').value || 'wallet';
        const mpesaPhone = (document.getElementById('createMpesaPhone')?.value || '').trim();

        if (!id && payMethod === 'mpesa' && !mpesaPhone) {
            showToast("Enter your M-Pesa phone number for the KES 30 prompt.", "error");
            return;
        }

        const saveBtn = document.getElementById('savePppoeBtn');
        saveBtn.textContent = id ? "Saving..." : (payMethod === 'mpesa' ? "Sending M-Pesa Prompt..." : "Activating...");
        saveBtn.disabled = true;

        const payload = {
            full_name: document.getElementById('pppoeName').value.trim(),
            phone: document.getElementById('pppoePhone').value.trim(),
            location: document.getElementById('pppoeLocation').value.trim(),
            username: document.getElementById('pppoeUsername').value.trim(),
            password: document.getElementById('pppoePassword').value.trim(),
            package_id: document.getElementById('pppoePackage').value,
            static_ip: document.getElementById('pppoeStaticIp').value.trim() || null,
            status: id ? document.getElementById('pppoeStatus').value : 'active',
            payment_method: payMethod
        };

        try {
            const url = id ? `${API_BASE}/pppoe/${id}` : `${API_BASE}/pppoe`;
            const method = id ? 'PATCH' : 'POST';
            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${ispToken}` },
                body: JSON.stringify(payload)
            });
            if (checkAuthError(res)) return;
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.detail || "Failed to save PPPoE subscriber");

            if (!id && payMethod === 'mpesa') {
                const stkRes = await fetch(`${BILLING_BASE}/pppoe-activate/pay`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${ispToken}` },
                    body: JSON.stringify({ pppoe_user_id: data.id, phone: mpesaPhone })
                });
                const stkData = await stkRes.json().catch(() => ({}));
                if (!stkRes.ok) {
                    loadPppoeUsers();
                    throw new Error(stkData.detail || "Saved as Unpaid, but M-Pesa prompt failed. Click Pay & Activate in the table to retry.");
                }

                if (createStkWaitBox) {
                    createStkWaitBox.classList.add('active');
                    document.getElementById('createStkWaitText').textContent = `STK Push sent to ${mpesaPhone}. Enter your M-Pesa PIN...`;
                }
                showToast("M-Pesa prompt sent! Enter your PIN to activate.", "success");

                pollPppoeActivation(
                    data.id,
                    null,
                    () => {
                        if (createStkWaitBox) createStkWaitBox.classList.remove('active');
                        pppoeModal.classList.remove('active');
                        saveBtn.disabled = false;
                        showToast(`${data.username} paid & activated on MikroTik!`, "success");
                        loadPppoeUsers();
                        loadPppoeWallet();
                    },
                    () => {
                        if (createStkWaitBox) createStkWaitBox.classList.remove('active');
                        pppoeModal.classList.remove('active');
                        saveBtn.disabled = false;
                        showToast("Still waiting for M-Pesa. Once paid, refresh or click Pay & Activate.", "error");
                        loadPppoeUsers();
                    }
                );
                return;
            }

            pppoeModal.classList.remove('active');
            showToast(id ? "PPPoE subscriber updated & synced to RADIUS!" : "KES 30 deducted — PPPoE subscriber is now live!", "success");
            loadPppoeUsers();
            loadPppoeWallet();
        } catch (err) {
            showToast(err.message, "error");
            saveBtn.disabled = false;
            saveBtn.textContent = id ? "Save Changes" : (payMethod === 'mpesa' ? 'Pay KES 30 via M-Pesa' : 'Pay & Activate (KES 30)');
        }
    });

    // Activate / Renew Payment Modal (Wallet OR M-Pesa)
    const actionPayModal = document.getElementById('pppoeActionPayModal');
    const actionPayChoices = document.querySelectorAll('#actionPayChoices .pay-choice-card');
    const actionMpesaPhoneWrap = document.getElementById('actionMpesaPhoneWrap');
    const actionStkWaitBox = document.getElementById('actionStkWaitBox');
    let actionPayPrevExpiry = '';

    function setActionPayMethod(method) {
        document.getElementById('actionPayMethod').value = method;
        actionPayChoices.forEach(c => c.classList.toggle('active', c.dataset.method === method));
        if (actionMpesaPhoneWrap) actionMpesaPhoneWrap.style.display = method === 'mpesa' ? 'flex' : 'none';
        const btn = document.getElementById('confirmActionPayBtn');
        if (btn) btn.textContent = method === 'mpesa' ? 'Send KES 30 M-Pesa Prompt' : 'Deduct KES 30 & Activate';
    }

    actionPayChoices.forEach(card => {
        card.addEventListener('click', () => setActionPayMethod(card.dataset.method));
    });

    window.openPppoePayModal = function(userId, username, mode = 'renew', prevExpiry = '') {
        stopActivePoll();
        actionPayPrevExpiry = mode === 'renew' ? prevExpiry : '';
        document.getElementById('actionPayUserId').value = userId;
        document.getElementById('actionPayUsername').value = username;
        document.getElementById('actionPayTitle').textContent = mode === 'activate' ? `Activate ${username}` : `Renew ${username}`;
        document.getElementById('actionPayDesc').textContent = mode === 'activate'
            ? `Pay the KES 30 activation fee to sync ${username} to FreeRADIUS and enable internet access.`
            : `Pay KES 30 to extend ${username}'s subscription by one billing cycle and keep them online.`;
        document.getElementById('actionMpesaPhone').value = ispSupportPhone || '';
        if (actionStkWaitBox) actionStkWaitBox.classList.remove('active');
        const btn = document.getElementById('confirmActionPayBtn');
        btn.disabled = false;
        setActionPayMethod(pppoeWalletBalance >= 30 ? 'wallet' : 'mpesa');
        actionPayModal.classList.add('active');
    };

    document.getElementById('closeActionPayBtn')?.addEventListener('click', () => { stopActivePoll(); actionPayModal.classList.remove('active'); });
    document.getElementById('cancelActionPayBtn')?.addEventListener('click', () => { stopActivePoll(); actionPayModal.classList.remove('active'); });

    document.getElementById('confirmActionPayBtn')?.addEventListener('click', async () => {
        const userId = document.getElementById('actionPayUserId').value;
        const username = document.getElementById('actionPayUsername').value;
        const method = document.getElementById('actionPayMethod').value;
        const phone = (document.getElementById('actionMpesaPhone').value || '').trim();
        const btn = document.getElementById('confirmActionPayBtn');

        if (method === 'mpesa' && !phone) {
            showToast("Enter your M-Pesa phone number.", "error");
            return;
        }

        btn.disabled = true;
        btn.textContent = method === 'mpesa' ? 'Sending M-Pesa Prompt...' : 'Processing...';

        try {
            if (method === 'wallet') {
                const res = await fetch(`${API_BASE}/pppoe/${userId}/renew`, {
                    method: 'POST',
                    headers: { "Authorization": `Bearer ${ispToken}` }
                });
                if (checkAuthError(res)) return;
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.detail || "Failed to process wallet payment");

                actionPayModal.classList.remove('active');
                showToast(`${username} active until ${formatDate(data.expires_at)}!`, "success");
                loadPppoeUsers();
                loadPppoeWallet();
                return;
            }

            const stkRes = await fetch(`${BILLING_BASE}/pppoe-activate/pay`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${ispToken}` },
                body: JSON.stringify({ pppoe_user_id: userId, phone })
            });
            if (checkAuthError(stkRes)) return;
            const stkData = await stkRes.json().catch(() => ({}));
            if (!stkRes.ok) throw new Error(stkData.detail || "Failed to send M-Pesa prompt");

            if (actionStkWaitBox) {
                actionStkWaitBox.classList.add('active');
                document.getElementById('actionStkWaitText').textContent = `STK Push sent to ${phone}. Enter your M-Pesa PIN...`;
            }
            showToast("M-Pesa prompt sent! Enter your PIN.", "success");

            pollPppoeActivation(
                userId,
                actionPayPrevExpiry,
                (updated) => {
                    if (actionStkWaitBox) actionStkWaitBox.classList.remove('active');
                    actionPayModal.classList.remove('active');
                    btn.disabled = false;
                    showToast(`${username} activated until ${formatDate(updated.expires_at)}!`, "success");
                    loadPppoeUsers();
                    loadPppoeWallet();
                },
                () => {
                    if (actionStkWaitBox) actionStkWaitBox.classList.remove('active');
                    actionPayModal.classList.remove('active');
                    btn.disabled = false;
                    showToast("Payment confirmation timed out. Refresh once M-Pesa completes.", "error");
                    loadPppoeUsers();
                }
            );
        } catch (err) {
            showToast(err.message, "error");
            btn.disabled = false;
            setActionPayMethod(method);
        }
    });

    window.reconnectPppoeUser = function(id, username, isOnline) {
        showCustomConfirm(
            "Reconnect PPPoE Tunnel",
            isOnline
                ? `Sync ${username}'s latest package speed to FreeRADIUS and drop their current tunnel? Their router will redial automatically in ~3 seconds (Free).`
                : `Re-sync ${username}'s credentials and package speed to FreeRADIUS now? (Free)`,
            isOnline ? "Yes, Reconnect" : "Yes, Sync Now",
            "#007BFF",
            "power",
            "#007BFF",
            "#E6F2FF",
            async () => {
                try {
                    const res = await fetch(`${API_BASE}/pppoe/${id}/reconnect`, {
                        method: 'POST',
                        headers: { "Authorization": `Bearer ${ispToken}` }
                    });
                    if (checkAuthError(res)) return;
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok) throw new Error(data.detail || "Failed to reconnect PPPoE user");

                    if (data.kicked) {
                        showToast(`${username} bounced — router will redial with ${data.rate_limit || 'updated speed'} in ~3s.`, "success");
                    } else {
                        showToast(`${username} synced to RADIUS (${data.rate_limit || 'current speed'}).`, "success");
                    }
                    loadPppoeUsers();
                    setTimeout(loadPppoeUsers, 5000);
                } catch (err) {
                    showToast(err.message, "error");
                }
            }
        );
    };

    window.deletePppoeUser = function(id, username) {
        showCustomConfirm(
            "Delete PPPoE Subscriber",
            `Remove ${username} from FreeRADIUS and disconnect their home router immediately?`,
            "Yes, Delete",
            "#EF4444",
            "trash-2",
            "#EF4444",
            "#FEF2F2",
            async () => {
                try {
                    const res = await fetch(`${API_BASE}/pppoe/${id}`, {
                        method: 'DELETE',
                        headers: { "Authorization": `Bearer ${ispToken}` }
                    });
                    if (checkAuthError(res)) return;
                    if (!res.ok) throw new Error("Failed to delete PPPoE user");
                    showToast(`${username} removed and disconnected.`, "success");
                    loadPppoeUsers();
                } catch (err) {
                    showToast(err.message, "error");
                }
            }
        );
    };

    const pppoeFilterBtns = document.querySelectorAll('#pppoeFilterTabs .filter-btn');
    pppoeFilterBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            pppoeFilterBtns.forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            pppoeFilter = e.target.getAttribute('data-filter');
            renderPppoeUsers();
        });
    });
    document.getElementById('searchPppoe')?.addEventListener('input', renderPppoeUsers);

    // Init
    loadCustomers();
});
