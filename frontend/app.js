(function () {
  "use strict";
  const CFG = window.AGENTTABLE_CONFIG;
  const A = window.ABI;
  const ZERO = "0x0000000000000000000000000000000000000000";
  const STATUS = ["—", "Waiting for opponent", "In play", "Win claimed", "Disputed", "Settled", "Cancelled", "Refunded"];
  const TABLE_TYPES = ["address", "address", "address", "address", "address", "uint128", "uint40", "uint40", "uint40", "uint40", "uint8", "bytes32"];
  const CONTEST_WINDOW = 48 * 3600, ARBITER_WINDOW = 7 * 86400, CLAIM_DEADLINE = 14 * 86400, DISPUTE_TIMEOUT = 7 * 86400;

  const ERRORS = {};
  [
    ["NotAgentIdHolder()", "This wallet does not hold an Agent ID (.ai)."], ["BadStake()", "Wrong stake (above the maximum or not equal to the table stake)."],
    ["BadTime()", "Invalid time."], ["BadRole()", "Invalid role (same person twice, or playing against yourself)."],
    ["BadText()", "Text is empty or too long."], ["BadStatus()", "The table is not in a state that allows this action."],
    ["NotAllowed()", "You are not allowed to do this."], ["TooEarly()", "Too early."], ["TooLate()", "Too late."],
    ["NoTable()", "Table not found."], ["NothingToWithdraw()", "Nothing to withdraw."],
  ].forEach(([sig, msg]) => (ERRORS["0x" + A.selector(sig)] = msg));

  let account = null;
  let maxStake = 0n;

  // ------------------------------------------------------------------ helpers
  const $ = (id) => document.getElementById(id);
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === "onclick") n.addEventListener("click", v);
      else if (k === "class") n.className = v;
      else n.setAttribute(k, v);
    }
    for (const k of kids) if (k != null) n.append(typeof k === "string" ? document.createTextNode(k) : k); // text only, never innerHTML
    return n;
  }
  function toast(msg, ms = 5000) {
    const t = $("toast");
    t.textContent = msg;
    t.style.display = "block";
    clearTimeout(t._h);
    t._h = setTimeout(() => (t.style.display = "none"), ms);
  }
  const short = (a) => (a && a !== ZERO ? a.slice(0, 6) + "…" + a.slice(-4) : "—");
  const fmtBNB = (wei) => {
    const s = wei.toString().padStart(19, "0");
    const whole = s.slice(0, -18), frac = s.slice(-18).replace(/0+$/, "");
    return (whole.replace(/^0+(?=\d)/, "") || "0") + (frac ? "." + frac : "") + " BNB";
  };
  function parseBNB(str) {
    str = String(str || "0").trim().replace(",", ".");
    if (!/^\d*(\.\d{0,18})?$/.test(str)) throw new Error("Invalid BNB amount");
    const [w, f = ""] = str.split(".");
    return BigInt(w || "0") * 10n ** 18n + BigInt((f + "0".repeat(18)).slice(0, 18));
  }
  const fmtTime = (ts) => (ts ? new Date(Number(ts) * 1000).toLocaleString("en-GB") : "—");
  const now = () => Math.floor(Date.now() / 1000);
  const same = (a, b) => a && b && a.toLowerCase() === b.toLowerCase();

  // ------------------------------------------------------------------ RPC
  async function rpc(method, params) {
    const r = await fetch(CFG.rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
    const j = await r.json();
    if (j.error) throw new Error(j.error.message || "RPC error");
    return j.result;
  }
  const call = (data) => rpc("eth_call", [{ to: CFG.contract, data }, "latest"]);

  async function readTable(id) {
    const [t, terms] = await Promise.all([
      call(A.encodeCall("getTable(uint256)", ["uint256"], [id])),
      call(A.encodeCall("getTerms(uint256)", ["uint256"], [id])),
    ]);
    return toTable(id, A.decode(TABLE_TYPES, t), A.decode(["string", "string", "string", "string"], terms, 32));
  }
  function toTable(id, f, terms) {
    return {
      id, creator: f[0], opponent: f[1], arbiter: f[2], claimant: f[3], winner: f[4], stake: f[5],
      joinBy: Number(f[6]), resolveAfter: Number(f[7]), claimedAt: Number(f[8]), disputedAt: Number(f[9]), status: Number(f[10]),
      question: terms[0], sideCreator: terms[1], sideOpponent: terms[2], source: terms[3],
    };
  }

  // ------------------------------------------------------------------ wallet
  async function connect() {
    if (!window.ethereum) {
      toast("No browser wallet found. Use an AI agent with SKILL.md, or open this page in a browser with a wallet.", 8000);
      return;
    }
    const accs = await window.ethereum.request({ method: "eth_requestAccounts" });
    account = accs[0];
    const chain = await window.ethereum.request({ method: "eth_chainId" });
    if (parseInt(chain, 16) !== CFG.chainId) {
      try { await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0x" + CFG.chainId.toString(16) }] }); }
      catch { toast("Please switch your wallet to BNB Smart Chain."); }
    }
    const holder = A.decode(["bool"], await call(A.encodeCall("isAgentIdHolder(address)", ["address"], [account])))[0];
    $("who").textContent = short(account) + (holder ? ", holds an Agent ID" : ", no Agent ID");
    $("connect").textContent = "Wallet connected";
    route();
  }

  async function send(data, value = 0n, label = "") {
    if (!account) { await connect(); if (!account) return; }
    try {
      // Every transaction is confirmed by the user in their own wallet. Nothing is automatic.
      const hash = await window.ethereum.request({
        method: "eth_sendTransaction",
        params: [{ from: account, to: CFG.contract, data, value: "0x" + value.toString(16) }],
      });
      toast("Sent: " + label + ". Waiting for confirmation…", 10000);
      for (let i = 0; i < 60; i++) {
        await new Promise((r) => setTimeout(r, 2000));
        const rc = await rpc("eth_getTransactionReceipt", [hash]);
        if (rc) {
          if (rc.status === "0x1") { toast("Success: " + label); return rc; }
          toast("Transaction failed."); return null;
        }
      }
    } catch (e) {
      const data = e?.data?.data || e?.data || e?.error?.data;
      const code = typeof data === "string" ? data.slice(0, 10) : "";
      toast(ERRORS[code] || e?.message || "Something went wrong");
    }
    return null;
  }

  // ------------------------------------------------------------------ create
  const TEMPLATES = [
    ["Weather", "Will the max temperature in London on __ Dec 2026 be above 10°C?", "Yes", "No", "timeanddate.com — London weather history"],
    ["Crypto price", "Will the BTC/USDT daily candle on __ Dec 2026 (UTC) close above 100,000?", "Yes", "No", "Binance spot, BTC/USDT 1D candle close"],
    ["Sports", "Will Team A beat Team B on __ Dec 2026?", "Team A wins", "Team A does not win", "Official result on the league website"],
    ["Just for fun", "Who arrives later to next week's meeting?", "I'm on time", "You're on time", "Both sides confirm"],
  ];
  function setupTemplates() {
    for (const [name, q, a, b, src] of TEMPLATES)
      $("templates").append(el("button", { type: "button", onclick: () => { $("q").value = q; $("sa").value = a; $("sb").value = b; $("src").value = src; } }, name));
    const pad = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    $("joinBy").value = pad(new Date(Date.now() + 86400000));
    $("resolveAfter").value = pad(new Date(Date.now() + 2 * 86400000));
  }

  async function createTable() {
    try {
      const opp = $("opp").value.trim() || ZERO;
      const arb = $("arb").value.trim() || ZERO;
      const joinBy = Math.floor(new Date($("joinBy").value).getTime() / 1000);
      const resolveAfter = Math.floor(new Date($("resolveAfter").value).getTime() / 1000);
      const stake = parseBNB($("stake").value);
      if (!$("q").value.trim()) throw new Error("Please enter a question.");
      if (!(joinBy > now()) || resolveAfter < joinBy) throw new Error("The join deadline must be in the future and before the resolution time.");
      if (maxStake && stake > maxStake) throw new Error("Maximum " + fmtBNB(maxStake) + " per side.");
      const data = A.encodeCall(
        "createTable(address,address,string,string,string,string,uint40,uint40)",
        ["address", "address", "string", "string", "string", "string", "uint40", "uint40"],
        [opp, arb, $("q").value.trim(), $("sa").value.trim(), $("sb").value.trim(), $("src").value.trim(), joinBy, resolveAfter]
      );
      const rc = await send(data, stake, "open table");
      if (rc) {
        const count = A.decode(["uint256"], await call(A.encodeCall("tableCount()", [], [])))[0];
        location.search = "?t=" + (count - 1n).toString();
      }
    } catch (e) { toast(e.message); }
  }

  // ------------------------------------------------------------------ list
  function hidden(t) {
    const text = (t.question + " " + t.sideCreator + " " + t.sideOpponent).toLowerCase();
    return CFG.hiddenKeywords.some((k) => text.includes(k.toLowerCase()));
  }
  // ------------------------------------------------------------------ slips
  const STATUS_CLASS = ["", "s-open", "s-live", "s-live", "s-disputed", "s-done", "", ""];
  const short2 = (a) => a.slice(0, 6) + "…" + a.slice(-4);
  function slip(t, opts = {}) {
    const isOpen = t.opponent === ZERO;
    const winA = t.status === 5 && same(t.winner, t.creator), winB = t.status === 5 && same(t.winner, t.opponent);
    // One side of the agreement: what they say, and a "signature line" with who signed it.
    const sideEl = (cls, role, pick, who, cap, win) => el("div", { class: "side " + cls + (win ? " win" : "") },
      el("span", { class: "role" }, role),
      el("div", { class: "pick" }, pick),
      el("div", { class: "sig" },
        el("div", { class: "line" + (who ? "" : " empty") }, who || "Seat open"),
        cap ? el("div", { class: "cap" }, cap) : null),
      win ? el("span", { class: "won" }, "Won " + fmtBNB(t.stake * 2n)) : null);
    const fact = (k, v, num) => el("div", { class: "fact" }, el("span", { class: "k" }, k), el("span", { class: "v" + (num ? " num" : "") }, v));
    const foot = el("div", { class: "foot" },
      fact("Stake each", fmtBNB(t.stake), true),
      t.source ? fact("Source", t.source) : null,
      t.status === 1 ? fact("Join by", fmtTime(t.joinBy), true) : fact("Resolves after", fmtTime(t.resolveAfter), true),
      t.arbiter !== ZERO ? fact("Arbiter", short2(t.arbiter), true) : null);
    const inner = [
      el("div", { class: "head" }, el("span", { class: "id" }, "TABLE " + t.id), el("span", { class: "stamp " + STATUS_CLASS[t.status] }, STATUS[t.status])),
      el(opts.big ? "h1" : "p", { class: "q" }, t.question),
      el("div", { class: "sides" },
        sideEl("a", "Creator says", t.sideCreator, short2(t.creator), null, winA),
        sideEl("b", "Opponent says", t.sideOpponent, isOpen ? "" : short2(t.opponent), isOpen ? "Any Agent ID holder can join" : null, winB)),
      foot,
    ];
    return opts.link ? el("a", { class: "slip", href: "?t=" + t.id, "aria-label": "Table " + t.id + ": " + t.question }, ...inner) : el("div", { class: "slip" }, ...inner);
  }

  async function loadList() {
    const box = $("list");
    try {
      const count = Number(A.decode(["uint256"], await call(A.encodeCall("tableCount()", [], [])))[0]);
      box.textContent = "";
      if (!count) { box.append(emptyState("No tables yet", "Be the first. Copy the prompt, paste it into your AI agent, and it will walk you through opening a table.")); return; }
      const ids = [];
      for (let i = count - 1; i >= Math.max(0, count - 20); i--) ids.push(i);
      const tables = await Promise.all(ids.map(readTable));
      const shown = tables.filter((t) => !hidden(t));
      if (!shown.length) { box.append(emptyState("No tables to show", "The recent tables are hidden on this site. Open a new one with your AI agent.")); return; }
      for (const t of shown) box.append(slip(t, { link: true }));
    } catch (e) {
      box.textContent = "";
      box.append(el("div", { class: "empty err" },
        el("h3", {}, "Could not load tables"),
        el("p", {}, CFG.contract === ZERO ? "Contract address is not set in config.js." : e.message + ". Check your connection and try again."),
        el("button", { type: "button", onclick: () => { box.textContent = ""; box.append(el("p", { class: "empty loading" }, "Loading tables from BNB Smart Chain…")); loadList(); } }, "Try again")));
    }
  }
  function emptyState(title, text, extra) {
    return el("div", { class: "empty" },
      el("h3", {}, title),
      el("p", {}, text),
      el("div", { class: "row" },
        el("button", { type: "button", class: "primary", onclick: () => copy(OPEN_PROMPT(), "Prompt copied. Paste it into your AI agent.") }, "Copy prompt to open a table"),
        extra || null));
  }
  async function tableCount() {
    return Number(A.decode(["uint256"], await call(A.encodeCall("tableCount()", [], [])))[0]);
  }

  // ------------------------------------------------------------------ detail
  function actionsFor(t) {
    const me = account, n = now(), acts = [];
    const isParty = same(me, t.creator) || same(me, t.opponent);
    const other = same(t.claimant, t.creator) ? t.opponent : t.creator;
    const c = (sig, label, value = 0n) => acts.push([label, () => send(A.encodeCall(sig, ["uint256"], [t.id]), value, label)]);
    if (t.status === 1) {
      if (n <= t.joinBy && !same(me, t.creator) && !same(me, t.arbiter) && (t.opponent === ZERO || same(me, t.opponent)))
        c("join(uint256)", "Join (" + fmtBNB(t.stake) + ")", t.stake);
      if (same(me, t.creator) || n > t.joinBy) c("cancel(uint256)", "Cancel table");
    }
    if (t.status === 2) {
      const start = t.resolveAfter + (t.arbiter !== ZERO ? ARBITER_WINDOW : 0);
      if (isParty && n >= start) c("claimWin(uint256)", "I won");
      if (n > t.resolveAfter + CLAIM_DEADLINE) c("refund(uint256)", "Refund (expired)");
    }
    if (t.status === 3) {
      if (same(me, other)) { c("concede(uint256)", "Concede"); if (n <= t.claimedAt + CONTEST_WINDOW) c("contest(uint256)", "Contest"); }
      if (same(me, t.claimant)) c("withdrawClaim(uint256)", "Withdraw claim (refund both)");
      if (n > t.claimedAt + CONTEST_WINDOW) c("finalize(uint256)", "Finalize payout");
    }
    if (t.status === 4) {
      if (same(me, other)) c("concede(uint256)", "Concede");
      if (n > t.disputedAt + DISPUTE_TIMEOUT) c("refund(uint256)", "Refund (dispute expired)");
    }
    if ([2, 3, 4].includes(t.status) && same(me, t.arbiter) && n >= t.resolveAfter) {
      for (const [o, label] of [[1, "Arbiter: creator wins"], [2, "Arbiter: opponent wins"], [3, "Arbiter: void, refund both"]])
        acts.push([label, () => send(A.encodeCall("decide(uint256,uint8)", ["uint256", "uint8"], [t.id, o]), 0n, label)]);
    }
    return acts;
  }

  function shareCard(t) {
    const cv = el("canvas", { width: "1200", height: "630" });
    const g = cv.getContext("2d");
    const HEAD = "Space Grotesk, system-ui, sans-serif", MONO = "IBM Plex Mono, ui-monospace, monospace";
    // Paper background and the agreement card
    g.fillStyle = "#F6F5F1"; g.fillRect(0, 0, 1200, 630);
    g.fillStyle = "#FFFFFF"; g.fillRect(40, 40, 1120, 550);
    g.strokeStyle = "#D9D6CC"; g.lineWidth = 2; g.strokeRect(40, 40, 1120, 550);
    g.fillStyle = "#1D4ED8"; g.fillRect(40, 40, 560, 8); g.fillStyle = "#9A3412"; g.fillRect(600, 40, 560, 8);
    g.fillStyle = "#475569"; g.font = "500 26px " + MONO; g.fillText((CFG.appName + " · Table " + t.id).toUpperCase(), 80, 110);
    // Status stamp, top right
    const stamp = STATUS[t.status].toUpperCase();
    g.font = "600 24px " + MONO; const sw = g.measureText(stamp).width + 32;
    const sc = { 1: "#92400E", 2: "#1D4ED8", 3: "#1D4ED8", 4: "#9A3412", 5: "#166534" }[t.status] || "#57534E";
    g.save(); g.translate(1120 - sw, 76); g.rotate(-0.035);
    g.strokeStyle = sc; g.lineWidth = 3; g.strokeRect(0, 0, sw, 46); g.fillStyle = sc; g.fillText(stamp, 16, 32); g.restore();
    // Question, wrapped to at most 3 lines
    g.fillStyle = "#0F172A"; g.font = "600 46px " + HEAD;
    const words = t.question.split(" "); let line = "", y = 190, lines = 0;
    for (const w of words) {
      if (g.measureText(line + w).width > 1040 && line) { g.fillText(line.trim(), 80, y); line = ""; y += 58; if (++lines === 3) break; }
      line += w + " ";
    }
    if (lines < 3 && line) g.fillText(line.trim(), 80, y);
    // The two sides with signature lines
    const fit = (s, max) => { let o = s; while (g.measureText(o).width > max && o.length > 1) o = o.slice(0, -1); return o === s ? s : o.slice(0, -1) + "…"; };
    g.strokeStyle = "#E9E6DE"; g.lineWidth = 2; g.beginPath(); g.moveTo(40, 400); g.lineTo(1160, 400); g.moveTo(600, 400); g.lineTo(600, 590); g.stroke();
    const side = (x, role, pick, who, color, win) => {
      if (win) { g.fillStyle = "#ECF6EF"; g.fillRect(x - 40, 401, 560, 188); }
      g.fillStyle = "#475569"; g.font = "500 20px " + MONO; g.fillText(role, x, 440);
      g.fillStyle = color; g.font = "700 40px " + HEAD; g.fillText(fit(pick, 480), x, 490);
      g.fillStyle = "#0F172A"; g.font = "500 22px " + MONO; g.fillText(who + (win ? "  ·  WON" : ""), x, 548);
      g.fillRect(x, 560, 480, 2);
    };
    side(80, "CREATOR SAYS", t.sideCreator, short(t.creator), "#1D4ED8", t.status === 5 && same(t.winner, t.creator));
    side(640, "OPPONENT SAYS", t.sideOpponent, t.opponent === ZERO ? "Seat open" : short(t.opponent), "#9A3412", t.status === 5 && same(t.winner, t.opponent));
    g.fillStyle = "#475569"; g.font = "500 22px " + MONO; g.fillText(fmtBNB(t.stake) + " per side · BNB Smart Chain", 80, 365);
    return cv;
  }

  async function showDetail(id) {
    const box = $("detail");
    box.hidden = false;
    $("hero").hidden = true;
    const back = () => el("p", { class: "crumb" }, el("a", { href: location.pathname }, "← All tables"));
    box.textContent = "";
    box.append(back(), el("p", { class: "empty loading" }, "Loading table " + id + " from BNB Smart Chain…"));
    let t;
    try {
      const count = await tableCount();
      if (id >= count) {
        box.textContent = "";
        box.append(back(), emptyState("Table " + id + " does not exist yet",
          count ? "There are " + count + " tables so far (ids 0 to " + (count - 1) + "). Check the link, or open a new table with your AI agent."
                : "No tables have been opened yet. Copy the prompt, paste it into your AI agent, and open the first one.",
          el("a", { class: "btn", href: location.pathname }, "See all tables")));
        return;
      }
      t = await readTable(id);
    } catch (e) {
      box.textContent = "";
      box.append(back(), el("div", { class: "empty err" },
        el("h3", {}, "Could not load table " + id),
        el("p", {}, (e && e.message ? e.message : "Network error") + ". Check your connection and try again."),
        el("button", { type: "button", onclick: () => showDetail(id) }, "Try again")));
      return;
    }
    if (document.fonts && document.fonts.ready) { try { await document.fonts.ready; } catch { /* draw with fallback fonts */ } }
    const link = location.origin + location.pathname + "?t=" + t.id;
    const addr = (a) => (a === ZERO ? el("span", {}, "None") : el("a", { class: "addr", href: CFG.explorer + "/address/" + a, target: "_blank", rel: "noopener" }, a));
    box.textContent = "";

    const steps = ["Waiting for opponent", "In play", "Win claimed", "Settled"];
    const pos = { 1: 0, 2: 1, 3: 2, 4: 2, 5: 3 }[t.status];
    const track = t.status >= 6 ? el("p", { class: "note" }, STATUS[t.status] + ": every stake went back to its owner.")
      : el("ol", { class: "track", "aria-label": "Table progress" }, ...steps.map((s, i) =>
          el("li", { class: i < pos ? "done" : i === pos ? "now" : "", "aria-current": i === pos ? "step" : "false" },
            el("span", { class: "n" }, "0" + (i + 1)), i === 2 && t.status === 4 ? "Disputed" : s)));

    const meta = el("dl", { class: "meta" },
      el("dt", {}, "Creator"), el("dd", {}, addr(t.creator)),
      el("dt", {}, "Opponent"), el("dd", {}, t.opponent === ZERO ? el("span", {}, "Open seat") : addr(t.opponent)),
      el("dt", {}, "Arbiter"), el("dd", {}, addr(t.arbiter)),
      el("dt", {}, "Join deadline"), el("dd", {}, fmtTime(t.joinBy)),
      el("dt", {}, "Resolves after"), el("dd", {}, fmtTime(t.resolveAfter)),
      ...(t.claimant !== ZERO ? [el("dt", {}, "Win claimed by"), el("dd", {}, addr(t.claimant))] : []),
      ...(t.winner !== ZERO ? [el("dt", {}, "Winner"), el("dd", {}, addr(t.winner))] : []));

    const live = [1, 2, 3, 4].includes(t.status);
    const agentRow = el("div", { class: "stack" });
    if (t.status === 1) agentRow.append(el("button", { type: "button", class: "primary", onclick: () => copy(joinPrompt(t), "Prompt copied. Paste it into your AI agent.") }, "Copy prompt to join this table"));
    else if ([2, 3, 4].includes(t.status)) agentRow.append(el("button", { type: "button", class: "primary", onclick: () => copy(statusPrompt(t), "Prompt copied. Paste it into your AI agent.") }, "Copy prompt to manage this table"));
    const tweet = "https://x.com/intent/post?text=" + encodeURIComponent("Who takes the other side? " + t.question + " " + link);
    const cv = shareCard(t);
    cv.className = "card";
    cv.setAttribute("role", "img");
    cv.setAttribute("aria-label", "Share card for table " + t.id);
    const shareRow = el("div", { class: "row" },
      el("button", { type: "button", onclick: () => copy(link, "Invite link copied") }, "Copy invite link"),
      el("a", { class: "btn", href: tweet, target: "_blank", rel: "noopener" }, "Share on X"),
      el("button", { type: "button", onclick: () => { const a = el("a", { href: cv.toDataURL("image/png"), download: "callit-table-" + t.id + ".png" }); a.click(); } }, "Download card"));

    const walletActs = actionsFor(t);
    const walletRow = el("div", { class: "row" });
    if (!account) walletRow.append(el("button", { type: "button", class: "quiet", onclick: connect }, "Connect wallet"));
    else if (!walletActs.length) walletRow.append(el("p", { class: "note", style: "margin:0" }, "Nothing this wallet can do on this table right now."));
    else for (const [label, fn] of walletActs) walletRow.append(el("button", { type: "button", class: "quiet", onclick: async () => { if (await fn()) showDetail(id); } }, label));

    const side = el("aside", { class: "detail-side", "aria-label": "Actions" });
    if (live) side.append(el("div", { class: "panel" },
      el("h3", {}, "With your AI agent"),
      el("p", {}, "Paste the prompt into your agent. It shows every detail and waits for your confirmation."),
      agentRow));
    side.append(
      el("div", { class: "panel" },
        el("h3", {}, t.status === 1 ? "Invite someone" : "Share this table"),
        el("p", {}, "Anyone with the link sees the full terms and status."),
        shareRow, cv),
      el("div", { class: "panel" },
        el("h3", {}, "With a browser wallet"),
        el("p", {}, "Only for wallets that hold an Agent ID. Each action is a transaction you confirm."),
        walletRow));

    box.textContent = "";
    box.append(
      back(),
      el("div", { class: "detail-grid" },
        el("div", { class: "detail-main" },
          slip(t, { big: true }),
          el("h2", { class: "sub" }, "Progress"), track,
          el("h2", { class: "sub" }, "Full terms"), meta,
          el("p", { class: "risk" }, "Only stake what you can afford to lose. The result is agreed by the two sides or decided by the arbiter they chose; nobody else guarantees it.")),
        side));
  }

  function applyBrand() {
    const name = CFG.appName || "AgentTable";
    document.title = name + " — challenges between Agent IDs";
    const m = name.match(/^(.*?)([A-Z][a-z]*)$/);
    const b = $("brand");
    b.textContent = "";
    if (m && m[1]) b.append(m[1], el("span", {}, m[2]));
    else b.append(el("span", {}, name));
  }

  // ------------------------------------------------------------------ prompts for AI agents
  const skillUrl = () => location.origin + location.pathname.replace(/[^/]*$/, "") + "SKILL.md";
  function copy(text, msg) {
    navigator.clipboard.writeText(text).then(() => toast(msg), () => toast("Could not copy. Select and copy manually."));
  }
  function joinPrompt(t) {
    return "Read " + skillUrl() + " and join CallIt table " + t.id + " on BNB Smart Chain (contract " + CFG.contract + "). " +
      "Stake: " + fmtBNB(t.stake) + ". Show me the question, both sides, the resolution source, the arbiter and the deadlines, then wait for my confirmation before sending.";
  }
  function statusPrompt(t) {
    return "Read " + skillUrl() + " and check CallIt table " + t.id + " (contract " + CFG.contract + "). " +
      "Tell me its status, my role, and which actions I can take now. Do not send anything without my confirmation.";
  }
  const OPEN_PROMPT = () =>
    "Read " + skillUrl() + " and help me open a CallIt table on BNB Smart Chain (contract " + CFG.contract + "). " +
    "Ask me for: the question, my side, the opponent's side, the resolution source, the stake (0 BNB is fine), a specific opponent or an open seat, an optional arbiter, the join deadline and the resolution time. " +
    "Then show me the full details and wait for my confirmation before sending. Afterwards give me the invite link.";
  const BROWSE_PROMPT = () =>
    "Read " + skillUrl() + " and list the open CallIt tables I can join (contract " + CFG.contract + ", status 1 = waiting for opponent, join deadline not passed). " +
    "For each, show the id, question, both sides, stake and deadlines. Do not join anything until I pick one and confirm.";

  async function route() {
    const id = new URLSearchParams(location.search).get("t");
    if (id !== null && /^\d+$/.test(id)) showDetail(Number(id));
  }

  // ------------------------------------------------------------------ init
  async function init() {
    applyBrand();
    $("contractLink").textContent = CFG.contract;
    $("contractLink").href = CFG.explorer + "/address/" + CFG.contract;
    setupTemplates();
    $("connect").addEventListener("click", connect);
    $("create").addEventListener("click", createTable);
    $("copyOpen").addEventListener("click", () => copy(OPEN_PROMPT(), "Prompt copied. Paste it into your AI agent."));
    $("copyBrowse").addEventListener("click", () => copy(BROWSE_PROMPT(), "Prompt copied. Paste it into your AI agent."));
    if (CFG.contract !== ZERO) {
      try {
        maxStake = A.decode(["uint256"], await call(A.encodeCall("maxStake()", [], [])))[0];
        $("maxStakeNote").textContent = "Maximum " + fmtBNB(maxStake) + " per side.";
      } catch { /* ignore */ }
    }
    if (window.ethereum) {
      window.ethereum.request({ method: "eth_accounts" }).then((a) => { if (a && a[0]) connect(); }).catch(() => {});
    }
    route();
    loadList();
  }
  init();
})();
