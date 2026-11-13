# Roadmap

## Next: "Review with Claude" on the team queue

Every PR in **Pull requests → Team queue** already has a **Review with Claude** button. For now it only says the feature is coming. The plan:

### Flow

1. The button writes a request to the artifact store: `reviewRequests/<repo>-<number>` = `{ url, requestedAt, status: "queued" }`. It must not start anything on its own. Pages can't run local agents, and a review spends real usage, so the developer keeps control.
2. The page shows the request as "Queued", with a copyable `/dev-dash:review` command.
3. `/dev-dash:review [url]` (new command) picks up the queued requests, or one URL:
   - It checks out the PR in a worktree (`EnterWorktree` plus `gh pr checkout`), so the developer's working tree is untouched.
   - It spawns one subagent per PR and points it at the team's review skill. The skill name is set in the config as `review.skill`, for example `code-review` or a team `pr-review` skill.
   - The subagent reports findings as structured data: file, line, severity, summary.
4. Results are written back to `reviewRequests/<id>` as `{ status: "done", verdict, findings[], reviewedAt }`. The page renders a findings drawer under the PR row.
5. Nothing is posted to GitHub automatically. The drawer offers **Copy as review comment**. A later option is `--comment`, which posts inline comments through the skill's own flag after the developer confirms.

### Open questions

- Which team skill is the source of truth? It could be a repo `.claude/skills/pr-review` or a shared plugin. The config should accept either.
- Should reviews run in the background through the Workflow tool for large PRs? That would mean one agent per changed area plus a verification pass.
- Should a review that is more than N commits behind the PR head be marked stale?

## Later

- **Teams webhook (opt-in):** post the "Ask for review" message directly, so it no longer has to be copied.
- **Calendar strip:** next meeting and focus blocks, if the Microsoft 365 connector is authorized.
- **CI watch:** flag the user's PRs whose checks went red since the last refresh, through a lightweight `Monitor` in the session.
- **Sprint burndown sparkline:** from daily snapshots kept as a rolling 10-entry array in `snapshot/history`.
- **On-call and incident band:** show it when a Datadog or PagerDuty connector is present.
