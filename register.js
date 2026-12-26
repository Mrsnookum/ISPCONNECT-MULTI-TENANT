document.addEventListener("DOMContentLoaded", () => {
    const API_BASE = "https://api.ispconnect.co.ke/api/admin";
    const BILLING_API = "https://api.ispconnect.co.ke/api/billing";

    const EYE_OPEN_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
    const EYE_OFF_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>';

    // Multi-tenant signup state
    const regData = {
        email: "",
        company: "",
        phone: "",
        payment_tier: "managed",
        payhero_till: "",
        payhero_api_key: "",
        payhero_channel_id: "",
        name: "",
        password: ""
    };

    let regResendTimer = null;
    let fpResendTimer = null;
    let fpActiveEmail = "";
    let activePayPoll = null;
    let activePayTimeout = null;

    // --- HELPERS ---
    const normalizeEmail = (val) => String(val || "").trim().toLowerCase();
    const isValidEmail = (val) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
    const cleanPhone = (val) => String(val || "").trim().replace(/[\s\-]/g, "");
    const isValidKenyanPhone = (val) => /^(\+?254|0)?[17]\d{8}$/.test(cleanPhone(val));

    const setLoading = (btnId, spinId, textId, isLoading, label = "") => {
        const btn = document.getElementById(btnId);
        const spin = document.getElementById(spinId);
        const txt = document.getElementById(textId);
        if (!btn) return;
        btn.disabled = isLoading;
        if (spin) spin.style.display = isLoading ? "inline-block" : "none";
        if (txt && label) txt.textContent = label;
    };

    const startCountdown = (btnId, seconds = 60) => {
        const btn = document.getElementById(btnId);
        if (!btn) return null;
        let left = seconds;
        btn.disabled = true;
        btn.textContent = `Resend in ${left}s`;
        const timer = setInterval(() => {
            left -= 1;
            if (left <= 0) {
                clearInterval(timer);
                btn.disabled = false;
                btn.textContent = "Resend Code";
            } else {
                btn.textContent = `Resend in ${left}s`;
            }
        }, 1000);
        return timer;
    };

    const saveAuthSession = (data) => {
        if (data.admin_name) localStorage.setItem("adminName", data.admin_name);
        if (data.tenant_id) localStorage.setItem("tenant_id", data.tenant_id);
        if (data.token) localStorage.setItem("isp_token", data.token);
        if (data.company_name) localStorage.setItem("companyName", data.company_name);
    };

    // --- CUSTOM MODAL CONTROLLER ---
    const customModal = document.getElementById("customModal");
    const modalTitle = document.getElementById("modalTitle");
    const modalMessage = document.getElementById("modalMessage");
    const modalIcon = document.getElementById("modalIcon");

    window.openModal = function (title, message, isSuccess = false) {
        modalTitle.textContent = title;
        modalMessage.textContent = message;

        if (isSuccess) {
            modalIcon.className = "modal-icon success";
            modalIcon.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>';
        } else {
            modalIcon.className = "modal-icon";
            modalIcon.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>';
        }

        customModal.classList.add("active");
    };

    window.closeModal = function () {
        customModal.classList.remove("active");
    };

    // --- INLINE LOGIN BANNER ---
    const loginBanner = document.getElementById("loginBanner");

    const showLoginBanner = (message, type = "error", actionLabel = "", actionFn = null) => {
        if (!loginBanner) return;
        loginBanner.innerHTML = "";
        const span = document.createElement("span");
        span.textContent = message;
        loginBanner.appendChild(span);

        if (actionLabel && typeof actionFn === "function") {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "inline-alert-btn";
            btn.textContent = actionLabel;
            btn.addEventListener("click", actionFn);
            loginBanner.appendChild(btn);
        }

        loginBanner.className = `inline-alert show ${type}`;
    };

    const clearLoginBanner = () => {
        if (loginBanner) {
            loginBanner.className = "inline-alert";
            loginBanner.innerHTML = "";
        }
    };

    // --- CHECK EXISTING VALID SESSION (NON-BLOCKING BANNER) ---
    const checkExistingSession = () => {
        const token = localStorage.getItem("isp_token");
        const banner = document.getElementById("activeSessionBanner");
        const text = document.getElementById("activeSessionText");
        if (!token || !banner) return;

        try {
            const parts = token.split(".");
            if (parts.length !== 3) return;
            const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
            const pad = b64.length % 4 ? "=".repeat(4 - (b64.length % 4)) : "";
            const payload = JSON.parse(atob(b64 + pad));
            if (payload && payload.exp && payload.exp * 1000 > Date.now() + 60000) {
                const company = localStorage.getItem("companyName") || payload.sub || "your ISP";
                text.textContent = `Signed in as ${company}`;
                banner.classList.add("show");
            }
        } catch (_) {}
    };

    // --- VIEW CONTROLLER (LOGIN VS REGISTER + BRAND PANEL + URL SYNC) ---
    window.switchView = function (viewId) {
        const target = viewId === "register" ? "register" : "login";
        const isLogin = target === "login";

        document.getElementById("tabLogin").classList.toggle("active", isLogin);
        document.getElementById("tabRegister").classList.toggle("active", !isLogin);
        document.getElementById("viewLogin").classList.toggle("active", isLogin);
        document.getElementById("viewRegister").classList.toggle("active", !isLogin);

        const loginPanel = document.getElementById("panelLoginContent");
        const registerPanel = document.getElementById("panelRegisterContent");
        if (loginPanel && registerPanel) {
            loginPanel.style.display = isLogin ? "block" : "none";
            registerPanel.style.display = isLogin ? "none" : "block";
        }

        try {
            const url = new URL(window.location.href);
            url.searchParams.set("view", target);
            window.history.replaceState({}, "", url.toString());
        } catch (_) {}
    };

    // --- STEP CONTROLLER (DESKTOP + MOBILE PROGRESS) ---
    const STEP_META = {
        "stepContent1": { pct: 25, count: "Step 1 of 4", title: "Enter Email" },
        "stepContent1-verify": { pct: 38, count: "Step 1 of 4", title: "Verify OTP Code" },
        "stepContent2": { pct: 55, count: "Step 2 of 4", title: "Business Details" },
        "stepContent2-verify": { pct: 65, count: "Step 2 of 4", title: "Verify Phone" },
        "stepContent3": { pct: 80, count: "Step 3 of 4", title: "Create Password" },
        "stepContent4": { pct: 100, count: "Step 4 of 4", title: "Activate Account" }
    };

    window.showStep = function (stepId, isVerify = false) {
        document.querySelectorAll(".step-content").forEach((el) => el.classList.remove("active"));

        let targetId = `stepContent${stepId}`;
        if (isVerify) targetId += "-verify";
        const targetEl = document.getElementById(targetId);
        if (targetEl) targetEl.classList.add("active");

        for (let i = 1; i <= 4; i++) {
            const indicator = document.getElementById(`stepIndicator${i}`);
            if (indicator) indicator.classList.toggle("active", i <= stepId);
        }

        const meta = STEP_META[targetId];
        if (meta) {
            const fill = document.getElementById("mobileProgressFill");
            const count = document.getElementById("mobileStepCount");
            const title = document.getElementById("mobileStepTitle");
            if (fill) fill.style.width = `${meta.pct}%`;
            if (count) count.textContent = meta.count;
            if (title) title.textContent = meta.title;
        }
    };

    // --- TIER TOGGLE ---
    window.toggleTierInputs = function () {
        const checked = document.querySelector('input[name="paymentTier"]:checked');
        const tier = checked ? checked.value : "managed";
        const managedInputs = document.getElementById("managedInputs");
        const byoaInputs = document.getElementById("byoaInputs");
        const tier1Label = document.getElementById("tier1Label");
        const tier2Label = document.getElementById("tier2Label");

        if (tier === "managed") {
            managedInputs.style.display = "block";
            byoaInputs.style.display = "none";
            tier1Label.classList.add("selected");
            tier2Label.classList.remove("selected");
        } else {
            managedInputs.style.display = "none";
            byoaInputs.style.display = "block";
            tier1Label.classList.remove("selected");
            tier2Label.classList.add("selected");
        }
    };

    // --- PASSWORD HINT (STEP 3) ---
    const updateRegPwHint = () => {
        const pw = document.getElementById("password")?.value || "";
        const cpw = document.getElementById("confirmPassword")?.value || "";
        const hint = document.getElementById("regPwHint");
        if (!hint) return;

        if (!pw && !cpw) {
            hint.className = "input-hint";
            hint.textContent = "Use at least 8 characters.";
        } else if (pw.length < 8) {
            hint.className = "input-hint warn";
            hint.textContent = `${8 - pw.length} more character(s) needed.`;
        } else if (cpw && pw !== cpw) {
            hint.className = "input-hint warn";
            hint.textContent = "Passwords do not match yet.";
        } else {
            hint.className = "input-hint ok";
            hint.textContent = cpw ? "Passwords match." : "Password length looks good.";
        }
    };

    // --- RESUME PENDING ACTIVATION (FROM 403 LOGIN) ---
    const resumePendingActivation = (email) => {
        const clean = normalizeEmail(email);
        regData.email = clean;
        const regEmailInput = document.getElementById("regEmail");
        if (regEmailInput) regEmailInput.value = clean;
        clearLoginBanner();
        window.switchView("register");
        window.showStep(4, false);
        setTimeout(() => document.getElementById("paymentPhone")?.focus(), 120);
    };

    // --- LOGIC: LOGIN ---
    window.processLogin = async function () {
        clearLoginBanner();
        const emailInput = document.getElementById("loginEmail");
        const passInput = document.getElementById("loginPassword");
        const email = normalizeEmail(emailInput.value);
        const password = passInput.value;
        emailInput.value = email;

        if (!email || !password) {
            showLoginBanner("Please enter both your email address and password.", "error");
            return;
        }
        if (!isValidEmail(email)) {
            showLoginBanner("Please enter a valid email address.", "error");
            return;
        }

        try { localStorage.setItem("ispconnect_last_email", email); } catch (_) {}

        setLoading("btnLogin", "spinLogin", "textLogin", true, "Signing in...");

        try {
            const response = await fetch(`${API_BASE}/login`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email, password })
            });

            const data = await response.json().catch(() => ({}));

            if (response.status === 403) {
                showLoginBanner(
                    data.detail || "Your account is pending onboarding activation payment.",
                    "warn",
                    "Complete Activation Payment →",
                    () => resumePendingActivation(email)
                );
                setLoading("btnLogin", "spinLogin", "textLogin", false, "Sign In");
                return;
            }

            if (!response.ok) {
                throw new Error(data.detail || "Invalid email or password.");
            }

            saveAuthSession(data);

            const btn = document.getElementById("btnLogin");
            const spin = document.getElementById("spinLogin");
            const text = document.getElementById("textLogin");
            btn.style.background = "#059669";
            if (spin) spin.style.display = "none";
            if (text) text.textContent = "Signed in! Redirecting...";

            setTimeout(() => {
                window.location.href = "dashboard.html";
            }, 650);
        } catch (error) {
            showLoginBanner(error.message || "Could not sign in. Please check your connection.", "error");
            setLoading("btnLogin", "spinLogin", "textLogin", false, "Sign In");
        }
    };

    // --- LOGIC: STEP 1 (EMAIL) ---
    window.sendEmailCode = async function (isResend = false) {
        const emailInput = document.getElementById("regEmail");
        const email = isResend ? regData.email : normalizeEmail(emailInput.value);
        if (!isResend && emailInput) emailInput.value = email;

        if (!isValidEmail(email)) {
            openModal("Invalid Email", "Please enter a valid business email address.");
            return;
        }

        regData.email = email;
        if (!isResend) {
            setLoading("btnEmail", "spinEmail", "textEmail", true, "Sending code...");
        }

        try {
            const response = await fetch(`${API_BASE}/send-email-code`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: regData.email })
            });

            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.detail || "Failed to send verification code.");

            document.getElementById("displayEmail").textContent = email;
            window.showStep(1, true);
            if (regResendTimer) clearInterval(regResendTimer);
            regResendTimer = startCountdown("btnResendRegCode", 60);
            setTimeout(() => document.getElementById("emailVerifyCode")?.focus(), 120);
        } catch (error) {
            openModal("Error", error.message);
        } finally {
            if (!isResend) {
                setLoading("btnEmail", "spinEmail", "textEmail", false, "Send Verification Code");
            }
        }
    };

    window.verifyEmailCode = async function () {
        const code = document.getElementById("emailVerifyCode").value.trim();
        if (code.length !== 6) {
            openModal("Invalid Code", "Please enter the 6-digit code sent to your email.");
            return;
        }

        setLoading("btnVerifyEmail", "spinVerifyEmail", "textVerifyEmail", true, "Verifying...");

        try {
            const response = await fetch(`${API_BASE}/verify-email-code`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: regData.email, code })
            });

            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.detail || "Invalid verification code.");

            window.showStep(2);
            setTimeout(() => document.getElementById("companyName")?.focus(), 120);
        } catch (error) {
            openModal("Verification Failed", error.message);
        } finally {
            setLoading("btnVerifyEmail", "spinVerifyEmail", "textVerifyEmail", false, "Verify Code");
        }
    };

    // --- LOGIC: STEP 2 (BUSINESS & MULTI-TENANT TIER) ---
    window.submitBusiness = function () {
        const company = document.getElementById("companyName").value.trim();
        const phone = cleanPhone(document.getElementById("phoneNumber").value);

        if (!company || !isValidKenyanPhone(phone)) {
            openModal("Incomplete Details", "Please enter your Company Name and a valid Kenyan phone number (e.g. 0712345678).");
            return;
        }

        const tier = document.querySelector('input[name="paymentTier"]:checked').value;
        if (tier === "managed") {
            const till = document.getElementById("managedTill").value.trim();
            if (!till) {
                openModal("Missing Details", "Please provide your Till or Paybill number for the Managed API tier.");
                return;
            }
            regData.payhero_till = till;
            regData.payhero_api_key = "";
            regData.payhero_channel_id = "";
        } else {
            const apiKey = document.getElementById("byoaApiKey").value.trim();
            const channelId = document.getElementById("byoaChannelId").value.trim();
            if (!apiKey || !channelId) {
                openModal("Missing Details", "Please provide both your PayHero API Key and Channel ID for the BYOA tier.");
                return;
            }
            regData.payhero_till = "";
            regData.payhero_api_key = apiKey;
            regData.payhero_channel_id = channelId;
        }

        regData.company = company;
        regData.phone = phone;
        regData.payment_tier = tier;

        window.showStep(3);
        setTimeout(() => document.getElementById("fullName")?.focus(), 120);
    };

    // --- LOGIC: STEP 3 (SECURITY & SAAS REGISTRATION) ---
    window.submitSecurity = async function () {
        const name = document.getElementById("fullName").value.trim();
        const pass = document.getElementById("password").value;
        const confirm = document.getElementById("confirmPassword").value;

        if (!name) {
            openModal("Missing Name", "Please enter your Full Name.");
            return;
        }
        if (pass.length < 8) {
            openModal("Weak Password", "Your password must be at least 8 characters long.");
            return;
        }
        if (pass !== confirm) {
            openModal("Password Mismatch", "The passwords you entered do not match.");
            return;
        }

        regData.name = name;
        regData.password = pass;

        setLoading("btnSecurity", "spinSecurity", "textSecurity", true, "Creating account...");

        try {
            const response = await fetch(`${API_BASE}/register`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    full_name: regData.name,
                    email: regData.email,
                    company_name: regData.company,
                    phone: regData.phone,
                    password: regData.password,
                    payment_tier: regData.payment_tier,
                    payhero_till: regData.payhero_till || null,
                    payhero_api_key: regData.payhero_api_key || null,
                    payhero_channel_id: regData.payhero_channel_id || null
                })
            });

            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.detail || "Failed to create admin profile.");

            document.getElementById("paymentPhone").value = regData.phone;
            window.showStep(4);
        } catch (error) {
            openModal("Registration Error", error.message);
        } finally {
            setLoading("btnSecurity", "spinSecurity", "textSecurity", false, "Continue to Activation");
        }
    };

    // --- AUTO-LOGIN AFTER ACTIVATION PAYMENT ---
    const finalizeActivatedAccount = async (email) => {
        if (email && regData.password) {
            try {
                const loginRes = await fetch(`${API_BASE}/login`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ email, password: regData.password })
                });
                const loginData = await loginRes.json().catch(() => ({}));
                if (loginRes.ok && loginData.token) {
                    saveAuthSession(loginData);
                    try { localStorage.setItem("ispconnect_last_email", email); } catch (_) {}
                    window.location.href = "dashboard.html";
                    return;
                }
            } catch (_) {}
        }

        // Fallback (e.g. resumed pending activation without in-memory password)
        const loginEmail = document.getElementById("loginEmail");
        if (loginEmail && email) loginEmail.value = email;
        setLoading("btnPay", "spinPay", "payText", false, "Pay KES 350 with M-Pesa");
        window.switchView("login");
        showLoginBanner("Account activated! Sign in below to open your dashboard.", "success");
        setTimeout(() => document.getElementById("loginPassword")?.focus(), 120);
    };

    // --- LOGIC: STEP 4 (PAYHERO ONBOARDING PAYMENT) ---
    window.initiatePayment = async function () {
        const payPhone = cleanPhone(document.getElementById("paymentPhone").value);
        const payEmail = normalizeEmail(regData.email || document.getElementById("regEmail")?.value);

        if (!isValidKenyanPhone(payPhone)) {
            openModal("Invalid Number", "Please enter a valid M-Pesa number (e.g. 0712345678).");
            return;
        }
        if (!isValidEmail(payEmail)) {
            openModal("Missing Email", "Please enter your account email first so we can activate the right account.");
            return;
        }

        if (activePayPoll) clearInterval(activePayPoll);
        if (activePayTimeout) clearTimeout(activePayTimeout);

        setLoading("btnPay", "spinPay", "payText", true, "Sending prompt to phone...");

        try {
            const pushRes = await fetch(`${BILLING_API}/stk-push`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    phone: payPhone,
                    email: payEmail
                })
            });

            if (!pushRes.ok) {
                const errorData = await pushRes.json().catch(() => ({}));
                throw new Error(errorData.detail || "Payment gateway error.");
            }

            document.getElementById("payText").textContent = "Waiting for M-Pesa PIN...";

            let settled = false;
            activePayPoll = setInterval(async () => {
                try {
                    const statusRes = await fetch(`${BILLING_API}/status/${encodeURIComponent(payPhone)}`);
                    const statusData = await statusRes.json().catch(() => ({}));

                    if (statusData.status === "completed") {
                        settled = true;
                        clearInterval(activePayPoll);
                        clearTimeout(activePayTimeout);
                        document.getElementById("payText").textContent = "Payment Verified! Opening Dashboard...";
                        document.getElementById("btnPay").style.background = "#059669";
                        document.getElementById("spinPay").style.display = "none";

                        setTimeout(() => finalizeActivatedAccount(payEmail), 1200);
                    } else if (statusData.status === "failed") {
                        settled = true;
                        clearInterval(activePayPoll);
                        clearTimeout(activePayTimeout);
                        openModal("M-Pesa Error", "Payment was cancelled or Safaricom could not reach your phone. Please try again.");
                        setLoading("btnPay", "spinPay", "payText", false, "Pay KES 350 with M-Pesa");
                    }
                } catch (err) {
                    console.error("Polling error:", err);
                }
            }, 3000);

            activePayTimeout = setTimeout(() => {
                if (!settled) {
                    clearInterval(activePayPoll);
                    openModal("Payment Timeout", "We did not receive payment confirmation in time. If you already paid, try signing in on the Login tab.");
                    setLoading("btnPay", "spinPay", "payText", false, "Pay KES 350 with M-Pesa");
                }
            }, 65000);
        } catch (error) {
            openModal("Payment Error", error.message);
            setLoading("btnPay", "spinPay", "payText", false, "Pay KES 350 with M-Pesa");
        }
    };

    // --- FORGOT PASSWORD FLOW ---
    const forgotModal = document.getElementById("forgotModal");
    const fpAlert = document.getElementById("fpAlert");

    const showFpAlert = (msg, type = "error") => {
        if (!fpAlert) return;
        fpAlert.textContent = msg;
        fpAlert.className = `inline-alert show ${type}`;
    };

    const clearFpAlert = () => {
        if (fpAlert) {
            fpAlert.className = "inline-alert";
            fpAlert.textContent = "";
        }
    };

    const showForgotStep = (step) => {
        clearFpAlert();
        document.getElementById("fpStep1").style.display = step === 1 ? "block" : "none";
        document.getElementById("fpStep2").style.display = step === 2 ? "block" : "none";
        document.getElementById("fpTitle").textContent = step === 1 ? "Reset Password" : "Enter Reset Code";
    };

    const openForgotModal = () => {
        const loginEmail = normalizeEmail(document.getElementById("loginEmail")?.value);
        const fpEmailInput = document.getElementById("fpEmail");
        if (fpEmailInput && loginEmail) fpEmailInput.value = loginEmail;
        document.getElementById("fpCode").value = "";
        document.getElementById("fpNewPassword").value = "";
        document.getElementById("fpConfirmPassword").value = "";
        showForgotStep(1);
        forgotModal.classList.add("active");
        setTimeout(() => fpEmailInput?.focus(), 140);
    };

    const closeForgotModal = () => {
        forgotModal.classList.remove("active");
    };

    const sendForgotCode = async (isResend = false) => {
        clearFpAlert();
        const email = isResend ? fpActiveEmail : normalizeEmail(document.getElementById("fpEmail").value);
        if (!isValidEmail(email)) {
            showFpAlert("Please enter your registered email address.", "error");
            return;
        }

        if (!isResend) {
            setLoading("btnFpSend", "spinFpSend", "textFpSend", true, "Sending code...");
        }

        try {
            const res = await fetch(`${API_BASE}/forgot-password/send`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.detail || "Could not send reset code.");

            fpActiveEmail = email;
            document.getElementById("fpEmailDisplay").textContent = email;
            showForgotStep(2);
            showFpAlert(
                isResend ? "A fresh 6-digit code has been sent." : "Reset code sent! Check your inbox (and Spam folder).",
                "success"
            );
            if (fpResendTimer) clearInterval(fpResendTimer);
            fpResendTimer = startCountdown("btnFpResend", 60);
            setTimeout(() => document.getElementById("fpCode")?.focus(), 120);
        } catch (err) {
            showFpAlert(err.message || "Network error. Please try again.", "error");
        } finally {
            if (!isResend) {
                setLoading("btnFpSend", "spinFpSend", "textFpSend", false, "Send Reset Code");
            }
        }
    };

    const submitForgotReset = async () => {
        clearFpAlert();
        const code = (document.getElementById("fpCode").value || "").trim();
        const newPassword = document.getElementById("fpNewPassword").value || "";
        const confirmPassword = document.getElementById("fpConfirmPassword").value || "";

        if (code.length !== 6) {
            showFpAlert("Enter the 6-digit reset code from your email.", "error");
            return;
        }
        if (newPassword.length < 6) {
            showFpAlert("New password must be at least 6 characters.", "error");
            return;
        }
        if (newPassword !== confirmPassword) {
            showFpAlert("Passwords do not match.", "error");
            return;
        }

        setLoading("btnFpReset", "spinFpReset", "textFpReset", true, "Updating password...");

        try {
            const res = await fetch(`${API_BASE}/forgot-password/reset`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    email: fpActiveEmail,
                    code,
                    new_password: newPassword
                })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.detail || "Password reset failed.");

            closeForgotModal();
            const loginEmail = document.getElementById("loginEmail");
            const loginPass = document.getElementById("loginPassword");
            if (loginEmail) loginEmail.value = fpActiveEmail;
            if (loginPass) loginPass.value = "";
            window.switchView("login");
            showLoginBanner("Password reset successful! Sign in with your new password.", "success");
            setTimeout(() => loginPass?.focus(), 120);
        } catch (err) {
            showFpAlert(err.message || "Network error. Please try again.", "error");
        } finally {
            setLoading("btnFpReset", "spinFpReset", "textFpReset", false, "Reset Password");
        }
    };

    // --- EVENT WIRING ---
    document.getElementById("btnGoDashboard")?.addEventListener("click", () => {
        window.location.href = "dashboard.html";
    });
    document.getElementById("tabLogin")?.addEventListener("click", () => window.switchView("login"));
    document.getElementById("tabRegister")?.addEventListener("click", () => window.switchView("register"));
    document.getElementById("linkToRegister")?.addEventListener("click", () => window.switchView("register"));
    document.getElementById("linkToLogin")?.addEventListener("click", () => window.switchView("login"));

    document.getElementById("btnLogin")?.addEventListener("click", window.processLogin);
    document.getElementById("btnEmail")?.addEventListener("click", () => window.sendEmailCode(false));
    document.getElementById("btnResendRegCode")?.addEventListener("click", () => window.sendEmailCode(true));
    document.getElementById("btnVerifyEmail")?.addEventListener("click", window.verifyEmailCode);
    document.getElementById("btnChangeEmail")?.addEventListener("click", () => window.showStep(1, false));
    document.getElementById("btnSubmitBusiness")?.addEventListener("click", window.submitBusiness);
    document.getElementById("btnChangePhone")?.addEventListener("click", () => window.showStep(2, false));
    document.getElementById("btnSecurity")?.addEventListener("click", window.submitSecurity);
    document.getElementById("btnBackToBusiness")?.addEventListener("click", () => window.showStep(2, false));
    document.getElementById("btnPay")?.addEventListener("click", window.initiatePayment);
    document.getElementById("btnModalClose")?.addEventListener("click", window.closeModal);

    // Forgot Password listeners
    document.getElementById("btnForgotOpen")?.addEventListener("click", openForgotModal);
    document.getElementById("btnCloseForgot")?.addEventListener("click", closeForgotModal);
    document.getElementById("btnFpSend")?.addEventListener("click", () => sendForgotCode(false));
    document.getElementById("btnFpResend")?.addEventListener("click", () => sendForgotCode(true));
    document.getElementById("btnFpReset")?.addEventListener("click", submitForgotReset);
    document.getElementById("btnFpChangeEmail")?.addEventListener("click", () => showForgotStep(1));

    // Close modals on backdrop tap
    forgotModal?.addEventListener("click", (e) => {
        if (e.target === forgotModal) closeForgotModal();
    });
    customModal?.addEventListener("click", (e) => {
        if (e.target === customModal) window.closeModal();
    });

    // Tier radio listeners
    document.querySelectorAll('input[name="paymentTier"]').forEach((radio) => {
        radio.addEventListener("change", window.toggleTierInputs);
    });

    // Password visibility toggles
    document.querySelectorAll(".pw-toggle").forEach((btn) => {
        btn.addEventListener("click", () => {
            const targetId = btn.getAttribute("data-target");
            const input = document.getElementById(targetId);
            if (!input) return;
            const reveal = input.type === "password";
            input.type = reveal ? "text" : "password";
            btn.innerHTML = reveal ? EYE_OFF_SVG : EYE_OPEN_SVG;
        });
    });

    // Live password hint on Step 3
    document.getElementById("password")?.addEventListener("input", updateRegPwHint);
    document.getElementById("confirmPassword")?.addEventListener("input", updateRegPwHint);

    // Enter-key bindings
    const bindEnter = (ids, fn) => {
        ids.forEach((id) => {
            document.getElementById(id)?.addEventListener("keydown", (e) => {
                if (e.key === "Enter") {
                    e.preventDefault();
                    fn();
                }
            });
        });
    };
    bindEnter(["loginEmail", "loginPassword"], window.processLogin);
    bindEnter(["regEmail"], () => window.sendEmailCode(false));
    bindEnter(["emailVerifyCode"], window.verifyEmailCode);
    bindEnter(["fullName", "password", "confirmPassword"], window.submitSecurity);
    bindEnter(["paymentPhone"], window.initiatePayment);
    bindEnter(["fpEmail"], () => sendForgotCode(false));
    bindEnter(["fpCode", "fpNewPassword", "fpConfirmPassword"], submitForgotReset);

    // Initial page state
    try {
        const savedEmail = localStorage.getItem("ispconnect_last_email");
        const loginEmail = document.getElementById("loginEmail");
        if (savedEmail && loginEmail && !loginEmail.value) {
            loginEmail.value = savedEmail;
        }
    } catch (_) {}

    const initialView = new URLSearchParams(window.location.search).get("view");
    window.switchView(initialView === "register" ? "register" : "login");
    window.toggleTierInputs();
    checkExistingSession();
});
