# Una

A personalised moving checklist for UBC international students. It tells an admitted student what to do and when, across immigration and money, from accepting their offer to day 30 in Vancouver. Every step links to the official page it comes from.

Built for the ProductBC Build-a-thon (Sep 20 – Oct 16, 2026), where it placed 3rd of 9 teams.

**Live:** https://buildathon-testing.vercel.app

## Who did what

Una was built by Saath Group, a four-person team of UBC MBA students. I was product lead: I wrote the interview script and the requirements, made the scope and design calls, and reviewed every content change before it was published.

The code was written with AI coding tools (Claude Code), which is why the commits are authored by Claude. I did not hand-code it. My part is in the decisions, and those are written down in [`docs/decisions.md`](docs/decisions.md).

## What we learned and what it changed

- **A survey of 21 UBC graduate students** showed they weren't misled by bad sources. They were buried by scattered ones. So Una sells "everything in one place", and scope was cut to immigration and money.
- **Guides are generated ahead of time, not live.** The set of realistic student profiles is small (7), so 14 guides are pre-generated and reviewed. Nothing unreviewed reaches a student, and the page loads fast.
- **Nothing ships without a source.** If a step can't be matched to an approved page, it is held back rather than filled in from the model's own knowledge.
- **The citation cutoff was tuned on real data.** It started at 0.75. The first pilot run wrongly held back all 8 steps, so it was lowered to 0.5.
- **A 5-person usability test before the demo** found every participant felt overloaded. That drove a redesign: compact numbered steps, details on demand, a clear next action.

## How it works

1. A pipeline reads a whitelist of 22 official pages (IRCC, Government of Canada, Government of BC and UBC).
2. It splits them into chunks, keeping the source of each one.
3. It drafts each checklist step from those chunks with the Claude API, with citations.
4. Changes are compared against the published version and go to a human reviewer.
5. Approved guides are published as static files, which the web app serves.

Dates are worked out in the browser from the student's arrival date, so one guide serves everyone with the same profile.

## Where to look

| Path | What's there |
| --- | --- |
| [`docs/prd.md`](docs/prd.md) | The requirements: problem, evidence, scope, success metrics |
| [`docs/decisions.md`](docs/decisions.md) | Every decision, dated, with the reason |
| [`docs/architecture.md`](docs/architecture.md) | How the pipeline and the app fit together |
| [`docs/dry-run-plan.md`](docs/dry-run-plan.md) | The usability test plan and its findings log |
| `pipeline/` | Python content pipeline (crawl, chunk, generate, review, publish) |
| `apps/web/` | Next.js and TypeScript web app, with Supabase for feedback and analytics |

Internal names in the code still say "Landfall", the project's working title before it became Una.

## Status

A build-a-thon project. It works and real students have used it since the demo, but it isn't being actively developed right now.
