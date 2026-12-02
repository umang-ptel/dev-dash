# Dev Dash data model

Everything lives in the artifact's `db` store. Timestamps are ISO 8601 strings with an offset or `Z`. Missing optional fields are fine: the page renders without them.

## `snapshot/meta`  (Claude, replaced each refresh)

```json
{
  "refreshedAt": "2026-11-12T15:40:00Z",
  "trigger": "manual | schedule",
  "sources": { "github": "ok", "jira": "ok", "news": "ok", "markets": "error: no close found" },
  "reviewAskTemplate": "Hi, can I please get reviews for this PR?\n{url}\nThanks! ",
  "reviewChat": { "id": "19:…@thread.v2", "name": "My Team" }
}
```
The header dot is green when every source is `ok` and the refresh is less than 6h old, amber when it is older, and red when any source is not `ok`. `reviewAskTemplate` and `reviewChat` come from the config; copy both on every refresh. The page replaces `{url}` with the PR link. With a `reviewChat`, **Ask for review** shows the message, then posts it to that Teams chat tagged @Everyone (a mention whose id is the chat id). Without one, it only copies.

## `snapshot/github`

```json
{
  "asOf": "…",
  "login": "octocat",
  "mine": [{ "repo": "org/repo", "number": 1, "title": "…", "url": "…", "draft": false,
             "createdAt": "…", "updatedAt": "…",
             "review": "APPROVED | CHANGES_REQUESTED | REVIEW_REQUIRED | ''",
             "checks": { "pass": 6, "fail": 0, "pending": 0 },
             "mergeable": "MERGEABLE | CONFLICTING | UNKNOWN",
             "additions": 10, "deletions": 2, "comments": 1, "branch": "…" }],
  "reviewRequests": [{ "repo": "…", "number": 1, "title": "…", "url": "…", "author": "…", "createdAt": "…", "updatedAt": "…" }],
  "team": [{ "repo": "…", "number": 1, "title": "…", "url": "…", "author": "…", "draft": false,
             "createdAt": "…", "updatedAt": "…", "requestedFromMe": false,
             "reviewers": [{ "login": "…", "state": "APPROVED | CHANGES_REQUESTED | COMMENTED" }] }],
  "merged": [{ "repo": "…", "number": 1, "title": "…", "url": "…", "mergedAt": "…", "branch": "…" }],
  "qaBuild": [{ "repo": "…", "number": 1, "title": "QA Build …", "url": "…", "keys": ["ABC-1", "ABC-2"] }]
}
```
`qaBuild` holds open PRs in `teamRepos` whose title contains `config.github.qaBuildTitle` (default "QA Build"), with every ticket key found in the title, body and commit messages. The Sprint tab uses ticket keys in PR titles and branches to suggest a forward move: open (non-draft) PR → In Code Review, merged → Merged, in a QA Build PR → QA Ready. Suggestions are one click; nothing moves on its own. QA Accepted is never moved from the page.
`team` holds every open PR in `config.github.teamRepos`, drafts included (`draft: true`), excluding the user's own PRs and `ignoreAuthors`. The page shows PRs ready for review first: those that request the user's review, then the rest oldest first. Drafts go in a collapsed "Drafts" group, and PRs the user hid go in a collapsed "Hidden" group.

## `settings/prs`  (user-owned; written by the page's Hide/Show buttons)

```json
{ "hidden": ["https://github.com/org/repo/pull/123"], "updatedAt": "…" }
```
Never clear it on refresh. Hidden PRs that have since closed can be pruned from the list. `reviewers` has one entry per person: their latest decisive state, or COMMENTED if they never approved or requested changes. Leave bots such as `cursor` and `copilot` out.

## `snapshot/jira`

```json
{
  "asOf": "…", "site": "https://x.atlassian.net",
  "sprint": { "name": "Sprint 35", "startDate": "…", "endDate": "…", "goal": "", "boardId": 231 },
  "columns": ["To Do", "Dev in progress", "In Code Review", "QA Ready", "QA In Progress", "QA Accepted"],
  "issues": [{ "key": "ABC-1", "url": "…/browse/ABC-1", "summary": "…", "type": "Story", "status": "In Code Review",
               "category": "todo | indeterminate | done", "priority": "Major",
               "roles": ["assignee", "reporter", "dev"], "assignee": "…", "reporter": "…", "updated": "…" }]
}
```
`board` (optional) is the Jira board's own column setup, from `executeRead getJiraBoardConfig { boardId }`: `{ id, name, fetchedAt, columns: [{ name, statuses: ["Dev in progress", "In Progress"] }] }`. When present, the Sprint tab groups tickets by board column, in board order, with the board's column names, and keep it when you write `snapshot/jira`. The page refetches it daily. Without it, `columns` sets the order. Use the board's workflow order. If it is unknown, sort by status category and then by the order statuses first appear. `roles` lists every way the user's name is on the ticket.

## `snapshot/briefing`

```json
{
  "asOf": "…",
  "focus": [{ "text": "Merge #9433, it has 3 approvals and green checks", "why": "Unblocks QA on XR2PD-16597", "url": "…" }],
  "standup": { "yesterday": ["…"], "today": ["…"], "blockers": ["…"] },
  "activity": [{ "when": "…", "kind": "merged | opened | commit | ticket | review", "ref": "#9427", "text": "…", "url": "…" }],
  "headlines": [{ "title": "…", "summary": "Neutral one- or two-sentence summary.", "source": "Global News", "url": "…", "tag": "world | business | tech | canada" }],
  "news": [{ "title": "…", "summary": "One or two plain sentences on why a developer should care.", "source": "InfoQ", "url": "…", "tag": "security" }],
  "markets": { "note": "Closes as of Nov 3.", "items": [{ "symbol": "^GSPC", "name": "S&P 500", "price": 7568.92, "changePct": 0.36, "asOf": "2026-11-03" }] }
}
```
- **focus:** exactly three items, ranked. Prefer unblocking others (approved PRs to merge, reviews requested of the user), then sprint risk (tickets not done near the sprint's end), then P1 and P2 todos.
- **activity:** the last 7 days, newest first, at most 14 items.

## `tempo/<weekStart>`: the week's timesheet  (shared: Claude drafts, the user edits and approves)

`weekStart` is the Monday, as `YYYY-MM-DD` in local time.

```json
{
  "weekStart": "2026-11-09", "days": ["2026-11-09", "…", "2026-11-13"], "target": 8,
  "rows": [{ "id": "r-xr2pd-16597", "key": "XR2PD-16597", "summary": "Permissions - Component-based dialog boxes",
             "kind": "meeting | dev | manual", "hours": { "2026-11-09": 4 }, "pinned": { "2026-11-09": true },
             "comment": "Worklog description" }],
  "meetings": [{ "date": "2026-11-09", "start": "11:00", "end": "12:00", "subject": "PureRewards Daily Progress", "hours": 1, "key": "XR2PD-15957" }],
  "approved": { "2026-11-09": true },
  "logged": { "2026-11-09": { "at": "…", "worklogs": [{ "key": "XR2PD-16597", "id": "123456", "hours": 4 }] } },
  "draftedAt": "…", "updatedAt": "…"
}
```
- Hours are decimals in steps of 0.25.
- The page sets `pinned[day]` on any cell the user types into or fills. A redraft must keep pinned cells and `manual` rows.
- `approved` is set by the page's Approve checkbox. `logged` is written only by Claude, after the worklogs exist. The page locks logged days.
- `rows` is an array, so an `update` replaces all of it. Always send the whole array.

## `todos/<id>`: the Later list  (user-owned; Claude edits only the fields named here)

Later is one ordered list of everything the user wants off their mind. `kind` decides how an item behaves. A missing `kind` means `task`. `done` means done for a task, read for a link and archived for a note.

**`kind: "read"`**: a link to read later. Claude fills `title`, `summary` (two sentences) and `readMinutes` on refresh:
```json
{ "kind": "read", "text": "host", "url": "https://…", "title": "…", "note": "why it matters", "summary": null, "readMinutes": null, "order": 0, "done": false, "createdAt": "…" }
```
**`kind: "note"`**: a scratch note. Never edit `body` unless the user asks:
```json
{ "kind": "note", "text": "title", "body": "…", "updatedAt": "…", "order": 0, "done": false, "createdAt": "…" }
```
**`kind: "task"`** (or no kind): a task or an idea, and the only kind that is triaged:
```json
{ "kind": "task", "text": "…", "order": 0, "done": false, "doneAt": null, "createdAt": "…",
  "triage": "new | queued | needs-answers | expanded",
  "priority": "P1 | P2 | P3 | P4 | null", "estimate": "2h | null",
  "expansion": { "summary": "…", "suggestions": ["…"], "questions": [{ "q": "…", "a": "" }],
                 "plan": ["…"], "risks": ["…"], "expandedAt": "…", "by": "page | claude-code" } }
```
The list sorts by `order`, ascending. Dragging sets `order` to the midpoint between the item's new neighbours. Arrays in an `update` replace the whole array, so send all of `questions` when you change one answer.

Earlier versions kept separate `reading` and `notes` collections. If either has documents, move them into `todos` with `kind: "read"` or `kind: "note"`, then delete the originals.
