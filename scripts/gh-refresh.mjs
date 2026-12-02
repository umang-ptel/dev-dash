#!/usr/bin/env node
// Dev Dash GitHub refresh for a Windows scheduled task (or cron).
// Collects the snapshot/github document with the gh CLI (no Claude). When it changed (at most every
// MIN_GAP_MIN) or HEARTBEAT_MIN passed, Claude Code (Haiku) copies it to a OneDrive file that the
// dashboard reads through its Microsoft 365 connector. Unchanged checks cost nothing.
// Usage: node scripts/gh-refresh.mjs [--force] [--dry-run]
//
// PLATFORM: built and tested on Windows only (Task Scheduler + gh-refresh-hidden.vbs). The script is plain
// Node and needs `gh` (logged in) and `claude` on PATH, so it may work elsewhere, but that is untested.
// Note for AI agents setting this up on macOS/Linux: don't assume. Tell the user it's untested on their OS
// and ask whether to schedule it with cron/launchd or skip it. If it fails on any OS, stop and ask the user.
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const INTERVAL_MIN = 5;    // how often Task Scheduler runs this (informational; set in the task)
const MIN_GAP_MIN = 10;    // at most one change-upload per 10 minutes
const HEARTBEAT_MIN = 60;  // upload at least hourly so the dashboard can show the task is alive
const DIR = join(homedir(), ".claude", "dev-dash");
const CFG = JSON.parse(readFileSync(join(DIR, "config.json"), "utf8"));
const OUT = join(DIR, "github.snapshot.json");
const STATE = join(DIR, "github.state.json");
const LOG = join(DIR, "gh-refresh.log");
const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = new Set(process.argv.slice(2));
const log = (m) => { const line = new Date().toISOString() + " " + m; console.log(line); try { appendFileSync(LOG, line + "\n"); } catch {} };

const gh = (...a) => JSON.parse(execFileSync("gh", a, { encoding: "utf8", maxBuffer: 64 << 20, windowsHide: true }) || "null");
const login = CFG.github.login;
const ignore = new Set((CFG.github.ignoreAuthors || []).map((s) => s.replace(/^app\//, "")));
const isBot = (l) => !l || ignore.has(l) || /\[bot\]$|^(cursor|copilot|github-actions|dependabot)/i.test(l);

function checks(rollup) {
  const c = { pass: 0, fail: 0, pending: 0 };
  for (const x of rollup || []) {
    const s = x.conclusion || x.state || "";
    if (/SUCCESS|NEUTRAL|SKIPPED/.test(s)) c.pass++; else if (/FAILURE|ERROR|CANCELLED|TIMED_OUT|ACTION_REQUIRED/.test(s)) c.fail++; else c.pending++;
  }
  return c;
}

function collect() {
  const mine = gh("search", "prs", "--author=@me", "--state=open", "--json", "number,title,repository,url,updatedAt,createdAt,isDraft", "--limit", "30").map((p) => {
    const repo = p.repository.nameWithOwner;
    const d = gh("pr", "view", String(p.number), "-R", repo, "--json", "reviewDecision,statusCheckRollup,mergeable,additions,deletions,comments,headRefName");
    return { repo, number: p.number, title: p.title, url: p.url, draft: p.isDraft, createdAt: p.createdAt, updatedAt: p.updatedAt,
      review: d.reviewDecision || "", checks: checks(d.statusCheckRollup), mergeable: d.mergeable, additions: d.additions, deletions: d.deletions,
      comments: (d.comments || []).length, branch: d.headRefName };
  });
  const rr = gh("search", "prs", "--review-requested=@me", "--state=open", "--json", "number,title,repository,url,author,createdAt,updatedAt", "--limit", "30");
  const rrUrls = new Set(rr.map((p) => p.url));
  const team = [];
  for (const repo of CFG.github.teamRepos || []) {
    for (const p of gh("pr", "list", "-R", repo, "--state", "open", "--limit", "100", "--json", "number,title,author,createdAt,updatedAt,isDraft,url,reviews,reviewRequests")) {
      const a = p.author && p.author.login;
      if (a === login || isBot(a) || (p.author && p.author.is_bot)) continue;
      const by = new Map();
      for (const r of p.reviews || []) {
        const l = r.author && r.author.login;
        if (!l || l === a || isBot(l)) continue;
        if (r.state === "APPROVED" || r.state === "CHANGES_REQUESTED") by.set(l, r.state); else if (!by.has(l) && r.state === "COMMENTED") by.set(l, "COMMENTED");
      }
      team.push({ repo, number: p.number, title: p.title, url: p.url, author: a, draft: p.isDraft, createdAt: p.createdAt, updatedAt: p.updatedAt,
        requestedFromMe: rrUrls.has(p.url) || (p.reviewRequests || []).some((x) => x.login === login),
        reviewers: [...by].map(([l, state]) => ({ login: l, state })) });
    }
  }
  const since = Date.now() - (CFG.github.mergedLookbackDays || 10) * 864e5;
  const merged = gh("search", "prs", "--author=@me", "--merged", "--sort", "updated", "--json", "number,title,repository,url,closedAt", "--limit", "15")
    .filter((p) => new Date(p.closedAt) >= since)
    .map((p) => {
      const repo = p.repository.nameWithOwner;
      let branch = ""; try { branch = gh("pr", "view", String(p.number), "-R", repo, "--json", "headRefName").headRefName || ""; } catch {}
      return { repo, number: p.number, title: p.title, url: p.url, mergedAt: p.closedAt, branch };
    });
  // Open "QA Build" PRs in the team repos, with every ticket key in their title, body and commits (the Sprint tab
  // suggests QA Ready for those tickets). Title match from config.github.qaBuildTitle, default "QA Build".
  const KEY = /\b[A-Z][A-Z0-9]{1,9}-\d{1,7}\b/g, qaTitle = CFG.github.qaBuildTitle || "QA Build";
  const qaBuild = [];
  for (const repo of CFG.github.teamRepos || []) {
    for (const p of gh("pr", "list", "-R", repo, "--state", "open", "--search", `"${qaTitle}" in:title`, "--limit", "5", "--json", "number,title,url,body,commits")) {
      const text = [p.title, p.body, ...(p.commits || []).map((c) => c.messageHeadline + " " + (c.messageBody || ""))].join("\n");
      qaBuild.push({ repo, number: p.number, title: p.title, url: p.url, keys: [...new Set(text.toUpperCase().match(KEY) || [])] });
    }
  }
  return { login, mine,
    reviewRequests: rr.map((p) => ({ repo: p.repository.nameWithOwner, number: p.number, title: p.title, url: p.url, author: p.author && p.author.login, createdAt: p.createdAt, updatedAt: p.updatedAt })),
    team, merged, qaBuild };
}

function uploadRelay(text) {
  // Headless Claude Code can't write the artifact's db, but it can use the Microsoft 365 connector.
  // One short Haiku call copies the snapshot into a OneDrive file; the dashboard reads that file
  // through its own M365 connector (no Claude). expectedBytes makes the upload fail on any copy error.
  const relay = CFG.github.relay;
  if (!relay || !relay.driveId || !relay.itemId) throw new Error("config.github.relay { driveId, itemId } missing");
  const bytes = Buffer.byteLength(text, "utf8");
  const prompt = [
    "Do exactly this and nothing else.",
    `1. Read the file ${OUT.replace(/\\/g, "/")} with the Read tool.`,
    "2. Call mcp__claude_ai_Microsoft_365__sharepoint_update_file (load it with ToolSearch if needed) with",
    `   driveId "${relay.driveId}", itemId "${relay.itemId}", expectedBytes ${bytes},`,
    "   and content = the file's text copied exactly, character for character (it is one line of JSON).",
    "Reply with only OK, or the error text.",
  ].join("\n");
  const r = spawnSync("claude", ["-p", "--model", "haiku", "--allowedTools", "Read,ToolSearch,mcp__claude_ai_Microsoft_365__sharepoint_update_file", "--output-format", "json"],
    { input: prompt, encoding: "utf8", cwd: REPO, shell: true, windowsHide: true, timeout: 5 * 60e3 });
  let out = {}; try { out = JSON.parse(r.stdout); } catch {}
  const reply = String(out.result || r.stdout || r.stderr || "").trim();
  if (r.status !== 0 || out.is_error || !/^OK\b/i.test(reply)) throw new Error("claude upload failed: " + reply.slice(0, 300));
  return out;
}

const st = existsSync(STATE) ? JSON.parse(readFileSync(STATE, "utf8")) : {};
const saveState = () => writeFileSync(STATE, JSON.stringify(st));
try {
  if (!existsSync(DIR)) mkdirSync(DIR, { recursive: true });
  const data = collect();
  const now = new Date(), hash = createHash("sha256").update(JSON.stringify(data)).digest("hex");
  const changed = hash !== st.hash, sinceUpload = st.writtenAt ? (now - new Date(st.writtenAt)) / 6e4 : Infinity;
  const counts = `mine ${data.mine.length}, team ${data.team.length}, merged ${data.merged.length}`;
  st.checks = (st.checks || 0) + 1; st.checkedAt = now.toISOString();
  // Upload when something changed (at most every MIN_GAP_MIN), and at least every HEARTBEAT_MIN so the page knows the task is alive.
  const due = args.has("--force") || (changed && sinceUpload >= MIN_GAP_MIN) || sinceUpload >= HEARTBEAT_MIN;
  if (!due) { saveState(); log(`${changed ? "changed, waiting for the 10-min gap" : "unchanged"} (${counts}), no upload`); process.exit(0); }
  const relay = { checkedAt: now.toISOString(), changedAt: changed ? now.toISOString() : st.changedAt || null, intervalMin: INTERVAL_MIN,
    heartbeatMin: HEARTBEAT_MIN, checksSinceUpload: st.checks, lastError: st.lastError || null };
  const text = JSON.stringify({ asOf: now.toISOString(), ...data, relay });
  writeFileSync(OUT, text);
  if (args.has("--dry-run")) { log(`dry run: would upload (${counts}) from ${OUT}`); process.exit(0); }
  const res = uploadRelay(text);
  Object.assign(st, { hash, writtenAt: new Date().toISOString(), changedAt: relay.changedAt, checks: 0, lastError: null }); saveState();
  log(`uploaded (${counts}${changed ? ", changed" : ", heartbeat"}); cost $${(res.total_cost_usd || 0).toFixed(4)}, ${res.num_turns || "?"} turns`);
} catch (e) {
  const msg = String((e && e.message) || e).slice(0, 300);
  st.lastError = { at: new Date().toISOString(), message: msg.split("\n")[0].slice(0, 160) }; try { saveState(); } catch {}
  log("error: " + msg);
  process.exit(1);
}
