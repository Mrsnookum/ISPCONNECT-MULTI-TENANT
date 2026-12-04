document.addEventListener("DOMContentLoaded", () => {
    const WHATSAPP_NUMBER = "254712153539";

    // --- 1. SCROLL REVEAL ANIMATIONS ---
    const revealEls = document.querySelectorAll(".reveal");
    if ("IntersectionObserver" in window && revealEls.length) {
        const observer = new IntersectionObserver(
            (entries, obs) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        entry.target.classList.add("visible");
                        obs.unobserve(entry.target);
                    }
                });
            },
            { threshold: 0.12, rootMargin: "0px 0px -30px 0px" }
        );
        revealEls.forEach((el) => observer.observe(el));
    } else {
        revealEls.forEach((el) => el.classList.add("visible"));
    }

    // --- 2. FAQ ACCORDION ---
    const faqItems = document.querySelectorAll(".faq-item");
    faqItems.forEach((item) => {
        const btn = item.querySelector(".faq-question");
        if (!btn) return;
        btn.addEventListener("click", () => {
            const wasActive = item.classList.contains("active");
            faqItems.forEach((other) => other.classList.remove("active"));
            if (!wasActive) item.classList.add("active");
        });
    });

    // --- 3. SMOOTH SCROLLING ---
    document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
        anchor.addEventListener("click", function (e) {
            const targetId = this.getAttribute("href");
            if (!targetId || targetId === "#") return;
            const target = document.querySelector(targetId);
            if (target) {
                e.preventDefault();
                window.scrollTo({
                    top: target.getBoundingClientRect().top + window.pageYOffset - 74,
                    behavior: "smooth"
                });
            }
        });
    });

    // --- 4. STICKY NAVBAR SHADOW ---
    const navbar = document.getElementById("navbar");
    if (navbar) {
        window.addEventListener("scroll", () => {
            navbar.style.boxShadow = window.scrollY > 12 ? "0 6px 20px rgba(15,23,42,0.07)" : "none";
        }, { passive: true });
    }

    // --- 5. INTERACTIVE REVENUE ESTIMATOR ---
    const estUsers = document.getElementById("estUsers");
    const estPrice = document.getElementById("estPrice");
    const estUsersVal = document.getElementById("estUsersVal");
    const estPriceVal = document.getElementById("estPriceVal");
    const estMonthlyTotal = document.getElementById("estMonthlyTotal");
    const estCostPct = document.getElementById("estCostPct");

    function updateEstimator() {
        if (!estUsers || !estPrice) return;
        const users = Number(estUsers.value);
        const price = Number(estPrice.value);
        const monthly = users * price * 30;
        const pct = monthly > 0 ? ((1300 / monthly) * 100).toFixed(1) : "0.0";

        if (estUsersVal) estUsersVal.textContent = `${users} users/day`;
        if (estPriceVal) estPriceVal.textContent = `KES ${price}`;
        if (estMonthlyTotal) estMonthlyTotal.textContent = `KES ${monthly.toLocaleString()}`;
        if (estCostPct) estCostPct.textContent = `${pct}%`;
    }

    if (estUsers && estPrice) {
        estUsers.addEventListener("input", updateEstimator);
        estPrice.addEventListener("input", updateEstimator);
        updateEstimator();
    }

    // --- 6. MODAL HELPERS ---
    const customModal = document.getElementById("customModal");
    const modalTitle = document.getElementById("modalTitle");
    const modalMessage = document.getElementById("modalMessage");
    const closeModalBtn = document.getElementById("closeModalBtn");
    const demoModal = document.getElementById("demoModal");
    const enterpriseModal = document.getElementById("enterpriseModal");

    function openOverlay(el) {
        if (!el) return;
        el.classList.add("active");
        el.setAttribute("aria-hidden", "false");
    }

    function closeAllModals() {
        document.querySelectorAll(".modal-overlay.active").forEach((m) => {
            m.classList.remove("active");
            m.setAttribute("aria-hidden", "true");
        });
    }

    function openModal(title, message) {
        if (modalTitle) modalTitle.textContent = title;
        if (modalMessage) modalMessage.textContent = message;
        openOverlay(customModal);
    }

    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
        btn.addEventListener("click", closeAllModals);
    });

    if (closeModalBtn) closeModalBtn.addEventListener("click", closeAllModals);

    document.querySelectorAll(".modal-overlay").forEach((overlay) => {
        overlay.addEventListener("click", (e) => {
            if (e.target === overlay) closeAllModals();
        });
    });

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            closeAllModals();
        }
    });

    // --- 7. INTERACTIVE CAPTIVE PORTAL DEMO ---
    const demoBtn = document.getElementById("demoBtn");
    const demoPkgs = document.querySelectorAll(".demo-pkg");
    const demoPayBtn = document.getElementById("demoPayBtn");
    const demoStatus = document.getElementById("demoStatus");
    let selectedDemoPkg = "1 Hour — KES 20";

    if (demoBtn && demoModal) {
        demoBtn.addEventListener("click", () => {
            if (demoStatus) demoStatus.textContent = "";
            openOverlay(demoModal);
        });
    }

    demoPkgs.forEach((pkg) => {
        pkg.addEventListener("click", () => {
            demoPkgs.forEach((p) => p.classList.remove("selected"));
            pkg.classList.add("selected");
            selectedDemoPkg = pkg.getAttribute("data-demo-pkg") || "1 Hour — KES 20";
            if (demoStatus) demoStatus.textContent = `Selected: ${selectedDemoPkg}`;
        });
    });

    if (demoPayBtn && demoStatus) {
        demoPayBtn.addEventListener("click", () => {
            demoPayBtn.disabled = true;
            demoStatus.style.color = "#2563EB";
            demoStatus.textContent = "Sending M-Pesa STK Push to phone...";
            setTimeout(() => {
                demoStatus.style.color = "#059669";
                demoStatus.textContent = `Payment confirmed! Voucher #K8P4X9 active (${selectedDemoPkg}). Connected!`;
                demoPayBtn.disabled = false;
            }, 1200);
        });
    }

    // --- 8. ENTERPRISE QUOTE MODAL -> SAVE TO SUPPORT INBOX + WHATSAPP ---
    const enterpriseBtn = document.getElementById("enterpriseBtn");
    const enterpriseForm = document.getElementById("enterpriseForm");

    if (enterpriseBtn && enterpriseModal) {
        enterpriseBtn.addEventListener("click", () => openOverlay(enterpriseModal));
    }

    if (enterpriseForm) {
        enterpriseForm.addEventListener("submit", (e) => {
            e.preventDefault();
            const name = document.getElementById("entName").value.trim();
            const routers = document.getElementById("entRouters").value.trim();
            const notes = document.getElementById("entNotes").value.trim();

            fetch("https://api.ispconnect.co.ke/api/support/public/inquiry", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                keepalive: true,
                body: JSON.stringify({
                    source: "enterprise_quote",
                    sender_name: name,
                    plan_interest: "Enterprise Edition",
                    routers_info: routers,
                    subject: `Enterprise Quote — ${name}`,
                    message: `Routers/Sites: ${routers}${notes ? `\nNotes: ${notes}` : ""}`
                })
            }).catch(() => {});

            const msg = `Hi ISPConnect! I'm interested in the *Enterprise Edition (Full Single-ISP System Ownership)*.\n\n*Name/ISP:* ${name}\n*Routers/Sites:* ${routers}${notes ? `\n*Notes:* ${notes}` : ""}`;
            window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");

            enterpriseForm.reset();
            closeAllModals();
            openModal("Quote Request Sent", "Your Enterprise inquiry has been logged with our support team and opened in WhatsApp.");
        });
    }

    // --- 9. CONTACT FORM SUBMISSION -> SAVE TO SUPPORT INBOX + WHATSAPP ---
    const contactForm = document.getElementById("contactForm");
    if (contactForm) {
        contactForm.addEventListener("submit", (e) => {
            e.preventDefault();
            const name = document.getElementById("contactName").value.trim();
            const phone = document.getElementById("contactPhone").value.trim();
            const plan = document.getElementById("contactPlan").value;
            const message = document.getElementById("contactMessage").value.trim();

            fetch("https://api.ispconnect.co.ke/api/support/public/inquiry", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                keepalive: true,
                body: JSON.stringify({
                    source: "contact_form",
                    sender_name: name,
                    sender_phone: phone,
                    plan_interest: plan,
                    subject: `Contact Form — ${plan}`,
                    message: message
                })
            }).catch(() => {});

            const waText = `Hi ISPConnect!\n*Name:* ${name}\n*Phone:* ${phone}\n*Interested In:* ${plan}\n*Message:* ${message}`;
            window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(waText)}`, "_blank", "noopener");

            contactForm.reset();
            openModal("Message Sent", "Your message has been logged to our Support Desk and loaded into WhatsApp.");
        });
    }

    // --- 10. INTERACTIVE STEP-BY-STEP GUIDE MODAL ---
    const stepGuideModal = document.getElementById("stepGuideModal");
    const stepGuideBadge = document.getElementById("stepGuideBadge");
    const stepGuideTitle = document.getElementById("stepGuideTitle");
    const stepGuideImg = document.getElementById("stepGuideImg");
    const stepGuideImgFallback = document.getElementById("stepGuideImgFallback");
    const stepGuideList = document.getElementById("stepGuideList");
    const stepGuidePrev = document.getElementById("stepGuidePrev");
    const stepGuideNext = document.getElementById("stepGuideNext");

    const GUIDE_STEPS = [
        {
            badge: "STEP 1 OF 4",
            title: "Add Your MikroTik Router",
            image: "step-1.png",
            bullets: [
                "Log in to ISPConnect and open the MikroTik page.",
                "Click Add Router and give your site a simple name (e.g. Kisii_Main).",
                "Click Copy Script — your WireGuard, Hotspot & PPPoE config is generated automatically."
            ],
            nextLabel: "Next Step: Paste in WinBox →"
        },
        {
            badge: "STEP 2 OF 4",
            title: "Paste Your Script in WinBox",
            image: "step-2.png",
            bullets: [
                "Open WinBox on your PC and click New Terminal on the left menu.",
                "Right-click inside the terminal window and select Paste.",
                "Press Enter — Hotspot, PPPoE, walled garden, and RADIUS configure automatically."
            ],
            nextLabel: "Next Step: Customers Pay →"
        },
        {
            badge: "STEP 3 OF 4",
            title: "Customers Pay & Connect Instantly",
            image: "step-3.png",
            bullets: [
                "Customers connect to your Wi-Fi and your branded captive portal pops up.",
                "They tap a package, enter their M-Pesa number, and approve the STK Push PIN.",
                "Internet unlocks automatically within seconds — money settles straight to your Till/Paybill."
            ],
            nextLabel: "Next Step: Monitor & Scale →"
        },
        {
            badge: "STEP 4 OF 4",
            title: "Monitor & Scale from Any Phone",
            image: "step-4.png",
            bullets: [
                "Track daily M-Pesa revenue, live active sessions, and router health in real time.",
                "Manage Hotspot vouchers and monthly PPPoE home subscribers from one dashboard.",
                "Receive automatic SMS alerts for router outages or low wallet balances."
            ],
            nextLabel: "Start 14-Day Free Trial →"
        }
    ];

    let currentGuideStep = 0;

    if (stepGuideImg) {
        stepGuideImg.style.cursor = "zoom-in";
        stepGuideImg.title = "Click to view full size";
        stepGuideImg.addEventListener("click", () => {
            if (stepGuideImg.src) window.open(stepGuideImg.src, "_blank", "noopener");
        });
    }

    function renderGuideStep(index) {
        const step = GUIDE_STEPS[index];
        if (!step) return;
        currentGuideStep = index;

        if (stepGuideBadge) stepGuideBadge.textContent = step.badge;
        if (stepGuideTitle) stepGuideTitle.textContent = step.title;

        if (stepGuideImg && stepGuideImgFallback) {
            stepGuideImg.style.display = "block";
            stepGuideImgFallback.style.display = "none";
            stepGuideImg.alt = step.title;
            stepGuideImg.src = step.image;
            stepGuideImg.onerror = () => {
                stepGuideImg.style.display = "none";
                stepGuideImgFallback.style.display = "flex";
                stepGuideImgFallback.textContent = `Preview image (${step.image}) coming soon.`;
            };
        }

        if (stepGuideList) {
            stepGuideList.innerHTML = step.bullets
                .map((text, i) => `<li><span class="guide-num">${i + 1}</span><span>${text}</span></li>`)
                .join("");
        }

        if (stepGuidePrev) {
            stepGuidePrev.style.visibility = index === 0 ? "hidden" : "visible";
        }
        if (stepGuideNext) {
            stepGuideNext.textContent = step.nextLabel;
        }
    }

    document.querySelectorAll("[data-step-guide]").forEach((trigger) => {
        trigger.addEventListener("click", () => {
            const idx = Math.max(0, Math.min(GUIDE_STEPS.length - 1, Number(trigger.getAttribute("data-step-guide")) - 1));
            renderGuideStep(idx);
            openOverlay(stepGuideModal);
        });
    });

    if (stepGuidePrev) {
        stepGuidePrev.addEventListener("click", () => {
            if (currentGuideStep > 0) renderGuideStep(currentGuideStep - 1);
        });
    }

    if (stepGuideNext) {
        stepGuideNext.addEventListener("click", () => {
            if (currentGuideStep < GUIDE_STEPS.length - 1) {
                renderGuideStep(currentGuideStep + 1);
            } else {
                window.location.href = "register.html";
            }
        });
    }
});
