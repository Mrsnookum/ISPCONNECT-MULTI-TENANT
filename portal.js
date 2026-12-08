document.addEventListener("DOMContentLoaded", () => {
    const API_BASE = 'https://api.ispconnect.co.ke/api/portal';
    let selectedPackageId = null;
    let selectedPackagePrice = null;
    let isFestiveActive = false;
    let toastTimer = null;

    // --- MULTI-TENANT ROUTING: Grab the specific ISP identifier ---
    const urlParams = new URLSearchParams(window.location.search);
    const tenantId = urlParams.get('tenant_id');
    const routerId = (urlParams.get('router_id') || '').trim();
    const routerIdentity = (urlParams.get('router_identity') || '').trim();
    const isPreview = urlParams.get('preview') === '1';
    const hasRouterLoginUrl = Boolean(urlParams.get('login_url'));

    if (isPreview) {
        const previewBanner = document.getElementById('previewBanner');
        if (previewBanner) previewBanner.classList.add('visible');
    }

    if (!tenantId) {
        showToast("Configuration Error: Missing ISP ID. Please connect through the official hotspot network.");
        document.getElementById('btnPay').disabled = true;
        document.getElementById('btnConnect').disabled = true;
        return;
    }

    const STORAGE_VOUCHER_KEY = `isp_voucher_${tenantId}`;
    const AUTO_CONNECT_GUARD_KEY = `isp_autoconnect_ts_${tenantId}`;
    const CACHE_SETTINGS_KEY = `isp_cache_settings_${tenantId}`;
    const CACHE_PKGS_KEY = `isp_cache_pkgs_${tenantId}_${routerId || routerIdentity || 'default'}`;

    function getCleanMac() {
        const raw = urlParams.get('mac') || (window.mTikData ? window.mTikData.mac : "") || "";
        const cleaned = raw.trim();
        return (!cleaned || cleaned.includes('$(')) ? "" : cleaned;
    }

    // Grab the router's local IP destination and add Google Redirect
    let routerLoginUrl = urlParams.get('login_url') || "http://10.0.0.1/login";
    if (routerLoginUrl.includes('?')) {
        routerLoginUrl += '&dst=https://google.com';
    } else {
        routerLoginUrl += '?dst=https://google.com';
    }

    const loginForm = document.getElementById('mtik-login-form');
    if (loginForm) {
        loginForm.action = routerLoginUrl;
    }

    const packagesContainer = document.getElementById('packagesContainer');
    const phoneInput = document.getElementById('phoneInput');
    const voucherInput = document.getElementById('voucherInput');
    const btnPay = document.getElementById('btnPay');
    const btnConnect = document.getElementById('btnConnect');
    const closeMpesaModal = document.getElementById('closeMpesaModal');
    const modalPkgName = document.getElementById('modalPkgName');
    const modalPkgPrice = document.getElementById('modalPkgPrice');

    function setModalCloseLocked(locked) {
        if (!closeMpesaModal) return;
        closeMpesaModal.disabled = locked;
        closeMpesaModal.style.opacity = locked ? '0.4' : '';
        closeMpesaModal.style.pointerEvents = locked ? 'none' : '';
    }

    if (phoneInput) {
        phoneInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !btnPay.disabled) {
                e.preventDefault();
                btnPay.click();
            }
        });
    }

    function showToast(msg, options = {}) {
        const toast = document.getElementById('toastMsg');
        const isSuccess = Boolean(options.success || options.celebrate);
        const iconSvg = isSuccess
            ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;"><circle cx="12" cy="12" r="11" fill="#10B981"/><path d="m8 12.2 2.6 2.6 5.4-5.6" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`
            : `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`;
        toast.classList.toggle('festive-celebrate', Boolean(options.celebrate));
        toast.innerHTML = `${iconSvg}<span>${msg}</span>`;
        toast.classList.add('show');
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            toast.classList.remove('show');
            toast.classList.remove('festive-celebrate');
        }, options.celebrate ? 5500 : 4000);
    }

    function applyTemplate(tpl) {
        const valid = ['classic', 'modern_grid', 'dark_cyber'];
        const chosen = valid.includes(tpl) ? tpl : 'classic';
        document.body.dataset.theme = chosen;
    }

    // --- AUTO-CONNECT ACTIVE DEVICES (MAC + SAVED VOUCHER) ---
    async function attemptAutoConnect() {
        if (isPreview) return false;

        // Prevent rapid redirect loops if router bounces back
        try {
            const lastAttempt = parseInt(sessionStorage.getItem(AUTO_CONNECT_GUARD_KEY) || "0", 10);
            if (lastAttempt && (Date.now() - lastAttempt) < 15000) return false;
        } catch (e) {}

        const mac = getCleanMac();
        let savedVoucher = "";
        try {
            savedVoucher = (localStorage.getItem(STORAGE_VOUCHER_KEY) || "").trim().toUpperCase();
        } catch (e) {}

        if (!mac && !savedVoucher) return false;

        try {
            const params = new URLSearchParams({ tenant_id: tenantId });
            if (mac) params.set('mac', mac);
            if (savedVoucher) params.set('voucher', savedVoucher);

            const res = await fetch(`${API_BASE}/auto-connect?${params.toString()}`);
            if (!res.ok) return false;

            const data = await res.json();
            if (data.status === "active" && data.username) {
                try {
                    localStorage.setItem(STORAGE_VOUCHER_KEY, data.username);
                    sessionStorage.setItem(AUTO_CONNECT_GUARD_KEY, String(Date.now()));
                } catch (e) {}

                showToast("Active plan detected! Reconnecting you automatically...");
                const user = encodeURIComponent(data.username);
                const pass = encodeURIComponent(data.password || data.username);
                setTimeout(() => {
                    window.location.href = `${routerLoginUrl}&username=${user}&password=${pass}`;
                }, 300);
                return true;
            }
        } catch (err) {
            console.error("Auto-connect check failed:", err);
        }
        return false;
    }

    // --- DYNAMIC BRANDING ENGINE (Tenant Specific) ---
    function applyPortalBranding(config) {
        if (!config) return false;
        const supportPhone = (config.support_phone || config.phone || "").trim();

        // 0. Hard Suspension Check
        if (config.suspended) {
            const supportHtml = supportPhone
                ? `<p style="margin:14px 0 0;font-size:0.86rem;color:#CBD5E1;">Support: <a href="tel:${supportPhone.replace(/[^+\d]/g, '')}" style="color:#38BDF8;font-weight:700;text-decoration:none;">${supportPhone}</a></p>`
                : '';
            document.body.innerHTML = `
                <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0F172A;color:#fff;font-family:-apple-system,BlinkMacSystemFont,sans-serif;padding:24px;text-align:center;">
                    <div style="max-width:380px;background:#1E293B;padding:32px 24px;border-radius:16px;border:1px solid #334155;">
                        <div style="font-size:40px;margin-bottom:12px;">&#9888;&#65039;</div>
                        <h2 style="margin:0 0 10px;font-size:1.25rem;">Hotspot Temporarily Unavailable</h2>
                        <p style="margin:0;font-size:0.88rem;color:#94A3B8;line-height:1.5;">
                            This Wi-Fi service is currently suspended. Please contact your network provider for assistance.
                        </p>
                        ${supportHtml}
                    </div>
                </div>
            `;
            return true;
        }

        // 0.5 Apply Captive Portal Template (URL preview param overrides saved template)
        const previewTemplate = isPreview ? urlParams.get('template') : null;
        applyTemplate(previewTemplate || config.portal_template || 'classic');

        // 0.75 Apply Festive Season Layer (if active or previewed)
        const previewFestive = isPreview && urlParams.get('festive') === '1';
        isFestiveActive = previewFestive || Boolean(config.festive_active);
        const festiveBannerBar = document.getElementById('festiveBannerBar');

        if (isFestiveActive) {
            const fTheme = (isPreview && urlParams.get('festive_theme')) || config.festive_theme || 'christmas';
            const fBanner = (isPreview && urlParams.get('festive_banner')) || config.festive_banner || '🎄 HOLIDAY SPECIAL: Festive Wi-Fi Deals & Bonus Hours! 🎁';
            document.body.dataset.festive = fTheme;
            if (festiveBannerBar) {
                festiveBannerBar.textContent = fBanner;
                festiveBannerBar.classList.add('visible');
            }
        } else {
            delete document.body.dataset.festive;
            if (festiveBannerBar) festiveBannerBar.classList.remove('visible');
        }

        // 1. Theme Colors (URL preview params override saved colors)
        const primaryColor = (isPreview && urlParams.get('primary')) || config.brand_primary;
        const secondaryColor = (isPreview && urlParams.get('secondary')) || config.brand_secondary;

        if (primaryColor) {
            document.documentElement.style.setProperty('--primary', primaryColor);
            document.documentElement.style.setProperty('--primary-dark', primaryColor);
        }
        if (secondaryColor) {
            document.documentElement.style.setProperty('--secondary', secondaryColor);
        }
        const leftPanel = document.getElementById('portalLeftPanel');
        if (leftPanel && (primaryColor || secondaryColor) && !isFestiveActive) {
            leftPanel.style.background = `linear-gradient(90deg, ${primaryColor || '#00B37E'} 0%, ${secondaryColor || '#007BFF'} 100%)`;
        }

        // 2. Custom Background Image
        if (config.brand_bg && !isFestiveActive) {
            document.body.style.backgroundImage = `url('${config.brand_bg}')`;
            document.body.style.backgroundSize = 'cover';
            document.body.style.backgroundPosition = 'center';
            document.body.style.backgroundAttachment = 'fixed';
        }

        // 3. Custom Logo & ISP Name (White-Labeled)
        const brandLogoEl = document.getElementById('portalBrandLogo');
        const heroWifiBadge = document.getElementById('heroWifiBadge');
        if (config.brand_logo && brandLogoEl) {
            brandLogoEl.src = config.brand_logo;
            brandLogoEl.style.display = 'block';
            if (heroWifiBadge) heroWifiBadge.style.display = 'none';
        }

        if (config.isp_name) {
            document.title = `Connect | ${config.isp_name} Wi-Fi`;
            const welcomeTitleEl = document.getElementById('portalWelcomeTitle');
            if (welcomeTitleEl) {
                welcomeTitleEl.textContent = `Welcome to ${config.isp_name} Wi-Fi`;
            }
        }

        // 4. Custom Welcome Message
        const welcomeText = (isPreview && urlParams.get('welcome')) || config.brand_welcome;
        if (welcomeText) {
            const welcomeMsg = document.getElementById('portalWelcome');
            if (welcomeMsg) welcomeMsg.textContent = welcomeText;
        }

        // 5. Saved ISP Support Phone
        if (supportPhone) {
            const supportBox = document.getElementById('portalSupportBox');
            const supportLink = document.getElementById('portalSupportLink');
            const supportPhoneEl = document.getElementById('portalSupportPhone');
            if (supportPhoneEl) supportPhoneEl.textContent = supportPhone;
            if (supportLink) supportLink.href = `tel:${supportPhone.replace(/[^+\d]/g, '')}`;
            if (supportBox) supportBox.classList.add('visible');
        }

        return false;
    }

    async function loadPortalBranding() {
        try {
            const res = await fetch(`${API_BASE}/settings?tenant_id=${tenantId}`);
            if (!res.ok) return false;

            const config = await res.json();
            if (!isPreview && !config.suspended) {
                try { localStorage.setItem(CACHE_SETTINGS_KEY, JSON.stringify(config)); } catch (e) {}
            }
            return applyPortalBranding(config);
        } catch (err) {
            console.error("Failed to load dynamic branding:", err);
            return false;
        }
    }

    function updatePayButtonLabel() {
        if (selectedPackagePrice !== null) {
            btnPay.textContent = `Pay KES ${selectedPackagePrice} with M-Pesa`;
        } else {
            btnPay.textContent = `Pay with M-Pesa`;
        }
    }

    function renderPackages(packages) {
        if (!packagesContainer) return;

        if (!packages || packages.length === 0) {
            packagesContainer.innerHTML = `<div style="grid-column: 1/-1; text-align: center; color: #EF4444; font-size: 0.85rem; padding: 20px;">No active plans available for this network right now.</div>`;
            return;
        }

        packagesContainer.innerHTML = packages.map(p => {
            const isPop = Boolean(p.is_popular);
            const bonusMins = Number(p.bonus_minutes || 0);
            const rawPromoBadge = (p.promo_badge || '').replace(/[<>"']/g, '').trim();
            const promoLabel = rawPromoBadge || (bonusMins > 0 ? `+${bonusMins} Mins Bonus` : '');

            let badgeHtml = '';
            if (isPop) {
                badgeHtml = `<span class="popular-badge">&#9733; Most Popular</span>`;
            } else if (promoLabel) {
                badgeHtml = `<span class="promo-pill">${promoLabel}</span>`;
            }

            const hasPromoPrice = Boolean(p.has_promo_price && p.original_price && Number(p.original_price) > Number(p.price));
            const oldPriceHtml = hasPromoPrice ? `<span class="pkg-old-price">KES ${p.original_price}</span>` : '';

            return `
                <div class="pkg-btn ${isPop ? 'popular' : ''} ${badgeHtml ? 'has-badge' : ''}" data-id="${p.id}" data-price="${p.price}" data-display-price="KES ${p.price}">
                    ${badgeHtml}
                    <div class="pkg-price-wrap">
                        <div class="pkg-price">KES ${p.price}</div>
                        ${oldPriceHtml}
                    </div>
                    <div class="pkg-name">${p.name}</div>
                </div>
            `;
        }).join('');

        const allBtns = packagesContainer.querySelectorAll('.pkg-btn');
        allBtns.forEach(btn => {
            btn.addEventListener('click', function() {
                allBtns.forEach(b => b.classList.remove('selected'));
                this.classList.add('selected');
                selectedPackageId = this.getAttribute('data-id');
                selectedPackagePrice = this.getAttribute('data-price');
                const nameEl = this.querySelector('.pkg-name');
                if (modalPkgName) modalPkgName.textContent = nameEl ? nameEl.textContent.trim() : 'Wi-Fi Plan';
                if (modalPkgPrice) modalPkgPrice.textContent = `KES ${selectedPackagePrice}`;
                updatePayButtonLabel();
            });
        });

        // Pre-select the Most Popular package on load if one is set
        const popularBtn = packagesContainer.querySelector('.pkg-btn.popular');
        if (popularBtn) {
            popularBtn.classList.add('selected');
            selectedPackageId = popularBtn.getAttribute('data-id');
            selectedPackagePrice = popularBtn.getAttribute('data-price');
            updatePayButtonLabel();
        }
    }

    // --- FETCH PACKAGES (Tenant + Optional Router Specific) ---
    async function loadPackages(hadCachedRender = false) {
        try {
            const pkgParams = new URLSearchParams({ tenant_id: tenantId });
            if (routerId) pkgParams.set('router_id', routerId);
            if (routerIdentity) pkgParams.set('router_identity', routerIdentity);

            const res = await fetch(`${API_BASE}/packages?${pkgParams.toString()}`);
            if (!res.ok) throw new Error("Failed to load packages");

            const packages = await res.json();
            if (!isPreview) {
                try { localStorage.setItem(CACHE_PKGS_KEY, JSON.stringify(packages)); } catch (e) {}
            }
            renderPackages(packages);
        } catch (err) {
            console.error("Error loading packages:", err);
            if (!hadCachedRender) {
                packagesContainer.innerHTML = `<div style="grid-column: 1/-1; text-align: center; color: #EF4444; font-size: 0.85rem; padding: 20px;">Could not connect to database.</div>`;
            }
        }
    }

    btnPay.addEventListener('click', async () => {
        const phone = phoneInput.value.trim();

        if (!selectedPackageId) return showToast("Please select a package first!");
        if (!phone || phone.length < 10) return showToast("Please enter a valid phone number.");

        const originalText = btnPay.innerHTML;
        btnPay.innerHTML = `Initiating Payment...`;
        btnPay.disabled = true;
        setModalCloseLocked(true);

        try {
            const routerMac = getCleanMac();
            const routerIp = urlParams.get('routerIp') || urlParams.get('ip') || (window.mTikData ? window.mTikData.ip : "");

            const res = await fetch(`${API_BASE}/pay`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    phone: phone,
                    package_id: selectedPackageId,
                    tenant_id: tenantId,
                    mac: routerMac,
                    ip: routerIp
                })
            });

            const data = await res.json();

            if (res.ok) {
                btnPay.innerHTML = `Verifying Payment...`;
                showToast("Check your phone! Enter your M-Pesa PIN to complete payment.");

                let attempts = 0;
                const maxAttempts = 20;

                const pollInterval = setInterval(async () => {
                    attempts++;
                    try {
                        const checkRes = await fetch(`${API_BASE}/verify/${phone}?tenant_id=${tenantId}`);
                        const checkData = await checkRes.json();

                        if (checkData.status === "success") {
                            clearInterval(pollInterval);
                            const autoVoucher = checkData.voucher;
                            const celebrate = Boolean(checkData.festive || isFestiveActive);

                            try { localStorage.setItem(STORAGE_VOUCHER_KEY, autoVoucher); } catch (e) {}

                            if (isPreview && !hasRouterLoginUrl) {
                                btnPay.innerHTML = originalText;
                                btnPay.disabled = false;
                                setModalCloseLocked(false);
                                showToast(
                                    celebrate
                                        ? `Payment Successful! Voucher ${autoVoucher} — Happy Holidays! 🎄 (Preview)`
                                        : `Payment received! Voucher ${autoVoucher} (Preview Mode)`,
                                    { celebrate, success: true }
                                );
                                return;
                            }

                            showToast(
                                celebrate
                                    ? `Payment Successful! Voucher ${autoVoucher} — Happy Holidays! 🎄`
                                    : "Payment received! Connecting you now...",
                                { celebrate, success: true }
                            );
                            setTimeout(() => {
                                window.location.href = `${routerLoginUrl}&username=${autoVoucher}&password=${autoVoucher}`;
                            }, celebrate ? 600 : 300);
                        } else if (attempts >= maxAttempts) {
                            clearInterval(pollInterval);
                            btnPay.innerHTML = originalText;
                            btnPay.disabled = false;
                            setModalCloseLocked(false);
                            showToast("Verification timeout. If you paid, try logging in with your phone number.");
                        }
                    } catch (err) {
                        console.error("Polling error", err);
                    }
                }, 3000);

            } else {
                throw new Error(data.detail || "Payment failed");
            }
        } catch (err) {
            showToast(`Error: ${err.message}`);
            btnPay.innerHTML = originalText;
            btnPay.disabled = false;
            setModalCloseLocked(false);
        }
    });

    btnConnect.addEventListener('click', async () => {
        const voucher = voucherInput.value.trim().toUpperCase();
        if (!voucher) return showToast("Please enter a voucher code or M-Pesa code.");

        const originalText = btnConnect.innerHTML;
        btnConnect.innerHTML = `Verifying Code...`;
        btnConnect.disabled = true;

        const routerMac = getCleanMac();

        try {
            const res = await fetch(`${API_BASE}/reconnect`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code: voucher, mac: routerMac, tenant_id: tenantId })
            });

            const data = await res.json();

            if (res.ok) {
                const autoVoucher = data.username || voucher;

                try { localStorage.setItem(STORAGE_VOUCHER_KEY, autoVoucher); } catch (e) {}

                if (isPreview && !hasRouterLoginUrl) {
                    btnConnect.innerHTML = originalText;
                    btnConnect.disabled = false;
                    showToast(
                        isFestiveActive
                            ? `Code ${autoVoucher} active — Happy Holidays! 🎄 (Preview)`
                            : `Code ${autoVoucher} is valid! (Preview Mode)`,
                        { celebrate: isFestiveActive, success: true }
                    );
                    return;
                }

                showToast(
                    isFestiveActive ? "Code accepted — Happy Holidays! 🎄 Connecting..." : "Code accepted! Connecting...",
                    { celebrate: isFestiveActive, success: true }
                );
                setTimeout(() => {
                    window.location.href = `${routerLoginUrl}&username=${autoVoucher}&password=${autoVoucher}`;
                }, 300);
            } else {
                throw new Error(data.detail || "Invalid code or used on another device");
            }
        } catch (err) {
            showToast(`Error: ${err.message}`);
            btnConnect.innerHTML = originalText;
            btnConnect.disabled = false;
        }
    });

    // --- 0ms INSTANT PAINT FROM CACHE (SKIPPED IN PREVIEW MODE) ---
    let hadCachedPkgs = false;
    if (!isPreview) {
        try {
            const cachedSettings = JSON.parse(localStorage.getItem(CACHE_SETTINGS_KEY) || "null");
            if (cachedSettings) applyPortalBranding(cachedSettings);
            const cachedPkgs = JSON.parse(localStorage.getItem(CACHE_PKGS_KEY) || "null");
            if (Array.isArray(cachedPkgs) && cachedPkgs.length > 0) {
                renderPackages(cachedPkgs);
                hadCachedPkgs = true;
            }
        } catch (e) {}
    }

    // --- FIRE ALL 3 IN PARALLEL (NO WATERFALL DELAY) ---
    loadPortalBranding();
    loadPackages(hadCachedPkgs);
    attemptAutoConnect();
});
