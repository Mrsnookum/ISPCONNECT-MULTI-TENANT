document.addEventListener("DOMContentLoaded", () => {
    if (typeof lucide !== 'undefined') lucide.createIcons();

    const API_ADMIN = 'https://api.ispconnect.co.ke/api/admin';
    const API_BILLING = 'https://api.ispconnect.co.ke/api/billing';

    // --- AUTHENTICATION & BRANDING ---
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

    // --- SIDEBAR & PROFILE ---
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
    document.getElementById("mobileToggle").addEventListener("click", () => {
        sidebar.classList.toggle("open");
        mobileOverlay.classList.toggle("active");
    });
    mobileOverlay.addEventListener("click", () => {
        sidebar.classList.remove("open");
        mobileOverlay.classList.remove("active");
    });

    function checkAuthError(res) {
        if (res.status === 401 || res.status === 403) {
            localStorage.removeItem("adminName");
            localStorage.removeItem("isp_token");
            window.location.href = '/register.html?view=login';
            return true;
        }
        return false;
    }

    function escapeHtml(str) {
        return String(str ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    window.showToast = function (message, type = "success") {
        const container = document.getElementById("toastContainer");
        const toast = document.createElement("div");
        toast.className = `toast ${type}`;
        const icon = type === "error" ? "alert-circle" : "check-circle";
        toast.innerHTML = `<i data-lucide="${icon}" width="18"></i> <span>${message}</span>`;
        container.appendChild(toast);
        if (typeof lucide !== 'undefined') lucide.createIcons({ root: toast });
        setTimeout(() => toast.classList.add("show"), 10);
        setTimeout(() => { toast.classList.remove("show"); setTimeout(() => toast.remove(), 300); }, 3500);
    };

    // --- MODE SWITCHER (M-PESA LEDGER vs MANUAL PAYMENTS) ---
    const ledgerSection = document.getElementById("ledgerSection");
    const manualPaymentsSection = document.getElementById("manualPaymentsSection");
    const modeButtons = document.querySelectorAll("#paymentsModeSwitcher .mode-btn");

    modeButtons.forEach(btn => {
        btn.addEventListener("click", () => {
            modeButtons.forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            const mode = btn.dataset.mode;
            if (mode === "manual") {
                if (ledgerSection) ledgerSection.style.display = "none";
                if (manualPaymentsSection) manualPaymentsSection.style.display = "flex";
                loadManualPayments();
            } else {
                if (manualPaymentsSection) manualPaymentsSection.style.display = "none";
                if (ledgerSection) ledgerSection.style.display = "flex";
            }
        });
    });

    // --- PRESET CHIPS ---
    const topUpInput = document.getElementById("walletTopUpAmount");
    const presetChips = document.querySelectorAll(".preset-chip");
    presetChips.forEach(chip => {
        chip.addEventListener("click", () => {
            presetChips.forEach(c => c.classList.remove("active"));
            chip.classList.add("active");
            topUpInput.value = chip.dataset.amount;
        });
    });
    topUpInput.addEventListener("input", () => {
        presetChips.forEach(c => c.classList.toggle("active", c.dataset.amount === topUpInput.value));
    });

    // --- WALLET & SUBSCRIPTION STATUS ---
    let isHardLocked = false;
    let currentMonthlyFee = 1300;

    function renderSubscriptionBreakdown(data) {
        const form = document.getElementById("formPaySub");
        if (!form) return;

        const baseFee = Number(data.base_monthly_fee ?? 1300);
        const included = Number(data.included_routers ?? 5);
        const routerCount = Number(data.router_count ?? 0);
        const extraRouters = Number(data.extra_routers ?? 0);
        const unitFee = Number(data.extra_router_unit_fee ?? 250);
        const extraFee = Number(data.extra_router_fee ?? 0);
        const totalFee = Number(data.monthly_fee ?? baseFee);

        let box = document.getElementById("subBillingBreakdown");
        if (!box) {
            box = document.createElement("div");
            box.id = "subBillingBreakdown";
            box.style.cssText = "background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;padding:12px 14px;margin-bottom:14px;font-size:0.85rem;color:#334155;";
            form.parentNode.insertBefore(box, form);
        }

        const extraRow = extraRouters > 0
            ? `<div style="display:flex;justify-content:space-between;margin-bottom:6px;color:#B45309;">
                   <span>Extra Routers (${extraRouters} &times; KES ${unitFee.toLocaleString()})</span>
                   <strong>+KES ${extraFee.toLocaleString()}</strong>
               </div>`
            : `<div style="display:flex;justify-content:space-between;margin-bottom:6px;color:#64748B;">
                   <span>Routers Connected (${routerCount} / ${included} included)</span>
                   <span>KES 0</span>
               </div>`;

        box.innerHTML = `
            <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
                <span>Base Monthly License (up to ${included} routers)</span>
                <strong>KES ${baseFee.toLocaleString()}</strong>
            </div>
            ${extraRow}
            <div style="display:flex;justify-content:space-between;padding-top:8px;border-top:1px dashed #CBD5E1;font-size:0.95rem;color:#0F172A;">
                <strong>Total Monthly Renewal</strong>
                <strong style="color:#00B37E;">KES ${totalFee.toLocaleString()}</strong>
            </div>
        `;

        const payBtn = document.getElementById("btnPaySub");
        if (payBtn && !payBtn.disabled) {
            payBtn.innerHTML = `<i data-lucide="smartphone" width="16"></i> Pay KES ${totalFee.toLocaleString()} via M-Pesa`;
            if (typeof lucide !== 'undefined') lucide.createIcons({ root: payBtn });
        }
    }

    async function loadBillingStatus() {
        try {
            const res = await fetch(`${API_BILLING}/wallet-status`, {
                headers: { "Authorization": `Bearer ${ispToken}` }
            });
            if (checkAuthError(res)) return;
            if (!res.ok) return;

            const data = await res.json();
            currentMonthlyFee = Number(data.monthly_fee || 1300);
            const extraRouters = Number(data.extra_routers || 0);

            const bal = Number(data.payment_wallet_balance || 0);
            document.getElementById("kpi-wallet").textContent =
                `KES ${bal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
            document.getElementById("kpi-wallet-sub").textContent =
                bal < 50 ? "Low balance! Top up soon" : "Active for tx fees";

            const subStatusEl = document.getElementById("kpi-sub-status");
            const subExpiryEl = document.getElementById("kpi-sub-expiry");
            if (data.is_suspended) {
                subStatusEl.textContent = "Suspended";
                subStatusEl.style.color = "#EF4444";
                subExpiryEl.textContent = `Pay KES ${currentMonthlyFee.toLocaleString()} to restore`;
            } else {
                subStatusEl.textContent = "Active";
                subStatusEl.style.color = "#00B37E";
                const feeNote = extraRouters > 0 ? ` · KES ${currentMonthlyFee.toLocaleString()}/mo` : "";
                subExpiryEl.textContent = data.days_left !== null
                    ? `${data.days_left} day(s) remaining${feeNote}`
                    : `KES ${currentMonthlyFee.toLocaleString()} / month`;
            }

            renderSubscriptionBreakdown(data);

            if (data.support_phone && !document.getElementById("subPayPhone").value) {
                document.getElementById("subPayPhone").value = data.support_phone;
            }

            isHardLocked = Boolean(data.is_suspended);
            if (isHardLocked) {
                openPaywallModal(true);
            } else {
                document.getElementById("paywallModal").classList.remove("active");
            }
        } catch (err) {
            console.error("Failed to load billing status", err);
        }
    }

    function openPaywallModal(locked) {
        const modal = document.getElementById("paywallModal");
        const closeBtn = document.getElementById("btnClosePaywall");
        closeBtn.style.display = locked ? "none" : "inline-block";
        modal.classList.add("active");
    }

    document.getElementById("btnOpenRenew").addEventListener("click", () => openPaywallModal(false));
    document.getElementById("sidebarRenewBtn").addEventListener("click", () => openPaywallModal(false));
    document.getElementById("btnClosePaywall").addEventListener("click", () => {
        if (!isHardLocked) document.getElementById("paywallModal").classList.remove("active");
    });

    // --- PAYMENT WALLET TOP-UP ---
    document.getElementById("formWalletTopUp").addEventListener("submit", async (e) => {
        e.preventDefault();
        const amount = Number(topUpInput.value);
        const phone = document.getElementById("walletTopUpPhone").value.trim();
        const btn = document.getElementById("btnWalletTopUp");
        const orig = btn.innerHTML;

        if (amount < 100) {
            showToast("Minimum deposit is KES 100.", "error");
            return;
        }

        btn.disabled = true;
        btn.innerHTML = `<i data-lucide="loader-2" width="16" class="spin"></i> Sending STK Push...`;
        if (typeof lucide !== 'undefined') lucide.createIcons({ root: btn });

        try {
            const payload = { amount };
            if (phone) payload.phone = phone;

            const res = await fetch(`${API_BILLING}/payment-wallet/topup`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${ispToken}`
                },
                body: JSON.stringify(payload)
            });
            if (checkAuthError(res)) return;
            const resData = await res.json();
            if (!res.ok) throw new Error(resData.detail || "Deposit failed");

            showToast(resData.message || "STK Push sent! Enter your M-Pesa PIN.");
            setTimeout(loadBillingStatus, 15000);
            setTimeout(loadBillingStatus, 30000);
        } catch (err) {
            showToast(err.message || "Failed to initiate deposit.", "error");
        } finally {
            btn.disabled = false;
            btn.innerHTML = orig;
            if (typeof lucide !== 'undefined') lucide.createIcons({ root: btn });
        }
    });

    // --- MONTHLY SUBSCRIPTION PAYMENT (BASE + EXTRA ROUTERS) ---
    document.getElementById("formPaySub").addEventListener("submit", async (e) => {
        e.preventDefault();
        const phone = document.getElementById("subPayPhone").value.trim();
        const btn = document.getElementById("btnPaySub");
        const orig = btn.innerHTML;

        btn.disabled = true;
        btn.innerHTML = `<i data-lucide="loader-2" width="16" class="spin"></i> Sending STK Push...`;
        if (typeof lucide !== 'undefined') lucide.createIcons({ root: btn });

        try {
            const res = await fetch(`${API_BILLING}/subscription/pay`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${ispToken}`
                },
                body: JSON.stringify({ phone })
            });
            if (checkAuthError(res)) return;
            const resData = await res.json();
            if (!res.ok) throw new Error(resData.detail || "Subscription payment failed");

            showToast(resData.message || `STK Push sent for KES ${currentMonthlyFee.toLocaleString()}!`);
            setTimeout(loadBillingStatus, 15000);
            setTimeout(loadBillingStatus, 30000);
        } catch (err) {
            showToast(err.message || "Failed to initiate subscription payment.", "error");
        } finally {
            btn.disabled = false;
            btn.innerHTML = orig;
            if (typeof lucide !== 'undefined') lucide.createIcons({ root: btn });
        }
    });

    // --- PAYMENTS LEDGER ---
    let allPayments = [];
    let currentFilter = "all";

    function formatDate(dateString) {
        if (!dateString) return "N/A";
        return new Date(dateString).toLocaleString("en-KE", {
            month: "short", day: "numeric", hour: "2-digit", minute: "2-digit"
        });
    }

    async function loadPayments() {
        try {
            const res = await fetch(`${API_ADMIN}/payments-ledger`, {
                headers: { "Authorization": `Bearer ${ispToken}` }
            });
            if (checkAuthError(res)) return;
            if (!res.ok) throw new Error("Failed to load payments");

            allPayments = await res.json();
            let revenue = 0, failed = 0;
            allPayments.forEach(p => {
                if (String(p.status).toLowerCase() === "completed") revenue += Number(p.amount || 0);
                else failed++;
            });

            document.getElementById("kpi-revenue").textContent = `KES ${revenue.toLocaleString()}`;
            document.getElementById("kpi-transactions").textContent = allPayments.length.toLocaleString();
            document.getElementById("kpi-failed").textContent = `${failed.toLocaleString()} pending / failed`;
            renderPayments();
        } catch (err) {
            showToast("Failed to fetch payments ledger.", "error");
        }
    }

    function renderPayments() {
        const tbody = document.getElementById("payments-tbody");
        const searchTerm = document.getElementById("searchPayments").value.toLowerCase();

        const filtered = allPayments.filter(p => {
            const stat = String(p.status || "").toLowerCase();
            if (currentFilter === "completed" && stat !== "completed") return false;
            if (currentFilter === "failed" && stat === "completed") return false;
            const mpesa = (p.mpesa_receipt_number || "").toLowerCase();
            const phone = (p.phone || "").toLowerCase();
            const voucher = (p.voucher_code || "").toLowerCase();
            return mpesa.includes(searchTerm) || phone.includes(searchTerm) || voucher.includes(searchTerm);
        });

        if (filtered.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted); padding: 24px;">No matching transactions found.</td></tr>`;
            return;
        }

        tbody.innerHTML = filtered.map(p => {
            const stat = String(p.status || "").toLowerCase();
            const statusClass = stat === "completed" ? "status-success" : stat === "pending" ? "status-pending" : "status-failed";
            const mpesaDisplay = p.mpesa_receipt_number ? `<span class="code-pill">${p.mpesa_receipt_number}</span>` : `<span style="color:var(--text-muted);font-size:0.75rem;">Pending</span>`;
            const voucherDisplay = p.voucher_code ? `<span class="code-pill" style="color:var(--primary);background:var(--primary-light);border-color:var(--primary-light);">${p.voucher_code}</span>` : `<span style="color:var(--text-muted);font-size:0.75rem;">None</span>`;

            return `
                <tr>
                    <td data-label="Date" style="font-weight: 500;">${formatDate(p.created_at)}</td>
                    <td data-label="Phone" style="font-weight: 600;">${p.phone || "Unknown"}</td>
                    <td data-label="M-Pesa">${mpesaDisplay}</td>
                    <td data-label="Voucher">${voucherDisplay}</td>
                    <td data-label="Amount" style="font-weight: 600;">KES ${Number(p.amount || 0).toLocaleString()}</td>
                    <td data-label="Status"><span class="status-pill ${statusClass}">${stat.toUpperCase()}</span></td>
                    <td data-label="Actions" style="text-align: right;">
                        <button class="action-btn" onclick="copyText('${p.voucher_code || ""}')" title="Copy Voucher"><i data-lucide="copy" width="15"></i></button>
                    </td>
                </tr>
            `;
        }).join("");

        if (typeof lucide !== 'undefined') lucide.createIcons();
    }

    window.copyText = function (text, label = "Voucher") {
        if (!text) return showToast(`No ${label.toLowerCase()} code to copy.`, "error");
        navigator.clipboard.writeText(text).then(() => showToast(`${label} ${text} copied!`));
    };

    const ledgerFilterBtns = document.querySelectorAll("#ledgerFilterTabs .filter-btn");
    ledgerFilterBtns.forEach(btn => {
        btn.addEventListener("click", (e) => {
            ledgerFilterBtns.forEach(b => b.classList.remove("active"));
            e.target.classList.add("active");
            currentFilter = e.target.dataset.filter;
            renderPayments();
        });
    });

    document.getElementById("searchPayments").addEventListener("input", renderPayments);

    // --- ERASE FAILED PAYMENTS MODAL ---
    const clearFailedModal = document.getElementById("clearFailedModal");
    const clearFailedRangeInput = document.getElementById("clearFailedRange");
    const clearFailedRangeCards = document.querySelectorAll("#clearFailedRangeGrid .range-card");
    const confirmClearFailedBtn = document.getElementById("confirmClearFailedBtn");

    function closeClearFailedModal() {
        if (clearFailedModal) clearFailedModal.classList.remove("active");
    }

    clearFailedRangeCards.forEach(card => {
        card.addEventListener("click", () => {
            clearFailedRangeCards.forEach(c => c.classList.remove("active"));
            card.classList.add("active");
            if (clearFailedRangeInput) clearFailedRangeInput.value = card.dataset.range || "7d";
        });
    });

    document.getElementById("btnOpenClearFailed")?.addEventListener("click", () => {
        if (clearFailedModal) clearFailedModal.classList.add("active");
    });
    document.getElementById("closeClearFailedBtn")?.addEventListener("click", closeClearFailedModal);
    document.getElementById("cancelClearFailedBtn")?.addEventListener("click", closeClearFailedModal);
    clearFailedModal?.addEventListener("click", (e) => {
        if (e.target === clearFailedModal) closeClearFailedModal();
    });

    confirmClearFailedBtn?.addEventListener("click", async () => {
        const range = (clearFailedRangeInput?.value || "7d").trim();
        const origHtml = confirmClearFailedBtn.innerHTML;
        confirmClearFailedBtn.disabled = true;
        confirmClearFailedBtn.innerHTML = `<i data-lucide="loader-2" width="15" class="spin"></i> Erasing...`;
        if (typeof lucide !== 'undefined') lucide.createIcons({ root: confirmClearFailedBtn });

        try {
            const res = await fetch(`${API_ADMIN}/payments-ledger/failed?range=${encodeURIComponent(range)}`, {
                method: "DELETE",
                headers: { "Authorization": `Bearer ${ispToken}` }
            });
            if (checkAuthError(res)) return;
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.detail || "Failed to erase failed payments.");

            closeClearFailedModal();
            showToast(data.message || "Failed payments erased.", "success");
            loadPayments();
        } catch (err) {
            showToast(err.message || "Failed to erase failed payments.", "error");
        } finally {
            confirmClearFailedBtn.disabled = false;
            confirmClearFailedBtn.innerHTML = origHtml;
            if (typeof lucide !== 'undefined') lucide.createIcons({ root: confirmClearFailedBtn });
        }
    });

    // --- MANUAL M-PESA PAYMENTS APPROVAL QUEUE ---
    let allManualPayments = [];
    let manualFilter = "all";

    function renderMatchBadge(item) {
        const ms = String(item.match_status || "review").toLowerCase();
        if (ms === "verified_match") {
            return `<span class="match-pill verified"><i data-lucide="check-circle" width="11"></i> Amount &amp; Name Matched</span>`;
        }
        if (ms === "amount_mismatch") {
            const parsedAmt = item.parsed_amount !== null && item.parsed_amount !== undefined
                ? `KES ${Number(item.parsed_amount).toLocaleString()}`
                : "Short";
            return `<span class="match-pill danger"><i data-lucide="alert-triangle" width="11"></i> Amount Mismatch (${parsedAmt})</span>`;
        }
        if (ms === "name_mismatch") {
            return `<span class="match-pill warn"><i data-lucide="alert-circle" width="11"></i> Check Recipient Name</span>`;
        }
        return `<span class="match-pill warn"><i data-lucide="eye" width="11"></i> Manual Review</span>`;
    }

    function updateManualKPIs(counts) {
        const c = counts || { pending: 0, approved: 0, rejected: 0, total: 0 };
        const pendingEl = document.getElementById("manual-kpi-pending");
        const approvedEl = document.getElementById("manual-kpi-approved");
        const rejectedEl = document.getElementById("manual-kpi-rejected");
        const totalEl = document.getElementById("manual-kpi-total");
        const badgeEl = document.getElementById("manualPendingBadge");

        if (pendingEl) pendingEl.textContent = Number(c.pending || 0).toLocaleString();
        if (approvedEl) approvedEl.textContent = Number(c.approved || 0).toLocaleString();
        if (rejectedEl) rejectedEl.textContent = Number(c.rejected || 0).toLocaleString();
        if (totalEl) totalEl.textContent = Number(c.total || 0).toLocaleString();

        const pCount = Number(c.pending || 0);
        const badgeLabel = pCount > 99 ? "99+" : String(pCount);

        if (badgeEl) {
            badgeEl.textContent = badgeLabel;
            badgeEl.style.display = pCount > 0 ? "inline-flex" : "none";
        }
        const globalSidebarBadge = document.getElementById("ispSidebarMpBadge");
        if (globalSidebarBadge) {
            globalSidebarBadge.textContent = badgeLabel;
            globalSidebarBadge.classList.toggle("visible", pCount > 0);
        }
        const globalBellBadge = document.getElementById("ispBellBadge");
        if (globalBellBadge) {
            globalBellBadge.textContent = badgeLabel;
            globalBellBadge.classList.toggle("visible", pCount > 0);
        }
    }

    async function loadManualPayments() {
        try {
            const res = await fetch(`${API_ADMIN}/manual-payments`, {
                headers: { "Authorization": `Bearer ${ispToken}` }
            });
            if (checkAuthError(res)) return;
            if (!res.ok) throw new Error("Failed to fetch manual payments");

            const data = await res.json();
            allManualPayments = Array.isArray(data.items) ? data.items : [];
            updateManualKPIs(data.counts);
            renderManualPayments();
        } catch (err) {
            console.error("Failed to fetch manual payments:", err);
        }
    }

    function renderManualPayments() {
        const tbody = document.getElementById("manual-payments-tbody");
        if (!tbody) return;
        const term = (document.getElementById("searchManualPayments")?.value || "").trim().toLowerCase();

        const filtered = allManualPayments.filter(item => {
            const stat = String(item.status || "pending").toLowerCase();
            if (manualFilter !== "all" && stat !== manualFilter) return false;
            if (term) {
                return (
                    (item.mpesa_code || "").toLowerCase().includes(term) ||
                    (item.phone || "").toLowerCase().includes(term) ||
                    (item.raw_sms || "").toLowerCase().includes(term) ||
                    (item.package_name || "").toLowerCase().includes(term) ||
                    (item.voucher_code || "").toLowerCase().includes(term) ||
                    (item.router_identity || "").toLowerCase().includes(term)
                );
            }
            return true;
        });

        if (filtered.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted); padding: 32px;">No manual M-Pesa submissions found.</td></tr>`;
            return;
        }

        tbody.innerHTML = filtered.map(item => {
            const stat = String(item.status || "pending").toLowerCase();
            const statusClass = stat === "approved" ? "status-success" : stat === "pending" ? "status-pending" : "status-failed";
            const statusExtra = stat === "approved" && item.voucher_code
                ? `<div style="margin-top:5px;"><span class="code-pill" style="color:var(--primary);background:var(--primary-light);border-color:var(--primary-light);">${escapeHtml(item.voucher_code)}</span></div>`
                : (stat === "rejected" && item.rejection_reason
                    ? `<div style="font-size:0.7rem;color:var(--red);margin-top:4px;max-width:150px;">${escapeHtml(item.rejection_reason)}</div>`
                    : "");

            const siteSub = item.router_identity
                ? `Site: ${escapeHtml(item.router_identity)}`
                : (item.mac_address ? `MAC: ${escapeHtml(item.mac_address)}` : "Hotspot Portal");

            const parsedAmtLine = (item.parsed_amount !== null && item.parsed_amount !== undefined)
                ? `<div style="font-size:0.72rem;color:var(--text-muted);">SMS Amt: KES ${Number(item.parsed_amount).toLocaleString()}</div>`
                : "";

            const actionsHtml = stat === "pending"
                ? `<div class="manual-action-row">
                       <button type="button" class="btn-approve-sm" onclick="openApproveManualModal('${escapeHtml(item.id)}')"><i data-lucide="check" width="13"></i> Approve</button>
                       <button type="button" class="btn-reject-sm" onclick="openRejectManualModal('${escapeHtml(item.id)}')"><i data-lucide="x" width="13"></i> Reject</button>
                   </div>`
                : (stat === "approved" && item.voucher_code
                    ? `<button type="button" class="action-btn" onclick="copyText('${escapeHtml(item.voucher_code)}', 'Voucher')" title="Copy Issued Voucher"><i data-lucide="copy" width="15"></i></button>`
                    : `<span style="font-size:0.74rem;color:var(--text-muted);">Reviewed</span>`);

            return `
                <tr>
                    <td data-label="Submitted" style="font-weight: 500;">${formatDate(item.created_at)}</td>
                    <td data-label="Customer">
                        <div style="font-weight: 600;">${escapeHtml(item.phone || "Unknown")}</div>
                        <div style="font-size: 0.72rem; color: var(--text-muted);">${siteSub}</div>
                    </td>
                    <td data-label="Plan">
                        <div style="font-weight: 600;">${escapeHtml(item.package_name || "Wi-Fi Plan")}</div>
                        <div style="font-size: 0.76rem; color: var(--text-dark); font-weight: 600;">KES ${Number(item.expected_amount || 0).toLocaleString()}</div>
                        ${parsedAmtLine}
                    </td>
                    <td data-label="M-Pesa Code">
                        <div><span class="code-pill">${escapeHtml(item.mpesa_code || "--")}</span></div>
                        ${renderMatchBadge(item)}
                    </td>
                    <td data-label="M-Pesa SMS">
                        <div class="sms-snippet">${escapeHtml(item.raw_sms || "")}</div>
                        <button type="button" class="btn-link-sms" onclick="openManualSmsModal('${escapeHtml(item.id)}')"><i data-lucide="maximize-2" width="11"></i> View Full SMS</button>
                    </td>
                    <td data-label="Status">
                        <span class="status-pill ${statusClass}">${stat.toUpperCase()}</span>
                        ${statusExtra}
                    </td>
                    <td data-label="Actions" style="text-align: right;">${actionsHtml}</td>
                </tr>
            `;
        }).join("");

        if (typeof lucide !== 'undefined') lucide.createIcons({ root: tbody });
    }

    const manualFilterBtns = document.querySelectorAll("#manualFilterTabs .filter-btn");
    manualFilterBtns.forEach(btn => {
        btn.addEventListener("click", (e) => {
            manualFilterBtns.forEach(b => b.classList.remove("active"));
            e.target.classList.add("active");
            manualFilter = e.target.dataset.filter || "all";
            renderManualPayments();
        });
    });

    document.getElementById("searchManualPayments")?.addEventListener("input", renderManualPayments);

    // --- MANUAL APPROVE / REJECT / FULL SMS MODALS ---
    const manualApproveModal = document.getElementById("manualApproveModal");
    const manualRejectModal = document.getElementById("manualRejectModal");
    const manualSmsModal = document.getElementById("manualSmsModal");

    window.openManualSmsModal = function (id) {
        const item = allManualPayments.find(x => String(x.id) === String(id));
        if (!item || !manualSmsModal) return;
        const body = document.getElementById("manualSmsModalBody");
        if (body) body.textContent = item.raw_sms || "No SMS content.";
        manualSmsModal.classList.add("active");
    };

    window.openApproveManualModal = function (id) {
        const item = allManualPayments.find(x => String(x.id) === String(id));
        if (!item || !manualApproveModal) return;
        document.getElementById("approveManualId").value = item.id;
        const summary = document.getElementById("approveManualSummary");
        if (summary) {
            summary.innerHTML = `
                <div class="approve-summary-row"><span>Customer Phone</span><span>${escapeHtml(item.phone)}</span></div>
                <div class="approve-summary-row"><span>Package</span><span>${escapeHtml(item.package_name || "Wi-Fi Plan")}</span></div>
                <div class="approve-summary-row"><span>Expected Amount</span><span>KES ${Number(item.expected_amount || 0).toLocaleString()}</span></div>
                <div class="approve-summary-row"><span>M-Pesa Code</span><span style="font-family:monospace;">${escapeHtml(item.mpesa_code)}</span></div>
                ${item.parsed_recipient ? `<div class="approve-summary-row"><span>Parsed Recipient</span><span>${escapeHtml(item.parsed_recipient)}</span></div>` : ""}
            `;
        }
        manualApproveModal.classList.add("active");
    };

    window.openRejectManualModal = function (id) {
        const item = allManualPayments.find(x => String(x.id) === String(id));
        if (!item || !manualRejectModal) return;
        document.getElementById("rejectManualId").value = item.id;
        const codeEl = document.getElementById("rejectManualCode");
        if (codeEl) codeEl.textContent = item.mpesa_code || "--";
        const reasonInput = document.getElementById("rejectManualReason");
        if (reasonInput) reasonInput.value = "";
        manualRejectModal.classList.add("active");
    };

    document.getElementById("closeManualSmsBtn")?.addEventListener("click", () => manualSmsModal.classList.remove("active"));
    document.getElementById("okManualSmsBtn")?.addEventListener("click", () => manualSmsModal.classList.remove("active"));
    manualSmsModal?.addEventListener("click", (e) => { if (e.target === manualSmsModal) manualSmsModal.classList.remove("active"); });

    document.getElementById("closeManualApproveBtn")?.addEventListener("click", () => manualApproveModal.classList.remove("active"));
    document.getElementById("cancelManualApproveBtn")?.addEventListener("click", () => manualApproveModal.classList.remove("active"));
    manualApproveModal?.addEventListener("click", (e) => { if (e.target === manualApproveModal) manualApproveModal.classList.remove("active"); });

    document.getElementById("closeManualRejectBtn")?.addEventListener("click", () => manualRejectModal.classList.remove("active"));
    document.getElementById("cancelManualRejectBtn")?.addEventListener("click", () => manualRejectModal.classList.remove("active"));
    manualRejectModal?.addEventListener("click", (e) => { if (e.target === manualRejectModal) manualRejectModal.classList.remove("active"); });

    const confirmManualApproveBtn = document.getElementById("confirmManualApproveBtn");
    confirmManualApproveBtn?.addEventListener("click", async () => {
        const id = document.getElementById("approveManualId")?.value;
        if (!id) return;
        const origHtml = confirmManualApproveBtn.innerHTML;
        confirmManualApproveBtn.disabled = true;
        confirmManualApproveBtn.innerHTML = `<i data-lucide="loader-2" width="15" class="spin"></i> Approving...`;
        if (typeof lucide !== 'undefined') lucide.createIcons({ root: confirmManualApproveBtn });

        try {
            const res = await fetch(`${API_ADMIN}/manual-payments/${encodeURIComponent(id)}/approve`, {
                method: "POST",
                headers: { "Authorization": `Bearer ${ispToken}` }
            });
            if (checkAuthError(res)) return;
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.detail || "Failed to approve manual payment.");

            manualApproveModal.classList.remove("active");
            showToast(data.message || "Manual payment approved & user connected!", "success");
            loadManualPayments();
            loadPayments();
        } catch (err) {
            showToast(err.message || "Approval failed.", "error");
        } finally {
            confirmManualApproveBtn.disabled = false;
            confirmManualApproveBtn.innerHTML = origHtml;
            if (typeof lucide !== 'undefined') lucide.createIcons({ root: confirmManualApproveBtn });
        }
    });

    const confirmManualRejectBtn = document.getElementById("confirmManualRejectBtn");
    confirmManualRejectBtn?.addEventListener("click", async () => {
        const id = document.getElementById("rejectManualId")?.value;
        if (!id) return;
        const reason = (document.getElementById("rejectManualReason")?.value || "").trim();
        const origHtml = confirmManualRejectBtn.innerHTML;
        confirmManualRejectBtn.disabled = true;
        confirmManualRejectBtn.innerHTML = `<i data-lucide="loader-2" width="15" class="spin"></i> Rejecting...`;
        if (typeof lucide !== 'undefined') lucide.createIcons({ root: confirmManualRejectBtn });

        try {
            const res = await fetch(`${API_ADMIN}/manual-payments/${encodeURIComponent(id)}/reject`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${ispToken}`
                },
                body: JSON.stringify({ reason })
            });
            if (checkAuthError(res)) return;
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.detail || "Failed to reject manual payment.");

            manualRejectModal.classList.remove("active");
            showToast(data.message || "Manual payment rejected.", "success");
            loadManualPayments();
        } catch (err) {
            showToast(err.message || "Rejection failed.", "error");
        } finally {
            confirmManualRejectBtn.disabled = false;
            confirmManualRejectBtn.innerHTML = origHtml;
            if (typeof lucide !== 'undefined') lucide.createIcons({ root: confirmManualRejectBtn });
        }
    });

    document.getElementById("btnRefreshAll").addEventListener("click", () => {
        loadBillingStatus();
        loadPayments();
        loadManualPayments();
        showToast("Payments & wallet refreshed.");
    });

    loadBillingStatus();
    loadPayments();

    // Auto-open Manual Payments tab when navigated via ?tab=manual (from Bell, Popup, or Telegram)
    if (new URLSearchParams(window.location.search).get("tab") === "manual") {
        const manualTabBtn = document.querySelector('#paymentsModeSwitcher .mode-btn[data-mode="manual"]');
        if (manualTabBtn) {
            manualTabBtn.click();
        } else {
            loadManualPayments();
        }
    } else {
        loadManualPayments();
    }

    // Keep Payments ledger & Manual queue synced when updated from global bell or pre-show popup
    window.addEventListener("isp:manual-payments-updated", () => {
        loadManualPayments();
        loadPayments();
    });
});
