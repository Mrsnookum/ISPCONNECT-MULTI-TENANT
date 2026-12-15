document.addEventListener("DOMContentLoaded", () => {
    const API_BASE = 'https://api.ispconnect.co.ke/api/portal';
    let selectedPackageId = null;
    let selectedPackagePrice = null;
    let selectedPackageName = 'Wi-Fi Plan';
    let isFestiveActive = false;
    let toastTimer = null;

    // --- MANUAL M-PESA FALLBACK STATE ---
    let manualPayConfig = null;
    let portalSupportPhoneValue = '';
    let activeStkPollInterval = null;
    let activeManualPollInterval = null;
    let lastSubmittedMpesaCode = '';

    // --- CRISP INLINE SVG ICONS (ZERO EMOJIS, ZERO EXTERNAL ASSETS) ---
    const ICONS = {
        sparkles: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;" aria-hidden="true"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/></svg>`,
        gift: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;" aria-hidden="true"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/></svg>`,
        flame: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;" aria-hidden="true"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>`,
        tag: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;" aria-hidden="true"><path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z"/><path d="M7 7h.01"/></svg>`,
        star: `<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" style="flex-shrink:0;" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
        checkCircle: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#10B981"/><path d="m8 12.2 2.6 2.6 5.4-5.6" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
        info: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`,
        alert: `<svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="#F59E0B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin:0 auto 12px;display:block;" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`
    };

    function escapeHtml(str) {
        return String(str || '').replace(/[&<>"']/g, m => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[m]));
    }

    function stripEmojis(str) {
        return String(str || '')
            .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0E}\u{FE0F}\u{200D}]/gu, '')
            .replace(/\s{2,}/g, ' ')
            .trim();
    }

    function getPromoIconSvg(rawLabel, bonusMins) {
        const raw = String(rawLabel || '');
        const lower = raw.toLowerCase();
        if (bonusMins > 0 || lower.includes('bonus') || lower.includes('gift') || lower.includes('free') || raw.includes('🎁')) {
            return ICONS.gift;
        }
        if (lower.includes('save') || lower.includes('hot') || lower.includes('off') || raw.includes('🔥')) {
            return ICONS.flame;
        }
        if (lower.includes('holiday') || lower.includes('festive') || lower.includes('special') || lower.includes('deal')) {
            return ICONS.sparkles;
        }
        return ICONS.tag;
    }

    // --- MULTI-TENANT ROUTING: Grab the specific ISP identifier ---
    const urlParams = new URLSearchParams(window.location.search);
    const tenantId = urlParams.get('tenant_id');
    const routerId = (urlParams.get('router_id') || '').trim();
    const rawMtikIdent = (window.mTikData && window.mTikData.identity && !window.mTikData.identity.includes('$('))
        ? window.mTikData.identity.trim()
        : '';
    const routerIdentity = (urlParams.get('router_identity') || rawMtikIdent || '').trim();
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
    const CACHE_SETTINGS_KEY = `isp_cache_settings_${tenantId}_${routerIdentity || 'default'}`;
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
    const mpesaModalOverlay = document.getElementById('mpesaModalOverlay');
    const closeMpesaModal = document.getElementById('closeMpesaModal');
    const modalPkgName = document.getElementById('modalPkgName');
    const modalPkgPrice = document.getElementById('modalPkgPrice');

    // Manual Fallback Modal Elements
    const btnSwitchManual = document.getElementById('btnSwitchManual');
    const stkDelayBanner = document.getElementById('stkDelayBanner');
    const btnDelaySwitchManual = document.getElementById('btnDelaySwitchManual');
    const manualPayModalOverlay = document.getElementById('manualPayModalOverlay');
    const closeManualPayModal = document.getElementById('closeManualPayModal');
    const manualTriggerBanner = document.getElementById('manualTriggerBanner');
    const manualTriggerReason = document.getElementById('manualTriggerReason');
    const manualPkgName = document.getElementById('manualPkgName');
    const manualPkgPrice = document.getElementById('manualPkgPrice');
    const manualPayFormView = document.getElementById('manualPayFormView');
    const manualPayWaitView = document.getElementById('manualPayWaitView');
    const manualPayRejectedView = document.getElementById('manualPayRejectedView');
    const manualStep1Desc = document.getElementById('manualStep1Desc');
    const manualCopyNumberLabel = document.getElementById('manualCopyNumberLabel');
    const manualCopyNumberVal = document.getElementById('manualCopyNumberVal');
    const btnCopyManualNumber = document.getElementById('btnCopyManualNumber');
    const manualCopyAccountRow = document.getElementById('manualCopyAccountRow');
    const manualCopyAccountVal = document.getElementById('manualCopyAccountVal');
    const btnCopyManualAccount = document.getElementById('btnCopyManualAccount');
    const manualRecipientNote = document.getElementById('manualRecipientNote');
    const manualRecipientName = document.getElementById('manualRecipientName');
    const manualPhoneInput = document.getElementById('manualPhoneInput');
    const manualSmsInput = document.getElementById('manualSmsInput');
    const manualCodePreview = document.getElementById('manualCodePreview');
    const manualDetectedCode = document.getElementById('manualDetectedCode');
    const btnSubmitManualPay = document.getElementById('btnSubmitManualPay');
    const btnBackToStk = document.getElementById('btnBackToStk');
    const manualSubmittedCode = document.getElementById('manualSubmittedCode');
    const btnManualGoReconnect = document.getElementById('btnManualGoReconnect');
    const manualSupportCallBtn = document.getElementById('manualSupportCallBtn');
    const manualRejectReasonText = document.getElementById('manualRejectReasonText');
    const btnManualRetry = document.getElementById('btnManualRetry');

    function setModalCloseLocked(locked) {
        if (!closeMpesaModal) return;
        closeMpesaModal.disabled = locked;
        closeMpesaModal.style.opacity = locked ? '0.4' : '';
        closeMpesaModal.style.pointerEvents = locked ? 'none' : '';
    }

    function stopStkPoll() {
        if (activeStkPollInterval) {
            clearInterval(activeStkPollInterval);
            activeStkPollInterval = null;
        }
    }

    function stopManualPoll() {
        if (activeManualPollInterval) {
            clearInterval(activeManualPollInterval);
            activeManualPollInterval = null;
        }
    }

    function extractMpesaCodeClient(rawText) {
        const text = String(rawText || '').trim();
        if (!text) return '';
        const confirmedMatch = text.match(/\b([A-Za-z][A-Za-z0-9]{9})\b(?=\s+confirmed\b)/i);
        if (confirmedMatch) return confirmedMatch[1].toUpperCase();
        const matches = text.match(/\b[A-Za-z][A-Za-z0-9]{9}\b/g) || [];
        for (const cand of matches) {
            if (/\d/.test(cand)) return cand.toUpperCase();
        }
        return '';
    }

    function copyTextWithFallback(text, btnEl) {
        if (!text) return;
        const markCopied = () => {
            if (!btnEl) return;
            const origHtml = btnEl.innerHTML;
            btnEl.classList.add('copied');
            btnEl.innerHTML = `<span>Copied!</span>`;
            setTimeout(() => {
                btnEl.classList.remove('copied');
                btnEl.innerHTML = origHtml;
            }, 1600);
        };

        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(markCopied).catch(() => {
                fallbackCopy(text, markCopied);
            });
        } else {
            fallbackCopy(text, markCopied);
        }
    }

    function fallbackCopy(text, onDone) {
        try {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
            if (onDone) onDone();
        } catch (e) {
            showToast(`Copy: ${text}`);
        }
    }

    function showManualView(view) {
        if (manualPayFormView) manualPayFormView.style.display = view === 'form' ? 'block' : 'none';
        if (manualPayWaitView) manualPayWaitView.classList.toggle('visible', view === 'wait');
        if (manualPayRejectedView) manualPayRejectedView.classList.toggle('visible', view === 'rejected');
    }

    function populateManualInstructions() {
        if (!manualPayConfig) return;
        const method = String(manualPayConfig.method || 'till').toLowerCase();
        const priceLabel = selectedPackagePrice !== null ? `KES ${selectedPackagePrice}` : 'the exact plan amount';

        const methodMeta = {
            till: {
                desc: `Go to <strong>Lipa na M-Pesa &rarr; Buy Goods and Services</strong> and pay <strong>${escapeHtml(priceLabel)}</strong>:`,
                label: 'Buy Goods Till Number'
            },
            paybill: {
                desc: `Go to <strong>Lipa na M-Pesa &rarr; Pay Bill</strong> and pay <strong>${escapeHtml(priceLabel)}</strong>:`,
                label: 'Paybill Business Number'
            },
            pochi: {
                desc: `Go to <strong>Lipa na M-Pesa &rarr; Pochi la Biashara</strong> and send <strong>${escapeHtml(priceLabel)}</strong>:`,
                label: 'Pochi Phone Number'
            },
            send_money: {
                desc: `Go to <strong>M-Pesa &rarr; Send Money</strong> and send <strong>${escapeHtml(priceLabel)}</strong>:`,
                label: 'M-Pesa Phone Number'
            }
        };
        const meta = methodMeta[method] || methodMeta.till;

        if (manualStep1Desc) manualStep1Desc.innerHTML = meta.desc;
        if (manualCopyNumberLabel) manualCopyNumberLabel.textContent = meta.label;
        if (manualCopyNumberVal) manualCopyNumberVal.textContent = manualPayConfig.number || '--';

        if (manualCopyAccountRow && manualCopyAccountVal) {
            if (method === 'paybill') {
                const acctVal = (manualPayConfig.account || '').trim()
                    || (manualPhoneInput && manualPhoneInput.value.trim())
                    || (phoneInput && phoneInput.value.trim())
                    || 'Your Phone Number';
                manualCopyAccountVal.textContent = acctVal;
                manualCopyAccountRow.style.display = 'flex';
            } else {
                manualCopyAccountRow.style.display = 'none';
            }
        }

        if (manualRecipientNote && manualRecipientName) {
            const rName = (manualPayConfig.name || '').trim();
            if (rName) {
                manualRecipientName.textContent = rName;
                manualRecipientNote.classList.add('visible');
            } else {
                manualRecipientNote.classList.remove('visible');
            }
        }
    }

    function openManualPaymentModal(triggerReason = '') {
        if (!manualPayConfig || !manualPayModalOverlay) return;
        stopStkPoll();
        stopManualPoll();

        if (mpesaModalOverlay) mpesaModalOverlay.classList.remove('active');
        if (stkDelayBanner) stkDelayBanner.classList.remove('visible');
        btnPay.disabled = false;
        updatePayButtonLabel();
        setModalCloseLocked(false);

        if (manualPkgName) manualPkgName.textContent = selectedPackageName || (modalPkgName ? modalPkgName.textContent : 'Wi-Fi Plan');
        if (manualPkgPrice) manualPkgPrice.textContent = selectedPackagePrice !== null ? `KES ${selectedPackagePrice}` : (modalPkgPrice ? modalPkgPrice.textContent : 'KES 0');

        if (manualPhoneInput && phoneInput && phoneInput.value.trim() && !manualPhoneInput.value.trim()) {
            manualPhoneInput.value = phoneInput.value.trim();
        }

        if (manualTriggerBanner && manualTriggerReason) {
            if (triggerReason) {
                manualTriggerReason.textContent = triggerReason;
                manualTriggerBanner.classList.add('visible');
            } else {
                manualTriggerBanner.classList.remove('visible');
            }
        }

        populateManualInstructions();
        showManualView('form');
        manualPayModalOverlay.classList.add('active');
    }

    function hideManualPaymentModal() {
        stopManualPoll();
        if (manualPayModalOverlay) manualPayModalOverlay.classList.remove('active');
    }

    function startManualApprovalPoll(manualId) {
        stopManualPoll();
        if (!manualId) return;

        let pollTicks = 0;
        const maxPollTicks = 90; // 6 minutes @ 4s intervals

        activeManualPollInterval = setInterval(async () => {
            pollTicks++;
            try {
                const res = await fetch(`${API_BASE}/manual-pay/${encodeURIComponent(manualId)}/status?tenant_id=${encodeURIComponent(tenantId)}`);
                if (!res.ok) return;
                const data = await res.json();

                if (data.status === 'approved' && data.voucher) {
                    stopManualPoll();
                    const autoVoucher = data.voucher;
                    try { localStorage.setItem(STORAGE_VOUCHER_KEY, autoVoucher); } catch (e) {}

                    if (isPreview && !hasRouterLoginUrl) {
                        hideManualPaymentModal();
                        showToast(`Manual payment approved! Voucher ${autoVoucher} (Preview Mode)`, { success: true, celebrate: isFestiveActive });
                        return;
                    }

                    showToast(
                        isFestiveActive
                            ? `Payment Confirmed! Voucher ${autoVoucher} — Connecting...`
                            : `Payment Confirmed! Voucher ${autoVoucher} — Connecting you now...`,
                        { success: true, celebrate: isFestiveActive }
                    );
                    setTimeout(() => {
                        const u = encodeURIComponent(data.username || autoVoucher);
                        const p = encodeURIComponent(data.password || autoVoucher);
                        window.location.href = `${routerLoginUrl}&username=${u}&password=${p}`;
                    }, 400);
                    return;
                }

                if (data.status === 'rejected') {
                    stopManualPoll();
                    if (manualRejectReasonText) {
                        manualRejectReasonText.textContent = data.reason || 'Payment could not be confirmed. Please verify your M-Pesa message or contact support.';
                    }
                    showManualView('rejected');
                    return;
                }
            } catch (err) {
                console.error("Manual approval poll error:", err);
            }

            if (pollTicks >= maxPollTicks) {
                stopManualPoll();
            }
        }, 4000);
    }

    function jumpToReconnectWithCode(code) {
        hideManualPaymentModal();
        const theme = document.body.dataset.theme || 'classic';
        const buyPlanView = document.getElementById('buyPlanView');
        const voucherSection = document.getElementById('voucherSection');
        const toggleVoucherBtn = document.getElementById('toggleVoucherBtn');

        if (theme === 'classic') {
            if (voucherSection) {
                voucherSection.classList.add('open');
                voucherSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            if (toggleVoucherBtn) toggleVoucherBtn.innerHTML = 'Hide Reconnect';
        } else {
            document.querySelectorAll('#modeTabs .mode-tab').forEach(t => {
                t.classList.toggle('active', t.dataset.mode === 'voucher');
            });
            if (buyPlanView) buyPlanView.style.display = 'none';
            if (voucherSection) voucherSection.classList.add('open');
        }

        if (voucherInput) {
            if (code) voucherInput.value = code;
            setTimeout(() => voucherInput.focus({ preventScroll: true }), 120);
        }
    }

    // Wire Manual Fallback UI Listeners
    if (btnSwitchManual) {
        btnSwitchManual.addEventListener('click', () => openManualPaymentModal(''));
    }
    if (btnDelaySwitchManual) {
        btnDelaySwitchManual.addEventListener('click', () => {
            openManualPaymentModal("M-Pesa STK prompt was delayed. Pay manually using the details below and paste your M-Pesa message.");
        });
    }
    if (closeManualPayModal) {
        closeManualPayModal.addEventListener('click', hideManualPaymentModal);
    }
    if (manualPayModalOverlay) {
        manualPayModalOverlay.addEventListener('click', (e) => {
            if (e.target === manualPayModalOverlay) hideManualPaymentModal();
        });
    }
    if (btnBackToStk) {
        btnBackToStk.addEventListener('click', () => {
            hideManualPaymentModal();
            if (mpesaModalOverlay) mpesaModalOverlay.classList.add('active');
        });
    }
    if (btnManualRetry) {
        btnManualRetry.addEventListener('click', () => {
            if (manualTriggerBanner) manualTriggerBanner.classList.remove('visible');
            showManualView('form');
        });
    }
    if (btnManualGoReconnect) {
        btnManualGoReconnect.addEventListener('click', () => jumpToReconnectWithCode(lastSubmittedMpesaCode));
    }
    if (btnCopyManualNumber) {
        btnCopyManualNumber.addEventListener('click', () => {
            if (manualPayConfig && manualPayConfig.number) {
                copyTextWithFallback(manualPayConfig.number, btnCopyManualNumber);
            }
        });
    }
    if (btnCopyManualAccount) {
        btnCopyManualAccount.addEventListener('click', () => {
            const val = manualCopyAccountVal ? manualCopyAccountVal.textContent.trim() : '';
            if (val) copyTextWithFallback(val, btnCopyManualAccount);
        });
    }
    if (manualPhoneInput) {
        manualPhoneInput.addEventListener('input', () => {
            if (manualPayConfig && manualPayConfig.method === 'paybill' && !(manualPayConfig.account || '').trim() && manualCopyAccountVal) {
                manualCopyAccountVal.textContent = manualPhoneInput.value.trim() || 'Your Phone Number';
            }
        });
    }
    if (manualSmsInput) {
        manualSmsInput.addEventListener('input', () => {
            const detected = extractMpesaCodeClient(manualSmsInput.value);
            if (manualCodePreview && manualDetectedCode) {
                if (detected) {
                    manualDetectedCode.textContent = detected;
                    manualCodePreview.classList.add('visible');
                } else {
                    manualCodePreview.classList.remove('visible');
                }
            }
        });
    }
    if (btnSubmitManualPay) {
        btnSubmitManualPay.addEventListener('click', async () => {
            const mPhone = (manualPhoneInput ? manualPhoneInput.value : '').trim();
            const rawSms = (manualSmsInput ? manualSmsInput.value : '').trim();

            if (!selectedPackageId) return showToast("Please select a package first.");
            if (!mPhone || mPhone.replace(/\D/g, '').length < 9) {
                return showToast("Enter your valid phone number so you can receive your SMS voucher.");
            }
            if (!rawSms || rawSms.length < 10) {
                return showToast("Paste the full M-Pesa confirmation SMS you received.");
            }
            const detectedCode = extractMpesaCodeClient(rawSms);
            if (!detectedCode) {
                return showToast("No valid 10-character M-Pesa code found. Paste the complete M-Pesa SMS.");
            }

            const origText = btnSubmitManualPay.textContent;
            btnSubmitManualPay.disabled = true;
            btnSubmitManualPay.textContent = 'Submitting...';

            try {
                const res = await fetch(`${API_BASE}/manual-pay`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        phone: mPhone,
                        package_id: selectedPackageId,
                        tenant_id: tenantId,
                        raw_sms: rawSms,
                        mac: getCleanMac(),
                        router_identity: routerIdentity
                    })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.detail || "Could not submit M-Pesa message.");

                lastSubmittedMpesaCode = data.mpesa_code || detectedCode;
                if (manualSubmittedCode) manualSubmittedCode.textContent = lastSubmittedMpesaCode;
                if (manualTriggerBanner) manualTriggerBanner.classList.remove('visible');
                showManualView('wait');
                showToast("M-Pesa confirmation received! Waiting for ISP approval (1–2 mins).", { success: true });
                startManualApprovalPoll(data.id);
            } catch (err) {
                showToast(err.message || "Failed to submit M-Pesa confirmation.");
            } finally {
                btnSubmitManualPay.disabled = false;
                btnSubmitManualPay.textContent = origText;
            }
        });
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
        const iconSvg = isSuccess ? ICONS.checkCircle : ICONS.info;
        const trailingSvg = options.celebrate
            ? `<span style="color:#FDE047;display:inline-flex;flex-shrink:0;">${ICONS.sparkles}</span>`
            : '';
        toast.classList.toggle('festive-celebrate', Boolean(options.celebrate));
        toast.innerHTML = `${iconSvg}<span>${escapeHtml(stripEmojis(msg))}</span>${trailingSvg}`;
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
        portalSupportPhoneValue = supportPhone;

        // 0. Hard Suspension Check
        if (config.suspended) {
            const supportHtml = supportPhone
                ? `<p style="margin:14px 0 0;font-size:0.86rem;color:#CBD5E1;">Support: <a href="tel:${supportPhone.replace(/[^+\d]/g, '')}" style="color:#38BDF8;font-weight:700;text-decoration:none;">${escapeHtml(supportPhone)}</a></p>`
                : '';
            document.body.innerHTML = `
                <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0F172A;color:#fff;font-family:-apple-system,BlinkMacSystemFont,sans-serif;padding:24px;text-align:center;">
                    <div style="max-width:380px;background:#1E293B;padding:32px 24px;border-radius:16px;border:1px solid #334155;">
                        ${ICONS.alert}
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
            const rawBanner = (isPreview && urlParams.get('festive_banner')) || config.festive_banner || 'HOLIDAY SPECIAL: Festive Wi-Fi Deals & Bonus Hours!';
            const cleanBanner = stripEmojis(rawBanner) || 'HOLIDAY SPECIAL: Festive Wi-Fi Deals & Bonus Hours!';
            document.body.dataset.festive = fTheme;
            if (festiveBannerBar) {
                festiveBannerBar.innerHTML = `
                    <span class="festive-banner-icon" aria-hidden="true">${ICONS.sparkles}</span>
                    <span class="festive-banner-text">${escapeHtml(cleanBanner)}</span>
                    <span class="festive-banner-icon" aria-hidden="true">${ICONS.gift}</span>
                `;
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
        } else if (isFestiveActive) {
            document.body.style.backgroundImage = '';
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
            const cleanIspName = stripEmojis(config.isp_name) || config.isp_name;
            document.title = `Connect | ${cleanIspName} Wi-Fi`;
            const welcomeTitleEl = document.getElementById('portalWelcomeTitle');
            if (welcomeTitleEl) {
                welcomeTitleEl.textContent = isFestiveActive
                    ? cleanIspName
                    : `Welcome to ${cleanIspName} Wi-Fi`;
            }
        }

        // 4. Custom Welcome Message
        const welcomeText = (isPreview && urlParams.get('welcome')) || config.brand_welcome;
        if (welcomeText) {
            const welcomeMsg = document.getElementById('portalWelcome');
            if (welcomeMsg) welcomeMsg.textContent = welcomeText;
        }

        // 5. Saved ISP Support Phone (supports optional per-router override)
        if (supportPhone) {
            const supportBox = document.getElementById('portalSupportBox');
            const supportLink = document.getElementById('portalSupportLink');
            const supportPhoneEl = document.getElementById('portalSupportPhone');
            if (supportPhoneEl) supportPhoneEl.textContent = supportPhone;
            if (supportLink) supportLink.href = `tel:${supportPhone.replace(/[^+\d]/g, '')}`;
            if (supportBox) supportBox.classList.add('visible');

            if (manualSupportCallBtn) {
                manualSupportCallBtn.href = `tel:${supportPhone.replace(/[^+\d]/g, '')}`;
                manualSupportCallBtn.textContent = `Call Support (${supportPhone})`;
                manualSupportCallBtn.style.display = 'inline-flex';
            }
        } else if (manualSupportCallBtn) {
            manualSupportCallBtn.style.display = 'none';
        }

        // 6. Manual M-Pesa Fallback Visibility Gate (Strict: hidden unless ISP configured & enabled)
        if (config.manual_pay_enabled && config.manual_payment && config.manual_payment.number) {
            manualPayConfig = config.manual_payment;
            if (btnSwitchManual) btnSwitchManual.style.display = 'inline-flex';
        } else {
            manualPayConfig = null;
            if (btnSwitchManual) btnSwitchManual.style.display = 'none';
            if (stkDelayBanner) stkDelayBanner.classList.remove('visible');
        }

        return false;
    }

    async function loadPortalBranding() {
        try {
            const settingsParams = new URLSearchParams({ tenant_id: tenantId });
            if (routerIdentity) settingsParams.set('router_identity', routerIdentity);

            const res = await fetch(`${API_BASE}/settings?${settingsParams.toString()}`);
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
            const rawPromoBadge = (p.promo_badge || '').trim();
            const cleanPromoLabel = stripEmojis(rawPromoBadge) || (bonusMins > 0 ? `+${bonusMins} Mins Bonus` : '');

            let badgeHtml = '';
            if (isPop) {
                badgeHtml = `<span class="popular-badge">${ICONS.star}<span>Most Popular</span></span>`;
            } else if (cleanPromoLabel) {
                const pillIcon = getPromoIconSvg(rawPromoBadge || cleanPromoLabel, bonusMins);
                badgeHtml = `<span class="promo-pill">${pillIcon}<span>${escapeHtml(cleanPromoLabel)}</span></span>`;
            }

            const hasPromoPrice = Boolean(p.has_promo_price && p.original_price && Number(p.original_price) > Number(p.price));
            const oldPriceHtml = hasPromoPrice ? `<span class="pkg-old-price">KES ${escapeHtml(p.original_price)}</span>` : '';

            return `
                <div class="pkg-btn ${isPop ? 'popular' : ''} ${badgeHtml ? 'has-badge' : ''}" data-id="${escapeHtml(p.id)}" data-price="${escapeHtml(p.price)}" data-display-price="KES ${escapeHtml(p.price)}">
                    ${badgeHtml}
                    <div class="pkg-price-wrap">
                        <div class="pkg-price">KES ${escapeHtml(p.price)}</div>
                        ${oldPriceHtml}
                    </div>
                    <div class="pkg-name">${escapeHtml(p.name)}</div>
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
                selectedPackageName = nameEl ? nameEl.textContent.trim() : 'Wi-Fi Plan';
                if (modalPkgName) modalPkgName.textContent = selectedPackageName;
                if (modalPkgPrice) modalPkgPrice.textContent = `KES ${selectedPackagePrice}`;
                if (stkDelayBanner) stkDelayBanner.classList.remove('visible');
                updatePayButtonLabel();
            });
        });

        // Pre-select the Most Popular package on load if one is set
        const popularBtn = packagesContainer.querySelector('.pkg-btn.popular');
        if (popularBtn) {
            popularBtn.classList.add('selected');
            selectedPackageId = popularBtn.getAttribute('data-id');
            selectedPackagePrice = popularBtn.getAttribute('data-price');
            const nameEl = popularBtn.querySelector('.pkg-name');
            selectedPackageName = nameEl ? nameEl.textContent.trim() : 'Wi-Fi Plan';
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

        stopStkPoll();
        if (stkDelayBanner) stkDelayBanner.classList.remove('visible');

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
                    ip: routerIp,
                    router_identity: routerIdentity
                })
            });

            const data = await res.json().catch(() => ({}));

            if (res.ok) {
                btnPay.innerHTML = `Verifying Payment...`;
                showToast("Check your phone! Enter your M-Pesa PIN to complete payment.");

                let attempts = 0;
                const maxAttempts = 20;

                activeStkPollInterval = setInterval(async () => {
                    attempts++;
                    try {
                        const checkRes = await fetch(`${API_BASE}/verify/${encodeURIComponent(phone)}?tenant_id=${encodeURIComponent(tenantId)}`);
                        const checkData = await checkRes.json();

                        if (checkData.status === "success") {
                            stopStkPoll();
                            if (stkDelayBanner) stkDelayBanner.classList.remove('visible');
                            const autoVoucher = checkData.voucher;
                            const celebrate = Boolean(checkData.festive || isFestiveActive);

                            try { localStorage.setItem(STORAGE_VOUCHER_KEY, autoVoucher); } catch (e) {}

                            if (isPreview && !hasRouterLoginUrl) {
                                btnPay.innerHTML = originalText;
                                btnPay.disabled = false;
                                setModalCloseLocked(false);
                                showToast(
                                    celebrate
                                        ? `Payment Successful! Voucher ${autoVoucher} — Happy Holidays! (Preview)`
                                        : `Payment received! Voucher ${autoVoucher} (Preview Mode)`,
                                    { celebrate, success: true }
                                );
                                return;
                            }

                            showToast(
                                celebrate
                                    ? `Payment Successful! Voucher ${autoVoucher} — Happy Holidays!`
                                    : "Payment received! Connecting you now...",
                                { celebrate, success: true }
                            );
                            setTimeout(() => {
                                window.location.href = `${routerLoginUrl}&username=${autoVoucher}&password=${autoVoucher}`;
                            }, celebrate ? 600 : 300);
                        } else if (checkData.status === "failed") {
                            stopStkPoll();
                            if (stkDelayBanner) stkDelayBanner.classList.remove('visible');
                            btnPay.innerHTML = originalText;
                            btnPay.disabled = false;
                            setModalCloseLocked(false);

                            if (manualPayConfig) {
                                openManualPaymentModal(
                                    checkData.reason || "M-Pesa STK prompt was cancelled or failed. Complete payment manually below."
                                );
                            } else {
                                showToast(checkData.reason || "M-Pesa payment was cancelled or failed. Please try again.");
                            }
                        } else if (attempts >= maxAttempts) {
                            stopStkPoll();
                            if (stkDelayBanner) stkDelayBanner.classList.remove('visible');
                            btnPay.innerHTML = originalText;
                            btnPay.disabled = false;
                            setModalCloseLocked(false);

                            if (manualPayConfig) {
                                openManualPaymentModal("M-Pesa STK prompt timed out or did not appear. Pay manually below and paste your M-Pesa message.");
                            } else {
                                showToast("Verification timeout. If you paid, try logging in with your M-Pesa code.");
                            }
                        } else if (attempts === 9 && manualPayConfig && stkDelayBanner) {
                            // ~27 seconds elapsed without completion: surface non-disruptive switch option while STK keeps polling
                            stkDelayBanner.classList.add('visible');
                        }
                    } catch (err) {
                        console.error("Polling error", err);
                    }
                }, 3000);

            } else {
                const err = new Error(data.detail || "Payment failed");
                err.statusCode = res.status;
                throw err;
            }
        } catch (err) {
            stopStkPoll();
            btnPay.innerHTML = originalText;
            btnPay.disabled = false;
            setModalCloseLocked(false);

            if (manualPayConfig && err.statusCode !== 403) {
                openManualPaymentModal("M-Pesa STK prompt could not be triggered right now. Follow the steps below to pay manually.");
            } else {
                showToast(`Error: ${err.message}`);
            }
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
                            ? `Code ${autoVoucher} active — Happy Holidays! (Preview)`
                            : `Code ${autoVoucher} is valid! (Preview Mode)`,
                        { celebrate: isFestiveActive, success: true }
                    );
                    return;
                }

                showToast(
                    isFestiveActive ? "Code accepted — Happy Holidays! Connecting..." : "Code accepted! Connecting...",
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
