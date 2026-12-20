document.addEventListener("DOMContentLoaded", () => {
    if (typeof lucide !== 'undefined') lucide.createIcons();

    const API_BASE = 'https://api.ispconnect.co.ke/api/admin/settings';
    const BACKUP_API_BASE = 'https://api.ispconnect.co.ke/api/admin/backup';

    // --- AUTHENTICATION & BRANDING ---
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

    // --- SIDEBAR & PROFILE DROPDOWN ---
    document.getElementById("profileToggleBtn").addEventListener("click", (e) => {
        e.stopPropagation();
        document.getElementById("profileDropdown").classList.toggle("active");
    });
    document.addEventListener("click", (e) => {
        if (!e.target.closest('.profile-dropdown-container')) {
            document.getElementById("profileDropdown").classList.remove("active");
        }
    });
    document.getElementById("logoutBtn").addEventListener("click", () => {
        localStorage.removeItem("adminName");
        localStorage.removeItem("isp_token");
        localStorage.removeItem("companyName");
        window.location.href = 'register.html?view=login';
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
            window.location.href = 'register.html?view=login';
            return true;
        }
        return false;
    }

    function showToast(message, type = "success") {
        const container = document.getElementById("toastContainer");
        const toast = document.createElement("div");
        toast.className = `toast ${type}`;
        const icon = type === "error" ? "alert-circle" : "check-circle";
        toast.innerHTML = `<i data-lucide="${icon}" width="18"></i> <span>${message}</span>`;
        container.appendChild(toast);
        if (typeof lucide !== 'undefined') lucide.createIcons({ root: toast });
        setTimeout(() => toast.classList.add("show"), 10);
        setTimeout(() => { toast.classList.remove("show"); setTimeout(() => toast.remove(), 300); }, 3500);
    }

    // --- TAB SWITCHING ---
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabPanes = document.querySelectorAll('.tab-pane');

    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            tabBtns.forEach(b => b.classList.remove('active'));
            tabPanes.forEach(p => p.classList.remove('active'));
            btn.classList.add('active');
            document.getElementById(btn.dataset.target).classList.add('active');
        });
    });

    // --- TEMPLATE PICKER & LIVE PREVIEW BUTTON ---
    const primaryInput = document.getElementById('brandPrimary');
    const secondaryInput = document.getElementById('brandSecondary');
    const logoInput = document.getElementById('brandLogo');
    const bgInput = document.getElementById('brandBg');
    const welcomeInput = document.getElementById('brandWelcome');
    const templateInput = document.getElementById('portalTemplate');
    const templateCards = document.querySelectorAll('#templateGrid .template-card');
    const btnLivePreview = document.getElementById('btnLivePreview');

    // --- FESTIVE MODE CONTROLS ---
    const festiveEnabledInput = document.getElementById('festiveEnabled');
    const festiveThemeSelect = document.getElementById('festiveTheme');
    const festiveBannerInput = document.getElementById('festiveBanner');
    const festiveExpiresInput = document.getElementById('festiveExpiresAt');
    const festiveControlsPanel = document.getElementById('festiveControlsPanel');
    const festiveNavPill = document.getElementById('festiveNavPill');
    const festiveOffersBody = document.getElementById('festiveOffersBody');
    const btnClearOffers = document.getElementById('btnClearOffers');
    const btnPreviewFestive = document.getElementById('btnPreviewFestive');

    const DEFAULT_BANNERS = {
        christmas: "🎄 HOLIDAY SPECIAL: Festive Wi-Fi Deals & Bonus Hours! 🎁",
        newyear: "🎆 HAPPY NEW YEAR: Kick Off the Year with Bonus Wi-Fi Hours! ✨",
        eid: "🌙 EID MUBARAK: Special Holiday Wi-Fi Bundles & Free Bonus Time! ✨",
        valentines: "❤️ VALENTINE'S SPECIAL: Share the Love with Discounted Wi-Fi! 💝",
        custom: "🎉 SPECIAL OFFER: Discounted Wi-Fi Bundles & Bonus Time! ⚡"
    };

    let currentTenantId = null;

    function syncFestiveUiState() {
        const isOn = Boolean(festiveEnabledInput && festiveEnabledInput.checked);
        if (festiveNavPill) {
            festiveNavPill.textContent = isOn ? "ON" : "OFF";
            festiveNavPill.classList.toggle("on", isOn);
        }
        if (festiveControlsPanel) {
            festiveControlsPanel.classList.toggle("dimmed", !isOn);
        }
    }

    if (festiveEnabledInput) {
        festiveEnabledInput.addEventListener('change', syncFestiveUiState);
    }

    if (festiveThemeSelect) {
        festiveThemeSelect.addEventListener('change', () => {
            const currentVal = festiveBannerInput.value.trim();
            const isKnownDefault = !currentVal || Object.values(DEFAULT_BANNERS).includes(currentVal);
            if (isKnownDefault) {
                festiveBannerInput.value = DEFAULT_BANNERS[festiveThemeSelect.value] || DEFAULT_BANNERS.christmas;
            }
        });
    }

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function renderFestiveOffers(packages) {
        if (!festiveOffersBody) return;
        if (!Array.isArray(packages) || packages.length === 0) {
            festiveOffersBody.innerHTML = `<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:18px;">No active Hotspot packages found. Create Hotspot plans on the Packages page first.</td></tr>`;
            return;
        }

        festiveOffersBody.innerHTML = packages.map(pkg => {
            const promoPriceVal = (pkg.promo_price !== null && pkg.promo_price !== undefined) ? pkg.promo_price : '';
            const promoBadgeVal = pkg.promo_badge || '';
            const bonusMinsVal = pkg.bonus_minutes && Number(pkg.bonus_minutes) > 0 ? pkg.bonus_minutes : '';

            return `
                <tr data-pkg-id="${escapeHtml(pkg.id)}">
                    <td>
                        <div class="offer-pkg-name">${escapeHtml(pkg.name)}</div>
                        <div class="offer-pkg-base">Normal: KES ${Number(pkg.price || 0)}</div>
                    </td>
                    <td>
                        <input type="number" step="1" min="1" class="offer-input num offer-promo-price" value="${escapeHtml(promoPriceVal)}" placeholder="${escapeHtml(pkg.price)}">
                    </td>
                    <td>
                        <input type="text" maxlength="32" class="offer-input offer-promo-badge" value="${escapeHtml(promoBadgeVal)}" placeholder="e.g. Festive Deal">
                    </td>
                    <td>
                        <input type="number" step="1" min="0" class="offer-input num offer-bonus-mins" value="${escapeHtml(bonusMinsVal)}" placeholder="0">
                    </td>
                </tr>
            `;
        }).join('');
    }

    if (btnClearOffers && festiveOffersBody) {
        btnClearOffers.addEventListener('click', () => {
            festiveOffersBody.querySelectorAll('input').forEach(inp => { inp.value = ''; });
            showToast("Cleared offer fields. Click Save Festive Settings to apply.", "success");
        });
    }

    // --- MANUAL M-PESA FALLBACK CONTROLS ---
    const manualPayEnabledInput = document.getElementById('manualPayEnabled');
    const manualPayMethodInput = document.getElementById('manualPayMethod');
    const manualPayMethodCards = document.querySelectorAll('#manualPayMethodGrid .method-card');
    const manualPayNumberLabel = document.getElementById('manualPayNumberLabel');
    const manualPayNumberInput = document.getElementById('manualPayNumber');
    const manualPayAccountGroup = document.getElementById('manualPayAccountGroup');
    const manualPayAccountInput = document.getElementById('manualPayAccount');
    const manualPayNameLabel = document.getElementById('manualPayNameLabel');
    const manualPayNameInput = document.getElementById('manualPayName');
    const manualPayControlsPanel = document.getElementById('manualPayControlsPanel');
    const manualPayNavPill = document.getElementById('manualPayNavPill');
    const manualPayPreviewCard = document.getElementById('manualPayPreviewCard');

    const MANUAL_PAY_META = {
        till: {
            numberLabel: "Buy Goods Till Number",
            numberPlaceholder: "e.g. 5428910",
            nameLabel: "Till / Business Name (Shown & Verified)",
            namePlaceholder: "e.g. WAVENET HOTSPOT",
            menuPath: "Lipa na M-Pesa → Buy Goods and Services",
            copyLabel: "Till Number"
        },
        paybill: {
            numberLabel: "Paybill Business Number",
            numberPlaceholder: "e.g. 247247",
            nameLabel: "Business Name (Shown & Verified)",
            namePlaceholder: "e.g. WAVENET HOTSPOT",
            menuPath: "Lipa na M-Pesa → Pay Bill",
            copyLabel: "Paybill Number"
        },
        pochi: {
            numberLabel: "Pochi la Biashara Phone Number",
            numberPlaceholder: "e.g. 0712345678",
            nameLabel: "Pochi Recipient Name (Shown & Verified)",
            namePlaceholder: "e.g. WAVENET HOTSPOT",
            menuPath: "Lipa na M-Pesa → Pochi la Biashara",
            copyLabel: "Pochi Number"
        },
        send_money: {
            numberLabel: "M-Pesa Phone Number",
            numberPlaceholder: "e.g. 0712345678",
            nameLabel: "Recipient Name (Shown & Verified)",
            namePlaceholder: "e.g. JOHN DOE",
            menuPath: "M-Pesa → Send Money",
            copyLabel: "Phone Number"
        }
    };

    function syncManualPayUiState() {
        const isOn = Boolean(manualPayEnabledInput && manualPayEnabledInput.checked);
        if (manualPayNavPill) {
            manualPayNavPill.textContent = isOn ? "ON" : "OFF";
            manualPayNavPill.classList.toggle("connected", isOn);
        }
        if (manualPayControlsPanel) {
            manualPayControlsPanel.classList.toggle("dimmed", !isOn);
        }
    }

    function renderManualPayPreview() {
        if (!manualPayPreviewCard) return;
        const method = (manualPayMethodInput?.value || 'till').toLowerCase();
        const meta = MANUAL_PAY_META[method] || MANUAL_PAY_META.till;
        const numberVal = (manualPayNumberInput?.value || '').trim() || meta.numberPlaceholder.replace(/^e\.g\.\s*/i, '');
        const accountVal = (manualPayAccountInput?.value || '').trim();
        const nameVal = (manualPayNameInput?.value || '').trim();

        const accountRow = method === 'paybill'
            ? `<div class="manual-preview-copy-row">
                    <div>
                        <div style="font-size:0.68rem;color:var(--text-muted);font-weight:600;text-transform:uppercase;">Account Number</div>
                        <code>${escapeHtml(accountVal || 'Customer Phone Number')}</code>
                    </div>
                    <span class="manual-preview-copy-pill">Copy</span>
               </div>`
            : '';

        const nameBadge = nameVal
            ? `<div class="manual-preview-step"><strong>Confirm Name:</strong> ${escapeHtml(nameVal)} • <strong>Amount:</strong> KES 20</div>`
            : `<div class="manual-preview-step"><strong>Amount to Pay:</strong> KES 20</div>`;

        manualPayPreviewCard.innerHTML = `
            <div class="manual-preview-step"><strong>Step 1:</strong> Go to <strong>${escapeHtml(meta.menuPath)}</strong></div>
            <div class="manual-preview-copy-row">
                <div>
                    <div style="font-size:0.68rem;color:var(--text-muted);font-weight:600;text-transform:uppercase;">${escapeHtml(meta.copyLabel)}</div>
                    <code>${escapeHtml(numberVal)}</code>
                </div>
                <span class="manual-preview-copy-pill">Copy</span>
            </div>
            ${accountRow}
            ${nameBadge}
            <div class="manual-preview-hint">
                <i data-lucide="message-square-text" width="14" style="flex-shrink:0;"></i>
                <span>Step 2: Paste your M-Pesa SMS and submit. Once approved (1–2 mins), connect automatically or via Reconnect using your M-Pesa code or SMS voucher.</span>
            </div>
        `;
        if (typeof lucide !== 'undefined') lucide.createIcons({ root: manualPayPreviewCard });
    }

    function selectManualPayMethod(method) {
        const valid = MANUAL_PAY_META[method] ? method : 'till';
        const meta = MANUAL_PAY_META[valid];
        if (manualPayMethodInput) manualPayMethodInput.value = valid;

        manualPayMethodCards.forEach(card => {
            card.classList.toggle('active', card.dataset.method === valid);
        });

        if (manualPayNumberLabel) manualPayNumberLabel.textContent = meta.numberLabel;
        if (manualPayNumberInput) manualPayNumberInput.placeholder = meta.numberPlaceholder;
        if (manualPayNameLabel) manualPayNameLabel.textContent = meta.nameLabel;
        if (manualPayNameInput) manualPayNameInput.placeholder = meta.namePlaceholder;
        if (manualPayAccountGroup) {
            manualPayAccountGroup.style.display = valid === 'paybill' ? 'flex' : 'none';
        }
        renderManualPayPreview();
    }

    manualPayMethodCards.forEach(card => {
        card.addEventListener('click', () => selectManualPayMethod(card.dataset.method));
    });

    if (manualPayEnabledInput) {
        manualPayEnabledInput.addEventListener('change', syncManualPayUiState);
    }
    [manualPayNumberInput, manualPayAccountInput, manualPayNameInput].forEach(inp => {
        if (inp) inp.addEventListener('input', renderManualPayPreview);
    });

    selectManualPayMethod('till');
    syncManualPayUiState();

    function toDatetimeLocalValue(isoStr) {
        if (!isoStr) return '';
        const d = new Date(isoStr);
        if (Number.isNaN(d.getTime())) return '';
        const pad = n => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }

    function selectTemplateCard(tpl) {
        const valid = ['classic', 'modern_grid', 'dark_cyber'].includes(tpl) ? tpl : 'classic';
        templateInput.value = valid;
        templateCards.forEach(card => {
            card.classList.toggle('active', card.dataset.template === valid);
        });
    }

    function updateColorHex() {
        const p = primaryInput.value || '#00B37E';
        const s = secondaryInput.value || '#007BFF';
        document.getElementById('brandPrimaryHex').textContent = p.toUpperCase();
        document.getElementById('brandSecondaryHex').textContent = s.toUpperCase();
    }

    templateCards.forEach(card => {
        card.addEventListener('click', () => {
            selectTemplateCard(card.dataset.template);
        });
    });

    primaryInput.addEventListener('input', updateColorHex);
    secondaryInput.addEventListener('input', updateColorHex);

    if (btnLivePreview) {
        btnLivePreview.addEventListener('click', () => {
            if (!currentTenantId) {
                showToast("Still loading your tenant profile. Please wait a second.", "error");
                return;
            }
            const params = new URLSearchParams({
                tenant_id: currentTenantId,
                preview: '1',
                template: templateInput.value || 'classic',
                primary: primaryInput.value || '#00B37E',
                secondary: secondaryInput.value || '#007BFF'
            });
            const welcome = welcomeInput.value.trim();
            if (welcome) params.set('welcome', welcome);
            window.open(`portal.html?${params.toString()}`, '_blank', 'noopener');
        });
    }

    if (btnPreviewFestive) {
        btnPreviewFestive.addEventListener('click', () => {
            if (!currentTenantId) {
                showToast("Still loading your tenant profile. Please wait a second.", "error");
                return;
            }
            const params = new URLSearchParams({
                tenant_id: currentTenantId,
                preview: '1',
                template: templateInput.value || 'dark_cyber',
                festive: '1',
                festive_theme: festiveThemeSelect.value || 'christmas',
                festive_banner: festiveBannerInput.value.trim() || DEFAULT_BANNERS.christmas
            });
            window.open(`portal.html?${params.toString()}`, '_blank', 'noopener');
        });
    }

    // --- PAYHERO HELPERS ---
    document.getElementById('togglePhKey').addEventListener('click', (e) => {
        const input = document.getElementById('phApiKey');
        const isHidden = input.type === 'password';
        input.type = isHidden ? 'text' : 'password';
        e.currentTarget.innerHTML = isHidden
            ? '<i data-lucide="eye-off" width="15"></i> Hide'
            : '<i data-lucide="eye" width="15"></i> Show';
        if (typeof lucide !== 'undefined') lucide.createIcons({ root: e.currentTarget });
    });

    document.getElementById('copyWebhookBtn').addEventListener('click', () => {
        const url = document.getElementById('webhookUrl').value;
        navigator.clipboard.writeText(url).then(() => {
            showToast("Webhook URL copied to clipboard.", "success");
        });
    });

    // --- LOAD SETTINGS ---
    async function loadSettings() {
        try {
            const res = await fetch(API_BASE, {
                headers: { "Authorization": `Bearer ${ispToken}` }
            });
            if (checkAuthError(res)) return;
            if (!res.ok) return;

            const data = await res.json();

            if (data.tenant_id) currentTenantId = data.tenant_id;
            if (data.brand_primary) primaryInput.value = data.brand_primary;
            if (data.brand_secondary) secondaryInput.value = data.brand_secondary;
            if (data.brand_logo) logoInput.value = data.brand_logo;
            if (data.brand_bg) bgInput.value = data.brand_bg;
            if (data.brand_welcome) welcomeInput.value = data.brand_welcome;
            selectTemplateCard(data.portal_template || 'classic');
            updateColorHex();

            // Festive Mode & Offers
            if (festiveEnabledInput) festiveEnabledInput.checked = Boolean(data.festive_enabled);
            if (festiveThemeSelect && data.festive_theme) festiveThemeSelect.value = data.festive_theme;
            if (festiveBannerInput) festiveBannerInput.value = data.festive_banner || DEFAULT_BANNERS.christmas;
            if (festiveExpiresInput) festiveExpiresInput.value = toDatetimeLocalValue(data.festive_expires_at);
            syncFestiveUiState();
            renderFestiveOffers(data.hotspot_packages || []);

            if (data.payhero_api_key) document.getElementById('phApiKey').value = data.payhero_api_key;
            if (data.payhero_channel_id) document.getElementById('phChannel').value = data.payhero_channel_id;

            // Manual M-Pesa Fallback
            if (manualPayEnabledInput) manualPayEnabledInput.checked = Boolean(data.manual_pay_enabled);
            if (manualPayNumberInput) manualPayNumberInput.value = data.manual_pay_number || '';
            if (manualPayAccountInput) manualPayAccountInput.value = data.manual_pay_account || '';
            if (manualPayNameInput) manualPayNameInput.value = data.manual_pay_name || '';
            selectManualPayMethod(data.manual_pay_method || 'till');
            syncManualPayUiState();

            if (data.isp_name) document.getElementById('bizName').value = data.isp_name;
            if (data.support_contact) document.getElementById('bizContact').value = data.support_contact;
        } catch (err) {
            console.error("Failed to load settings", err);
        }
    }

    // --- SAVE SETTINGS ---
    async function saveSettings(category, payload, btnId, originalText, onSuccess) {
        const btn = document.getElementById(btnId);
        btn.disabled = true;
        btn.innerHTML = `<i data-lucide="loader-2" width="16" class="spin"></i> Saving...`;
        if (typeof lucide !== 'undefined') lucide.createIcons({ root: btn });

        try {
            const res = await fetch(`${API_BASE}/${category}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${ispToken}`
                },
                body: JSON.stringify(payload)
            });
            if (checkAuthError(res)) return;
            const resData = await res.json();
            if (!res.ok) throw new Error(resData.detail || "Failed to update settings");

            showToast(resData.message || "Settings updated successfully.", "success");
            if (onSuccess) onSuccess();
        } catch (err) {
            showToast(err.message || "Failed to update settings.", "error");
        } finally {
            btn.disabled = false;
            btn.innerHTML = originalText;
            if (typeof lucide !== 'undefined') lucide.createIcons({ root: btn });
        }
    }

    // --- FORM HANDLERS ---
    document.getElementById('formBranding').addEventListener('submit', (e) => {
        e.preventDefault();
        saveSettings('branding', {
            brand_primary: primaryInput.value,
            brand_secondary: secondaryInput.value,
            brand_logo: logoInput.value.trim(),
            brand_bg: bgInput.value.trim(),
            brand_welcome: welcomeInput.value.trim(),
            portal_template: templateInput.value || 'classic'
        }, 'btnBranding', '<i data-lucide="save" width="16"></i> Save Branding');
    });

    document.getElementById('formFestive').addEventListener('submit', (e) => {
        e.preventDefault();
        const offers = [];
        if (festiveOffersBody) {
            festiveOffersBody.querySelectorAll('tr[data-pkg-id]').forEach(row => {
                const pkgId = row.getAttribute('data-pkg-id');
                const promoPrice = row.querySelector('.offer-promo-price')?.value ?? '';
                const promoBadge = row.querySelector('.offer-promo-badge')?.value ?? '';
                const bonusMins = row.querySelector('.offer-bonus-mins')?.value ?? '';
                offers.push({
                    id: pkgId,
                    promo_price: promoPrice === '' ? null : Number(promoPrice),
                    promo_badge: promoBadge.trim(),
                    bonus_minutes: bonusMins === '' ? 0 : Number(bonusMins)
                });
            });
        }

        const rawExp = festiveExpiresInput.value.trim();
        const expiresIso = rawExp ? new Date(rawExp).toISOString() : '';

        saveSettings('festive', {
            festive_enabled: Boolean(festiveEnabledInput.checked),
            festive_theme: festiveThemeSelect.value || 'christmas',
            festive_banner: festiveBannerInput.value.trim(),
            festive_expires_at: expiresIso,
            offers
        }, 'btnFestive', '<i data-lucide="save" width="16"></i> Save Festive Settings', () => {
            syncFestiveUiState();
        });
    });

    document.getElementById('formPayhero').addEventListener('submit', (e) => {
        e.preventDefault();
        saveSettings('payhero', {
            payhero_api_key: document.getElementById('phApiKey').value.trim(),
            payhero_channel_id: document.getElementById('phChannel').value.trim()
        }, 'btnPayhero', '<i data-lucide="save" width="16"></i> Save Payment Config');
    });

    const formManualPay = document.getElementById('formManualPay');
    if (formManualPay) {
        formManualPay.addEventListener('submit', (e) => {
            e.preventDefault();
            const isEnabled = Boolean(manualPayEnabledInput && manualPayEnabledInput.checked);
            const method = (manualPayMethodInput?.value || 'till').toLowerCase();
            const numberVal = (manualPayNumberInput?.value || '').trim();
            const accountVal = method === 'paybill' ? (manualPayAccountInput?.value || '').trim() : '';
            const nameVal = (manualPayNameInput?.value || '').trim();

            if (isEnabled && !numberVal) {
                const meta = MANUAL_PAY_META[method] || MANUAL_PAY_META.till;
                showToast(`Please enter your ${meta.numberLabel} before enabling Manual Fallback.`, "error");
                return;
            }

            saveSettings('manual_payment', {
                manual_pay_enabled: isEnabled,
                manual_pay_method: method,
                manual_pay_number: numberVal,
                manual_pay_account: accountVal,
                manual_pay_name: nameVal
            }, 'btnManualPay', '<i data-lucide="save" width="16"></i> Save Fallback Settings', () => {
                syncManualPayUiState();
                renderManualPayPreview();
            });
        });
    }

    document.getElementById('formBusiness').addEventListener('submit', (e) => {
        e.preventDefault();
        const newName = document.getElementById('bizName').value.trim();
        const newContact = document.getElementById('bizContact').value.trim();
        saveSettings('business', {
            isp_name: newName,
            support_contact: newContact
        }, 'btnBusiness', '<i data-lucide="save" width="16"></i> Save Profile', () => {
            if (newName) {
                localStorage.setItem("companyName", newName);
                const sidebarLogo = document.getElementById("sidebar-logo-text");
                const navCompany = document.getElementById("navCompany");
                if (sidebarLogo) sidebarLogo.textContent = newName;
                if (navCompany) navCompany.textContent = newName;
            }
        });
    });

    document.getElementById('formSecurity').addEventListener('submit', (e) => {
        e.preventDefault();
        const newUser = document.getElementById('adminUser').value.trim();
        const newPass = document.getElementById('adminPass').value.trim();
        if (!newUser && !newPass) {
            showToast("Enter a new username or password first.", "error");
            return;
        }
        saveSettings('security', {
            username: newUser,
            password: newPass
        }, 'btnSecurity', '<i data-lucide="shield-check" width="16"></i> Update Credentials', () => {
            if (newUser) {
                localStorage.setItem("adminName", newUser);
                document.getElementById("navName").textContent = newUser;
                document.getElementById("navAvatar").textContent = newUser.substring(0, 2).toUpperCase();
            }
            document.getElementById('adminPass').value = '';
        });
    });

    // --- BACKUP & RECOVERY ---
    const btnDownloadBackup = document.getElementById('btnDownloadBackup');
    const backupDropzone = document.getElementById('backupDropzone');
    const backupFileInput = document.getElementById('backupFileInput');
    const backupFilePill = document.getElementById('backupFilePill');
    const backupFileName = document.getElementById('backupFileName');
    const btnRestoreBackup = document.getElementById('btnRestoreBackup');
    const restoreConfirmModal = document.getElementById('restoreConfirmModal');
    const modalBackupFileName = document.getElementById('modalBackupFileName');
    const btnCancelRestore = document.getElementById('btnCancelRestore');
    const btnConfirmRestore = document.getElementById('btnConfirmRestore');

    let selectedBackupFile = null;

    function setSelectedBackupFile(file) {
        if (!file) {
            selectedBackupFile = null;
            if (backupFileInput) backupFileInput.value = '';
            if (backupFilePill) backupFilePill.classList.remove('visible');
            if (btnRestoreBackup) btnRestoreBackup.disabled = true;
            return;
        }
        if (!file.name.toLowerCase().endsWith('.json')) {
            showToast("Please select a valid .json backup file.", "error");
            return;
        }
        selectedBackupFile = file;
        if (backupFileName) backupFileName.textContent = file.name;
        if (backupFilePill) backupFilePill.classList.add('visible');
        if (btnRestoreBackup) btnRestoreBackup.disabled = false;
    }

    if (btnDownloadBackup) {
        btnDownloadBackup.addEventListener('click', async () => {
            const originalHtml = btnDownloadBackup.innerHTML;
            btnDownloadBackup.disabled = true;
            btnDownloadBackup.innerHTML = `<i data-lucide="loader-2" width="16" class="spin"></i> Generating Backup...`;
            if (typeof lucide !== 'undefined') lucide.createIcons({ root: btnDownloadBackup });

            try {
                const res = await fetch(`${BACKUP_API_BASE}/export`, {
                    headers: { "Authorization": `Bearer ${ispToken}` }
                });
                if (checkAuthError(res)) return;
                if (!res.ok) {
                    const errData = await res.json().catch(() => ({}));
                    throw new Error(errData.detail || "Failed to generate backup.");
                }

                const blob = await res.blob();
                const disposition = res.headers.get("Content-Disposition") || "";
                const match = disposition.match(/filename="?([^"]+)"?/);
                const filename = match ? match[1] : `ispconnect-backup-${new Date().toISOString().slice(0, 10)}.json`;

                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                a.remove();
                window.URL.revokeObjectURL(url);

                showToast("Backup downloaded successfully.", "success");
            } catch (err) {
                showToast(err.message || "Backup download failed.", "error");
            } finally {
                btnDownloadBackup.disabled = false;
                btnDownloadBackup.innerHTML = originalHtml;
                if (typeof lucide !== 'undefined') lucide.createIcons({ root: btnDownloadBackup });
            }
        });
    }

    if (backupDropzone && backupFileInput) {
        backupDropzone.addEventListener('click', () => backupFileInput.click());
        backupFileInput.addEventListener('change', (e) => {
            if (e.target.files && e.target.files[0]) {
                setSelectedBackupFile(e.target.files[0]);
            }
        });
        backupDropzone.addEventListener('dragover', (e) => {
            e.preventDefault();
            backupDropzone.classList.add('dragover');
        });
        backupDropzone.addEventListener('dragleave', () => {
            backupDropzone.classList.remove('dragover');
        });
        backupDropzone.addEventListener('drop', (e) => {
            e.preventDefault();
            backupDropzone.classList.remove('dragover');
            if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                setSelectedBackupFile(e.dataTransfer.files[0]);
            }
        });
    }

    if (btnRestoreBackup && restoreConfirmModal) {
        btnRestoreBackup.addEventListener('click', () => {
            if (!selectedBackupFile) return;
            if (modalBackupFileName) modalBackupFileName.textContent = selectedBackupFile.name;
            restoreConfirmModal.classList.add('active');
        });
    }

    if (btnCancelRestore && restoreConfirmModal) {
        btnCancelRestore.addEventListener('click', () => restoreConfirmModal.classList.remove('active'));
        restoreConfirmModal.addEventListener('click', (e) => {
            if (e.target === restoreConfirmModal) restoreConfirmModal.classList.remove('active');
        });
    }

    if (btnConfirmRestore) {
        btnConfirmRestore.addEventListener('click', async () => {
            if (!selectedBackupFile) return;
            const originalHtml = btnConfirmRestore.innerHTML;
            btnConfirmRestore.disabled = true;
            btnCancelRestore.disabled = true;
            btnConfirmRestore.innerHTML = `<i data-lucide="loader-2" width="15" class="spin"></i> Restoring...`;
            if (typeof lucide !== 'undefined') lucide.createIcons({ root: btnConfirmRestore });

            try {
                const formData = new FormData();
                formData.append('file', selectedBackupFile);

                const res = await fetch(`${BACKUP_API_BASE}/restore`, {
                    method: 'POST',
                    headers: { "Authorization": `Bearer ${ispToken}` },
                    body: formData
                });
                if (checkAuthError(res)) return;

                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.detail || "Restore failed.");

                restoreConfirmModal.classList.remove('active');
                setSelectedBackupFile(null);
                showToast(data.message || "Backup restored successfully.", "success");
                loadSettings();
            } catch (err) {
                showToast(err.message || "Failed to restore backup.", "error");
            } finally {
                btnConfirmRestore.disabled = false;
                btnCancelRestore.disabled = false;
                btnConfirmRestore.innerHTML = originalHtml;
                if (typeof lucide !== 'undefined') lucide.createIcons({ root: btnConfirmRestore });
            }
        });
    }

    // --- TELEGRAM OPS ALERTS ---
    const TELEGRAM_API_BASE = 'https://api.ispconnect.co.ke/api/admin/telegram';
    const telegramNavPill = document.getElementById('telegramNavPill');
    const tgStatusCard = document.getElementById('tgStatusCard');
    const tgStatusBadge = document.getElementById('tgStatusBadge');
    const tgStatusTitle = document.getElementById('tgStatusTitle');
    const tgStatusSub = document.getElementById('tgStatusSub');
    const btnConnectTelegram = document.getElementById('btnConnectTelegram');
    const btnTestTelegram = document.getElementById('btnTestTelegram');
    const btnDisconnectTelegram = document.getElementById('btnDisconnectTelegram');
    const tgNotifyOffline = document.getElementById('tgNotifyOffline');
    const tgNotifyOnline = document.getElementById('tgNotifyOnline');
    const tgNotifyDaily = document.getElementById('tgNotifyDaily');
    const formTelegram = document.getElementById('formTelegram');
    let tgPollTimer = null;

    function renderTelegramStatus(data) {
        const isConnected = Boolean(data && data.connected);
        const botHandle = `@${(data && data.bot_username) || 'ISPConnectAlertsBot'}`;

        if (telegramNavPill) {
            telegramNavPill.textContent = isConnected ? 'ON' : 'OFF';
            telegramNavPill.classList.toggle('connected', isConnected);
        }
        if (tgStatusCard) tgStatusCard.classList.toggle('connected', isConnected);
        if (tgStatusBadge) {
            tgStatusBadge.textContent = isConnected ? 'Connected' : 'Not Connected';
            tgStatusBadge.classList.toggle('connected', isConnected);
        }
        if (tgStatusTitle) {
            tgStatusTitle.textContent = isConnected
                ? `${botHandle}${data.chat_title ? ' — ' + data.chat_title : ''}`
                : botHandle;
        }
        if (tgStatusSub) {
            tgStatusSub.textContent = isConnected
                ? 'Active. Router outage alerts & midnight summaries are routed to Telegram at KES 0.'
                : 'Click Connect Telegram and tap Start in the bot to link your workspace.';
        }
        if (btnConnectTelegram) btnConnectTelegram.style.display = isConnected ? 'none' : 'inline-flex';
        if (btnTestTelegram) btnTestTelegram.style.display = isConnected ? 'inline-flex' : 'none';
        if (btnDisconnectTelegram) btnDisconnectTelegram.style.display = isConnected ? 'inline-flex' : 'none';

        if (tgNotifyOffline && data) tgNotifyOffline.checked = data.notify_offline !== false;
        if (tgNotifyOnline && data) tgNotifyOnline.checked = data.notify_online !== false;
        if (tgNotifyDaily && data) tgNotifyDaily.checked = data.notify_daily !== false;
    }

    async function loadTelegramStatus() {
        try {
            const res = await fetch(`${TELEGRAM_API_BASE}/status`, {
                headers: { "Authorization": `Bearer ${ispToken}` }
            });
            if (checkAuthError(res)) return false;
            if (!res.ok) return false;
            const data = await res.json();
            renderTelegramStatus(data);
            return Boolean(data.connected);
        } catch (err) {
            console.error("Failed to load Telegram status", err);
            return false;
        }
    }

    if (btnConnectTelegram) {
        btnConnectTelegram.addEventListener('click', async () => {
            const origHtml = btnConnectTelegram.innerHTML;
            btnConnectTelegram.disabled = true;
            btnConnectTelegram.innerHTML = `<i data-lucide="loader-2" width="15" class="spin"></i> Generating Link...`;
            if (typeof lucide !== 'undefined') lucide.createIcons({ root: btnConnectTelegram });

            try {
                const res = await fetch(`${TELEGRAM_API_BASE}/link-token`, {
                    method: 'POST',
                    headers: { "Authorization": `Bearer ${ispToken}` }
                });
                if (checkAuthError(res)) return;
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || "Could not generate Telegram link.");

                window.open(data.link_url, '_blank', 'noopener');
                showToast("Telegram opened! Tap Start in the bot to finish linking.", "success");

                if (tgPollTimer) clearInterval(tgPollTimer);
                let tries = 0;
                tgPollTimer = setInterval(async () => {
                    tries++;
                    const linked = await loadTelegramStatus();
                    if (linked) {
                        clearInterval(tgPollTimer);
                        tgPollTimer = null;
                        showToast("Telegram connected successfully!", "success");
                    } else if (tries >= 30) {
                        clearInterval(tgPollTimer);
                        tgPollTimer = null;
                    }
                }, 3000);
            } catch (err) {
                showToast(err.message || "Failed to start Telegram connection.", "error");
            } finally {
                btnConnectTelegram.disabled = false;
                btnConnectTelegram.innerHTML = origHtml;
                if (typeof lucide !== 'undefined') lucide.createIcons({ root: btnConnectTelegram });
            }
        });
    }

    if (btnTestTelegram) {
        btnTestTelegram.addEventListener('click', async () => {
            const origHtml = btnTestTelegram.innerHTML;
            btnTestTelegram.disabled = true;
            btnTestTelegram.innerHTML = `<i data-lucide="loader-2" width="15" class="spin"></i> Sending...`;
            if (typeof lucide !== 'undefined') lucide.createIcons({ root: btnTestTelegram });

            try {
                const res = await fetch(`${TELEGRAM_API_BASE}/test`, {
                    method: 'POST',
                    headers: { "Authorization": `Bearer ${ispToken}` }
                });
                if (checkAuthError(res)) return;
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || "Test alert failed.");
                showToast(data.message || "Test alert sent!", "success");
            } catch (err) {
                showToast(err.message || "Failed to send test alert.", "error");
                loadTelegramStatus();
            } finally {
                btnTestTelegram.disabled = false;
                btnTestTelegram.innerHTML = origHtml;
                if (typeof lucide !== 'undefined') lucide.createIcons({ root: btnTestTelegram });
            }
        });
    }

    if (btnDisconnectTelegram) {
        btnDisconnectTelegram.addEventListener('click', async () => {
            const origHtml = btnDisconnectTelegram.innerHTML;
            btnDisconnectTelegram.disabled = true;
            btnDisconnectTelegram.innerHTML = `<i data-lucide="loader-2" width="15" class="spin"></i> Disconnecting...`;
            if (typeof lucide !== 'undefined') lucide.createIcons({ root: btnDisconnectTelegram });

            try {
                const res = await fetch(`${TELEGRAM_API_BASE}/disconnect`, {
                    method: 'POST',
                    headers: { "Authorization": `Bearer ${ispToken}` }
                });
                if (checkAuthError(res)) return;
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || "Disconnect failed.");
                showToast(data.message || "Telegram disconnected.", "success");
                loadTelegramStatus();
            } catch (err) {
                showToast(err.message || "Failed to disconnect Telegram.", "error");
            } finally {
                btnDisconnectTelegram.disabled = false;
                btnDisconnectTelegram.innerHTML = origHtml;
                if (typeof lucide !== 'undefined') lucide.createIcons({ root: btnDisconnectTelegram });
            }
        });
    }

    if (formTelegram) {
        formTelegram.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = document.getElementById('btnSaveTelegram');
            const origHtml = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = `<i data-lucide="loader-2" width="16" class="spin"></i> Saving...`;
            if (typeof lucide !== 'undefined') lucide.createIcons({ root: btn });

            try {
                const res = await fetch(`${TELEGRAM_API_BASE}/preferences`, {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${ispToken}`
                    },
                    body: JSON.stringify({
                        notify_offline: Boolean(tgNotifyOffline.checked),
                        notify_online: Boolean(tgNotifyOnline.checked),
                        notify_daily: Boolean(tgNotifyDaily.checked)
                    })
                });
                if (checkAuthError(res)) return;
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || "Failed to save preferences.");
                showToast(data.message || "Telegram alert preferences saved.", "success");
            } catch (err) {
                showToast(err.message || "Failed to save preferences.", "error");
            } finally {
                btn.disabled = false;
                btn.innerHTML = origHtml;
                if (typeof lucide !== 'undefined') lucide.createIcons({ root: btn });
            }
        });
    }

    // --- WHATSAPP SELF-SERVICE BOT ---
    const WHATSAPP_API_BASE = 'https://api.ispconnect.co.ke/api/admin/whatsapp';
    const waNavPill = document.getElementById('waNavPill');
    const waStatusCard = document.getElementById('waStatusCard');
    const waStatusBadge = document.getElementById('waStatusBadge');
    const waStatusTitle = document.getElementById('waStatusTitle');
    const waStatusSub = document.getElementById('waStatusSub');
    const btnConnectWa = document.getElementById('btnConnectWa');
    const btnDisconnectWa = document.getElementById('btnDisconnectWa');
    const waQrCard = document.getElementById('waQrCard');
    const waQrImg = document.getElementById('waQrImg');
    const waQrLoading = document.getElementById('waQrLoading');
    const waWarmupMeta = document.getElementById('waWarmupMeta');
    const formWhatsapp = document.getElementById('formWhatsapp');
    const waBotEnabled = document.getElementById('waBotEnabled');
    const waAutoExpiry = document.getElementById('waAutoExpiry');
    const waSendReceipts = document.getElementById('waSendReceipts');
    const waTestBox = document.getElementById('waTestBox');
    const waTestPhone = document.getElementById('waTestPhone');
    const btnTestWa = document.getElementById('btnTestWa');
    let waPollTimer = null;

    function stopWaPolling() {
        if (waPollTimer) {
            clearInterval(waPollTimer);
            waPollTimer = null;
        }
    }

    function showWaQr(qrDataUri) {
        if (!waQrCard) return;
        waQrCard.classList.add('visible');
        if (qrDataUri && waQrImg && waQrLoading) {
            waQrImg.src = qrDataUri;
            waQrImg.style.display = 'block';
            waQrLoading.style.display = 'none';
        } else if (waQrImg && waQrLoading) {
            waQrImg.style.display = 'none';
            waQrLoading.style.display = 'flex';
        }
    }

    function hideWaQr() {
        if (waQrCard) waQrCard.classList.remove('visible');
        if (waQrImg) {
            waQrImg.src = '';
            waQrImg.style.display = 'none';
        }
        if (waQrLoading) waQrLoading.style.display = 'flex';
    }

    function renderWhatsappStatus(data, syncPrefs = true) {
        const status = String((data && data.status) || 'DISCONNECTED').toUpperCase();
        const isConnected = Boolean(data && data.connected) || status === 'WORKING';
        const isPendingQr = status === 'SCAN_QR_CODE' || status === 'STARTING';
        const phoneNum = (data && data.phone_number) ? `+${String(data.phone_number).replace(/^\+/, '')}` : '';

        if (waNavPill) {
            waNavPill.textContent = isConnected ? 'ON' : 'OFF';
            waNavPill.classList.toggle('connected', isConnected);
        }
        if (waStatusCard) waStatusCard.classList.toggle('connected', isConnected);
        if (waStatusBadge) {
            if (isConnected) waStatusBadge.textContent = 'Connected';
            else if (isPendingQr) waStatusBadge.textContent = 'Waiting for QR Scan';
            else waStatusBadge.textContent = 'Not Connected';
            waStatusBadge.classList.toggle('connected', isConnected);
        }
        if (waStatusTitle) {
            waStatusTitle.textContent = isConnected && phoneNum
                ? `Business WhatsApp (${phoneNum})`
                : 'Business WhatsApp';
        }
        if (waStatusSub) {
            if (isConnected) {
                waStatusSub.textContent = 'Active. RENEW bot, expiry reminders & M-Pesa receipts are running at KES 0.';
            } else if (isPendingQr) {
                waStatusSub.textContent = 'Scan the QR code below using WhatsApp → Linked Devices.';
            } else {
                waStatusSub.textContent = 'Click Connect WhatsApp and scan the QR code with your business phone to link.';
            }
        }

        if (btnConnectWa) btnConnectWa.style.display = isConnected ? 'none' : 'inline-flex';
        if (btnDisconnectWa) btnDisconnectWa.style.display = (isConnected || isPendingQr) ? 'inline-flex' : 'none';
        if (waTestBox) waTestBox.classList.toggle('visible', isConnected);

        if (isConnected) {
            hideWaQr();
        } else if (isPendingQr) {
            showWaQr(data && data.qr_code ? data.qr_code : null);
        } else {
            hideWaQr();
        }

        if (waWarmupMeta && data) {
            const sent = Number(data.daily_sent_count || 0);
            const limit = Number(data.warmup_limit || 25);
            waWarmupMeta.textContent = isConnected
                ? `Today's automated expiry alerts: ${sent} / ${limit} daily warm-up limit.`
                : '';
        }

        if (syncPrefs && data) {
            if (waBotEnabled) waBotEnabled.checked = data.bot_enabled !== false;
            if (waAutoExpiry) waAutoExpiry.checked = data.auto_expiry_alerts !== false;
            if (waSendReceipts) waSendReceipts.checked = data.send_receipts !== false;
        }
    }

    async function loadWhatsappStatus(syncPrefs = true) {
        try {
            const res = await fetch(`${WHATSAPP_API_BASE}/status`, {
                headers: { "Authorization": `Bearer ${ispToken}` }
            });
            if (checkAuthError(res)) return null;
            if (!res.ok) return null;
            const data = await res.json();
            renderWhatsappStatus(data, syncPrefs);
            return data;
        } catch (err) {
            console.error("Failed to load WhatsApp status", err);
            return null;
        }
    }

    function startWaPolling() {
        stopWaPolling();
        let tries = 0;
        waPollTimer = setInterval(async () => {
            tries++;
            const data = await loadWhatsappStatus(false);
            if (data && (data.connected || String(data.status).toUpperCase() === 'WORKING')) {
                stopWaPolling();
                showToast("WhatsApp connected successfully!", "success");
            } else if (tries >= 45) {
                stopWaPolling();
                showToast("QR code session timed out. Click Connect WhatsApp to generate a fresh QR.", "error");
            }
        }, 3000);
    }

    if (btnConnectWa) {
        btnConnectWa.addEventListener('click', async () => {
            const origHtml = btnConnectWa.innerHTML;
            btnConnectWa.disabled = true;
            btnConnectWa.innerHTML = `<i data-lucide="loader-2" width="15" class="spin"></i> Starting...`;
            if (typeof lucide !== 'undefined') lucide.createIcons({ root: btnConnectWa });

            try {
                showWaQr(null);
                const res = await fetch(`${WHATSAPP_API_BASE}/connect`, {
                    method: 'POST',
                    headers: { "Authorization": `Bearer ${ispToken}` }
                });
                if (checkAuthError(res)) return;
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || "Could not start WhatsApp session.");

                if (data.qr_code) {
                    showWaQr(data.qr_code);
                }
                if (btnDisconnectWa) btnDisconnectWa.style.display = 'inline-flex';
                showToast(data.message || "Scan the QR code with WhatsApp → Linked Devices.", "success");
                startWaPolling();
            } catch (err) {
                hideWaQr();
                showToast(err.message || "Failed to start WhatsApp connection.", "error");
            } finally {
                btnConnectWa.disabled = false;
                btnConnectWa.innerHTML = origHtml;
                if (typeof lucide !== 'undefined') lucide.createIcons({ root: btnConnectWa });
            }
        });
    }

    if (btnDisconnectWa) {
        btnDisconnectWa.addEventListener('click', async () => {
            const origHtml = btnDisconnectWa.innerHTML;
            btnDisconnectWa.disabled = true;
            btnDisconnectWa.innerHTML = `<i data-lucide="loader-2" width="15" class="spin"></i> Disconnecting...`;
            if (typeof lucide !== 'undefined') lucide.createIcons({ root: btnDisconnectWa });

            stopWaPolling();
            try {
                const res = await fetch(`${WHATSAPP_API_BASE}/disconnect`, {
                    method: 'POST',
                    headers: { "Authorization": `Bearer ${ispToken}` }
                });
                if (checkAuthError(res)) return;
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || "Disconnect failed.");
                hideWaQr();
                showToast(data.message || "WhatsApp disconnected.", "success");
                loadWhatsappStatus(true);
            } catch (err) {
                showToast(err.message || "Failed to disconnect WhatsApp.", "error");
            } finally {
                btnDisconnectWa.disabled = false;
                btnDisconnectWa.innerHTML = origHtml;
                if (typeof lucide !== 'undefined') lucide.createIcons({ root: btnDisconnectWa });
            }
        });
    }

    if (formWhatsapp) {
        formWhatsapp.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = document.getElementById('btnSaveWhatsapp');
            const origHtml = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = `<i data-lucide="loader-2" width="16" class="spin"></i> Saving...`;
            if (typeof lucide !== 'undefined') lucide.createIcons({ root: btn });

            try {
                const res = await fetch(`${WHATSAPP_API_BASE}/preferences`, {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${ispToken}`
                    },
                    body: JSON.stringify({
                        bot_enabled: Boolean(waBotEnabled.checked),
                        auto_expiry_alerts: Boolean(waAutoExpiry.checked),
                        send_receipts: Boolean(waSendReceipts.checked)
                    })
                });
                if (checkAuthError(res)) return;
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || "Failed to save WhatsApp preferences.");
                showToast(data.message || "WhatsApp bot preferences saved.", "success");
            } catch (err) {
                showToast(err.message || "Failed to save WhatsApp preferences.", "error");
            } finally {
                btn.disabled = false;
                btn.innerHTML = origHtml;
                if (typeof lucide !== 'undefined') lucide.createIcons({ root: btn });
            }
        });
    }

    if (btnTestWa) {
        btnTestWa.addEventListener('click', async () => {
            const origHtml = btnTestWa.innerHTML;
            btnTestWa.disabled = true;
            btnTestWa.innerHTML = `<i data-lucide="loader-2" width="15" class="spin"></i> Sending...`;
            if (typeof lucide !== 'undefined') lucide.createIcons({ root: btnTestWa });

            try {
                const phoneVal = (waTestPhone?.value || '').trim();
                const res = await fetch(`${WHATSAPP_API_BASE}/test`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${ispToken}`
                    },
                    body: JSON.stringify({ phone: phoneVal || null })
                });
                if (checkAuthError(res)) return;
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || "Failed to send test WhatsApp message.");
                showToast(data.message || "Test WhatsApp message sent!", "success");
            } catch (err) {
                showToast(err.message || "Failed to send test WhatsApp message.", "error");
            } finally {
                btnTestWa.disabled = false;
                btnTestWa.innerHTML = origHtml;
                if (typeof lucide !== 'undefined') lucide.createIcons({ root: btnTestWa });
            }
        });
    }

    loadTelegramStatus();
    loadWhatsappStatus(true).then((data) => {
        const st = String((data && data.status) || '').toUpperCase();
        if (st === 'SCAN_QR_CODE' || st === 'STARTING') {
            startWaPolling();
        }
    });
    loadSettings();
});
