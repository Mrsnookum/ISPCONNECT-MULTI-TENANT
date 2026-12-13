(() => {
    const API_BASE = "https://api.ispconnect.co.ke/api/copilot";
    const ispToken = localStorage.getItem("isp_token");
    if (!ispToken) return;

    const history = [];
    let isSending = false;
    let isOpen = false;

    const style = document.createElement("style");
    style.textContent = `
        #ispAiFab {
            position: fixed;
            right: 20px;
            bottom: 20px;
            z-index: 9990;
            display: inline-flex;
            align-items: center;
            gap: 8px;
            padding: 11px 16px;
            border: none;
            border-radius: 999px;
            background: linear-gradient(135deg, #00B37E 0%, #007BFF 100%);
            color: #FFFFFF;
            font-family: inherit;
            font-size: 13.5px;
            font-weight: 600;
            cursor: pointer;
            box-shadow: 0 8px 22px rgba(0, 123, 255, 0.28);
            transition: transform 0.16s ease, box-shadow 0.16s ease;
        }
        #ispAiFab:hover {
            transform: translateY(-2px);
            box-shadow: 0 12px 26px rgba(0, 123, 255, 0.36);
        }
        #ispAiPopup {
            position: fixed;
            right: 20px;
            bottom: 74px;
            width: 375px;
            height: 520px;
            max-height: calc(100dvh - 100px);
            background: #FFFFFF;
            border: 1px solid #E2E8F0;
            border-radius: 16px;
            z-index: 9992;
            display: flex;
            flex-direction: column;
            box-shadow: 0 18px 45px rgba(15, 23, 42, 0.18);
            opacity: 0;
            transform: translateY(12px) scale(0.97);
            pointer-events: none;
            transition: opacity 0.18s ease, transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
            font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif;
            overflow: hidden;
        }
        #ispAiPopup.open {
            opacity: 1;
            transform: translateY(0) scale(1);
            pointer-events: auto;
        }
        @media (max-width: 640px) {
            #ispAiFab {
                right: 14px;
                bottom: 14px;
                padding: 10px 14px;
                font-size: 13px;
            }
            #ispAiPopup {
                right: 12px;
                left: 12px;
                bottom: 66px;
                width: auto;
                height: 66dvh;
                max-height: 520px;
                border-radius: 16px;
            }
        }
        .ai-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 12px 14px;
            border-bottom: 1px solid #E2E8F0;
            background: #F8FAFC;
        }
        .ai-title-wrap {
            display: flex;
            align-items: center;
            gap: 9px;
        }
        .ai-badge {
            width: 30px;
            height: 30px;
            border-radius: 9px;
            background: linear-gradient(135deg, #00B37E, #007BFF);
            color: #FFFFFF;
            display: flex;
            align-items: center;
            justify-content: center;
            font-weight: 700;
            font-size: 13px;
        }
        .ai-title {
            font-size: 14px;
            font-weight: 700;
            color: #0F172A;
            margin: 0;
        }
        .ai-subtitle {
            font-size: 11.5px;
            color: #64748B;
            margin: 1px 0 0;
        }
        .ai-header-actions {
            display: flex;
            gap: 5px;
        }
        .ai-icon-btn {
            border: 1px solid #E2E8F0;
            background: #FFFFFF;
            color: #475569;
            border-radius: 8px;
            width: 28px;
            height: 28px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            font-size: 13px;
        }
        .ai-icon-btn:hover { background: #F1F5F9; color: #0F172A; }
        .ai-messages {
            flex: 1;
            overflow-y: auto;
            padding: 12px;
            display: flex;
            flex-direction: column;
            gap: 9px;
            background: #FFFFFF;
        }
        .ai-msg {
            max-width: 90%;
            padding: 9px 12px;
            border-radius: 13px;
            font-size: 13px;
            line-height: 1.5;
            word-wrap: break-word;
        }
        .ai-msg.user {
            align-self: flex-end;
            background: #007BFF;
            color: #FFFFFF;
            border-bottom-right-radius: 4px;
        }
        .ai-msg.assistant {
            align-self: flex-start;
            background: #F8FAFC;
            color: #1E293B;
            border: 1px solid #E2E8F0;
            border-bottom-left-radius: 4px;
        }
        .ai-msg.assistant code {
            background: #E2E8F0;
            color: #0F172A;
            padding: 1px 5px;
            border-radius: 5px;
            font-size: 11.5px;
            font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        }
        .ai-code-block {
            position: relative;
            margin: 6px 0;
            background: #0F172A;
            color: #E2E8F0;
            border-radius: 9px;
            padding: 9px 10px;
            font-size: 11.5px;
            font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
            overflow-x: auto;
        }
        .ai-copy-btn {
            position: absolute;
            top: 5px;
            right: 5px;
            border: 1px solid rgba(255,255,255,0.2);
            background: rgba(255,255,255,0.1);
            color: #E2E8F0;
            border-radius: 5px;
            padding: 2px 7px;
            font-size: 10.5px;
            cursor: pointer;
        }
        .ai-table-wrap {
            overflow-x: auto;
            margin: 6px 0;
            border: 1px solid #E2E8F0;
            border-radius: 8px;
            background: #FFFFFF;
        }
        .ai-table {
            width: 100%;
            border-collapse: collapse;
            font-size: 11.5px;
            text-align: left;
        }
        .ai-table th {
            background: #F1F5F9;
            color: #334155;
            font-weight: 600;
            padding: 6px 8px;
            border-bottom: 1px solid #E2E8F0;
            white-space: nowrap;
        }
        .ai-table td {
            padding: 6px 8px;
            border-bottom: 1px solid #F1F5F9;
            color: #1E293B;
        }
        .ai-table tr:last-child td { border-bottom: none; }
        .ai-chips {
            display: flex;
            flex-wrap: wrap;
            gap: 6px;
            padding: 0 12px 9px;
        }
        .ai-chips.hidden { display: none; }
        .ai-chip {
            border: 1px solid #CBD5E1;
            background: #F8FAFC;
            color: #334155;
            border-radius: 999px;
            padding: 5px 10px;
            font-size: 11.5px;
            font-weight: 500;
            cursor: pointer;
        }
        .ai-chip:hover {
            border-color: #007BFF;
            color: #007BFF;
            background: #EFF6FF;
        }
        .ai-action-card {
            margin-top: 8px;
            border: 1px solid #BFDBFE;
            background: #EFF6FF;
            border-radius: 10px;
            padding: 10px;
        }
        .ai-action-title {
            font-size: 12.5px;
            font-weight: 700;
            color: #1E3A8A;
            margin: 0 0 6px;
        }
        .ai-action-params {
            display: grid;
            grid-template-columns: auto 1fr;
            gap: 3px 8px;
            font-size: 11.5px;
            color: #1E293B;
            margin-bottom: 9px;
        }
        .ai-action-key {
            color: #64748B;
            font-weight: 600;
            text-transform: capitalize;
        }
        .ai-action-btns { display: flex; gap: 6px; }
        .ai-btn-confirm {
            flex: 1;
            border: none;
            background: #00B37E;
            color: #FFFFFF;
            font-weight: 600;
            font-size: 12px;
            padding: 7px 10px;
            border-radius: 7px;
            cursor: pointer;
        }
        .ai-btn-confirm:hover { background: #009B6D; }
        .ai-btn-confirm:disabled { opacity: 0.6; cursor: not-allowed; }
        .ai-btn-cancel {
            border: 1px solid #CBD5E1;
            background: #FFFFFF;
            color: #475569;
            font-weight: 600;
            font-size: 12px;
            padding: 7px 10px;
            border-radius: 7px;
            cursor: pointer;
        }
        .ai-input-bar {
            display: flex;
            gap: 7px;
            padding: 10px 12px;
            border-top: 1px solid #E2E8F0;
            background: #FFFFFF;
        }
        #ispAiInput {
            flex: 1;
            border: 1px solid #CBD5E1;
            border-radius: 9px;
            padding: 8px 10px;
            font-size: 13px;
            font-family: inherit;
            outline: none;
            resize: none;
            max-height: 90px;
        }
        #ispAiInput:focus {
            border-color: #007BFF;
            box-shadow: 0 0 0 3px rgba(0, 123, 255, 0.12);
        }
        #ispAiSend {
            border: none;
            border-radius: 9px;
            background: #007BFF;
            color: #FFFFFF;
            padding: 0 14px;
            font-weight: 600;
            font-size: 13px;
            cursor: pointer;
        }
        #ispAiSend:disabled { opacity: 0.55; cursor: not-allowed; }
        .ai-typing { font-size: 12px; color: #64748B; font-style: italic; }
    `;
    document.head.appendChild(style);

    const fab = document.createElement("button");
    fab.id = "ispAiFab";
    fab.type = "button";
    fab.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z"/></svg><span>ISPConnect AI</span>`;

    const popup = document.createElement("section");
    popup.id = "ispAiPopup";
    popup.innerHTML = `
        <div class="ai-header">
            <div class="ai-title-wrap">
                <div class="ai-badge">AI</div>
                <div>
                    <p class="ai-title">ISPConnect AI</p>
                    <p class="ai-subtitle" id="aiQuotaLabel">Network & Billing Assistant</p>
                </div>
            </div>
            <div class="ai-header-actions">
                <button class="ai-icon-btn" id="aiClearBtn" title="New chat">↺</button>
                <button class="ai-icon-btn" id="aiCloseBtn" title="Minimize">✕</button>
            </div>
        </div>
        <div class="ai-messages" id="aiMessages"></div>
        <div class="ai-chips" id="aiChips">
            <button class="ai-chip" data-prompt="How much did each router make today?">Today's revenue</button>
            <button class="ai-chip" data-prompt="Check router health and recent errors.">Router health</button>
            <button class="ai-chip" data-prompt="Why did payments fail in the last 24h?">Failed payments</button>
            <button class="ai-chip" data-prompt="Create a 3 hour 30 KES package.">Create package</button>
        </div>
        <div class="ai-input-bar">
            <textarea id="ispAiInput" rows="1" maxlength="400" placeholder="Ask or give a task..."></textarea>
            <button id="ispAiSend" type="button">Send</button>
        </div>
    `;

    document.body.appendChild(fab);
    document.body.appendChild(popup);

    const messagesEl = document.getElementById("aiMessages");
    const inputEl = document.getElementById("ispAiInput");
    const sendBtn = document.getElementById("ispAiSend");
    const chipsEl = document.getElementById("aiChips");
    const quotaLabel = document.getElementById("aiQuotaLabel");

    function setOpen(next) {
        isOpen = next;
        popup.classList.toggle("open", isOpen);
        if (isOpen) setTimeout(() => inputEl.focus(), 160);
    }

    fab.addEventListener("click", () => setOpen(!isOpen));
    document.getElementById("aiCloseBtn").addEventListener("click", () => setOpen(false));
    document.getElementById("aiClearBtn").addEventListener("click", () => {
        history.length = 0;
        messagesEl.innerHTML = "";
        chipsEl.classList.remove("hidden");
        addWelcome();
    });

    function escapeHtml(str) {
        return String(str || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");
    }

    function formatParamValue(k, v) {
        if (k === "duration_seconds") {
            const s = Number(v || 0);
            if (s >= 86400) return `${(s / 86400).toFixed(s % 86400 ? 1 : 0)} day(s)`;
            if (s >= 3600) return `${(s / 3600).toFixed(s % 3600 ? 1 : 0)} hr(s)`;
            return `${Math.round(s / 60)} min`;
        }
        if (k.endsWith("_kbps")) return `${(Number(v || 0) / 1024).toFixed(1)} Mbps`;
        if (k === "price") return `KES ${v}`;
        if (typeof v === "boolean") return v ? "Yes" : "No";
        return String(v);
    }

    function formatMarkdown(text) {
        const blocks = [];
        let safe = escapeHtml(text).replace(/```[\w-]*\n?([\s\S]*?)```/g, (_, code) => {
            const idx = blocks.length;
            blocks.push(code.trim());
            return `__CODE_BLOCK_${idx}__`;
        });

        const fmtInline = (s) => s
            .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
            .replace(/`([^`]+)`/g, "<code>$1</code>");

        const tables = [];
        safe = safe.replace(/((?:^\|.+\|\s*$\n?){2,})/gm, (match) => {
            const lines = match.trim().split("\n").map(l => l.trim()).filter(Boolean);
            if (lines.length < 2 || !/^\|[\s\-:|]+\|$/.test(lines[1])) return match;
            const parseRow = (line) => line.replace(/^\||\|$/g, "").split("|").map(c => fmtInline(c.trim()));
            const headers = parseRow(lines[0]);
            const bodyRows = lines.slice(2).map(parseRow);
            const thead = `<thead><tr>${headers.map(h => `<th>${h}</th>`).join("")}</tr></thead>`;
            const tbody = `<tbody>${bodyRows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody>`;
            const idx = tables.length;
            tables.push(`<div class="ai-table-wrap"><table class="ai-table">${thead}${tbody}</table></div>`);
            return `__TABLE_${idx}__`;
        });

        safe = fmtInline(safe).replace(/\n/g, "<br>");

        tables.forEach((html, idx) => {
            safe = safe.replace(new RegExp(`(__TABLE_${idx}__)(<br>)?`, "g"), html);
        });
        blocks.forEach((code, idx) => {
            safe = safe.replace(
                `__CODE_BLOCK_${idx}__`,
                `<div class="ai-code-block"><button class="ai-copy-btn" data-copy="${encodeURIComponent(code)}">Copy</button><pre style="margin:0;white-space:pre-wrap;">${code}</pre></div>`
            );
        });
        return safe;
    }

    messagesEl.addEventListener("click", (e) => {
        const btn = e.target.closest(".ai-copy-btn");
        if (btn) {
            navigator.clipboard.writeText(decodeURIComponent(btn.getAttribute("data-copy") || "")).then(() => {
                btn.textContent = "Copied";
                setTimeout(() => (btn.textContent = "Copy"), 1400);
            });
        }
    });

    function appendMessage(role, text, proposedAction = null) {
        const bubble = document.createElement("div");
        bubble.className = `ai-msg ${role}`;
        bubble.innerHTML = role === "assistant" ? formatMarkdown(text) : escapeHtml(text).replace(/\n/g, "<br>");

        if (proposedAction && proposedAction.action) {
            const card = document.createElement("div");
            card.className = "ai-action-card";

            const rows = Object.entries(proposedAction.params || {})
                .filter(([, v]) => v !== null && v !== undefined && v !== "")
                .map(([k, v]) => `<div class="ai-action-key">${escapeHtml(k.replace(/_/g, " "))}</div><div>${escapeHtml(formatParamValue(k, v))}</div>`)
                .join("");

            card.innerHTML = `
                <div class="ai-action-title">⚡ ${escapeHtml(proposedAction.title || proposedAction.action)}</div>
                <div class="ai-action-params">${rows}</div>
                <div class="ai-action-btns">
                    <button type="button" class="ai-btn-confirm">Confirm & Run</button>
                    <button type="button" class="ai-btn-cancel">Cancel</button>
                </div>
            `;

            const confirmBtn = card.querySelector(".ai-btn-confirm");
            const cancelBtn = card.querySelector(".ai-btn-cancel");

            cancelBtn.addEventListener("click", () => {
                card.innerHTML = `<div style="font-size:12px;color:#64748B;">Cancelled.</div>`;
            });

            confirmBtn.addEventListener("click", async () => {
                confirmBtn.disabled = true;
                confirmBtn.textContent = "Running...";
                cancelBtn.style.display = "none";
                try {
                    const res = await fetch(`${API_BASE}/execute`, {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${ispToken}`,
                        },
                        body: JSON.stringify({
                            action: proposedAction.action,
                            params: proposedAction.params || {},
                        }),
                    });
                    const data = await res.json();
                    if (!res.ok) throw new Error(data.detail || "Action failed");
                    card.innerHTML = `<div style="font-size:12px;color:#065F46;font-weight:600;">✅ ${escapeHtml(data.message || "Done")}</div>`;
                } catch (err) {
                    card.innerHTML = `<div style="font-size:12px;color:#B91C1C;font-weight:600;">❌ ${escapeHtml(err.message)}</div>`;
                }
            });

            bubble.appendChild(card);
        }

        messagesEl.appendChild(bubble);
        messagesEl.scrollTop = messagesEl.scrollHeight;
    }

    function addWelcome() {
        appendMessage(
            "assistant",
            "Hi! I'm **ISPConnect AI**. Ask about your routers, M-Pesa revenue, or customers—or tell me to create packages (with FUP), generate vouchers, or extend a user's time."
        );
    }

    async function sendMessage(text) {
        const clean = (text || "").trim();
        if (!clean || isSending) return;
        isSending = true;
        sendBtn.disabled = true;
        inputEl.value = "";
        chipsEl.classList.add("hidden");

        appendMessage("user", clean);
        const typing = document.createElement("div");
        typing.className = "ai-msg assistant ai-typing";
        typing.textContent = "Working...";
        messagesEl.appendChild(typing);
        messagesEl.scrollTop = messagesEl.scrollHeight;

        try {
            const res = await fetch(`${API_BASE}/chat`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${ispToken}`,
                },
                body: JSON.stringify({
                    message: clean,
                    history: history.slice(-4),
                }),
            });
            const data = await res.json();
            typing.remove();
            if (!res.ok) throw new Error(data.detail || "Request failed");

            if (typeof data.remaining_today === "number" && quotaLabel) {
                quotaLabel.textContent = `Network & Billing • ${data.remaining_today} left today`;
            }

            const reply = data.reply || "Done.";
            history.push({ role: "user", content: clean });
            history.push({ role: "assistant", content: reply });
            appendMessage("assistant", reply, data.proposed_action || null);
        } catch (err) {
            typing.remove();
            appendMessage("assistant", `⚠️ ${err.message}`);
        } finally {
            isSending = false;
            sendBtn.disabled = false;
            inputEl.focus();
        }
    }

    sendBtn.addEventListener("click", () => sendMessage(inputEl.value));
    inputEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            sendMessage(inputEl.value);
        }
    });
    chipsEl.addEventListener("click", (e) => {
        const chip = e.target.closest(".ai-chip");
        if (chip) sendMessage(chip.getAttribute("data-prompt"));
    });

    addWelcome();
})();