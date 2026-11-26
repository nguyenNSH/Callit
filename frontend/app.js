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
    $("who").textContent = short(account) + (holder ? " · Agent ID ✓" : " · no Agent ID");
    $("connect").textContent = "Connected";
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
    ["🌡️ Weather", "Will the max temperature in London on __ Dec 2026 be above 10°C?", "Yes", "No", "timeanddate.com — London weather history"],
    ["₿ Crypto price", "Will the BTC/USDT daily candle on __ Dec 2026 (UTC) close above 100,000?", "Yes", "No", "Binance spot, BTC/USDT 1D candle close"],
    ["⚽ Sports", "Will Team A beat Team B on __ Dec 2026?", "Team A wins", "Team A does not win", "Official result on the league website"],
    ["🍜 Just for fun", "Who arrives later to next week's meeting?", "I'm on time", "You're on time", "Both sides confirm"],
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
  async function loadList() {
    const box = $("list");
    try {
      const count = Number(A.decode(["uint256"], await call(A.encodeCall("tableCount()", [], [])))[0]);
      box.textContent = "";
      if (!count) { box.append(el("p", { class: "muted" }, "No tables yet. Open the first one!")); return; }
      const ids = [];
      for (let i = count - 1; i >= Math.max(0, count - 20); i--) ids.push(i);
      const tables = await Promise.all(ids.map(readTable));
      for (const t of tables) {
        if (hidden(t)) continue;
        box.append(el("div", { class: "tbl", onclick: () => (location.search = "?t=" + t.id) },
          el("div", { class: "q" }, "#" + t.id + " · " + t.question),
          el("span", { class: "pill s" + t.status }, STATUS[t.status]),
          el("span", { class: "pill" }, fmtBNB(t.stake)),
          el("span", { class: "muted" }, t.sideCreator + " vs " + t.sideOpponent)));
      }
    } catch (e) {
      box.textContent = "";
      box.append(el("p", { class: "muted" }, CFG.contract === ZERO ? "Contract address not set in config.js." : "Could not load data: " + e.message));
    }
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
    g.fillStyle = "#0f1115"; g.fillRect(0, 0, 1200, 630);
    g.fillStyle = "#f0b90b"; g.font = "bold 44px system-ui"; g.fillText(CFG.appName + " · Table #" + t.id, 60, 100);
    g.fillStyle = "#e8eaf0"; g.font = "bold 40px system-ui";
    const words = t.question.split(" "); let line = "", y = 190;
    for (const w of words) { if (g.measureText(line + w).width > 1080) { g.fillText(line, 60, y); line = ""; y += 52; if (y > 400) break; } line += w + " "; }
    if (y <= 400) g.fillText(line, 60, y);
    g.font = "32px system-ui"; g.fillStyle = "#9aa3b2";
    g.fillText(t.sideCreator + "  vs  " + t.sideOpponent, 60, 480);
    g.fillText(STATUS[t.status] + " · " + fmtBNB(t.stake) + " per side", 60, 530);
    if (t.winner !== ZERO) { g.fillStyle = "#3ecf8e"; g.fillText("Winner: " + short(t.winner), 60, 580); }
    return cv;
  }

  async function showDetail(id) {
    const box = $("detail");
    box.hidden = false;
    box.textContent = "Loading table #" + id + "…";
    let t;
    try { t = await readTable(id); } catch { box.textContent = "Table #" + id + " not found"; return; }
    const link = location.origin + location.pathname + "?t=" + t.id;
    const addr = (a) => (a === ZERO ? el("span", {}, "—") : el("a", { class: "addr", href: CFG.explorer + "/address/" + a, target: "_blank", rel: "noopener" }, a));
    box.textContent = "";
    box.append(
      el("h2", {}, "Table #" + t.id + " — " + STATUS[t.status]),
      el("p", { class: "q" }, t.question),
      el("div", { class: "kv" },
        el("div", {}, "Creator's side"), el("div", {}, t.sideCreator),
        el("div", {}, "Opponent's side"), el("div", {}, t.sideOpponent),
        el("div", {}, "Resolution source"), el("div", {}, t.source || "—"),
        el("div", {}, "Stake per side"), el("div", {}, fmtBNB(t.stake)),
        el("div", {}, "Creator"), el("div", {}, addr(t.creator)),
        el("div", {}, "Opponent"), el("div", {}, t.opponent === ZERO ? el("span", {}, "Open seat — any Agent ID holder can join") : addr(t.opponent)),
        el("div", {}, "Arbiter"), el("div", {}, addr(t.arbiter)),
        el("div", {}, "Join deadline"), el("div", {}, fmtTime(t.joinBy)),
        el("div", {}, "Resolves after"), el("div", {}, fmtTime(t.resolveAfter)),
        el("div", {}, "Win claimed by"), el("div", {}, addr(t.claimant)),
        el("div", {}, "Winner"), el("div", {}, addr(t.winner))
      )
    );
    const acts = actionsFor(t);
    const row = el("div", { class: "actions" });
    if (!account) row.append(el("button", { onclick: connect }, "Connect wallet to act"));
    for (const [label, fn] of acts) row.append(el("button", { onclick: async () => { if (await fn()) showDetail(id); } }, label));
    const tweet = "https://x.com/intent/post?text=" + encodeURIComponent("Who dares to take this challenge? " + t.question + " " + link);
    row.append(
      el("button", { class: "ghost", onclick: () => navigator.clipboard.writeText(link).then(() => toast("Link copied")) }, "Copy invite link"),
      el("a", { href: tweet, target: "_blank", rel: "noopener" }, el("button", { class: "ghost", type: "button" }, "Share on X"))
    );
    const cv = shareCard(t);
    row.append(el("button", { class: "ghost", onclick: () => { const a = el("a", { href: cv.toDataURL("image/png"), download: "agenttable-" + t.id + ".png" }); a.click(); } }, "Download card"));
    box.append(row, cv);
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
