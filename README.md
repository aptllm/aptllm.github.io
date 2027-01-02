# AptLLM public site

[Website](https://aptllm.com/) · [Agent guide](./llms.txt) · [Brand kit](./brand/README.md)

This static site introduces reproducible experiments. Start with the [project directory](https://aptllm.com/#projects) or [add a benchmark](https://github.com/aptllm/aptllm-cli). Local evaluation is open to everyone. [Hosted workspaces](https://app.aptllm.com/) are in free open beta. Sign in with GitHub to connect a repository.

## Plan a team review

[For teams](./teams/) plans a local review. Comparisons and confirmation commands start with a dry run. Direct links use only public replay IDs. Project names, revisions and thresholds from a custom plan stay in the browser. Verify the `validator` flag against the manifest’s separate `validate` step when refreshing each entry in `tools/replays.json`. Render the dashboard, planner, agent page, review and task catalog together. The combined review step requires a CLI whose `aptllm review --help` lists `--reproduce`. Verify that release before publishing these pages.

For your own project, choose **Guard a score after merge**. Remeasure the merged commit and choose a stable development limit. Supply the complete benchmark fingerprint and keep its original units. The first command inspects the benchmark. The second runs project code and tests the limit. A passing guard can still miss a regression on other inputs. Check [confirmation and secondary metrics](https://github.com/aptllm/aptllm-cli#keep-an-accepted-score) separately. The planner never turns a historical replay into a limit.

## Read two reviews offline

Download [the review reader](./review/reader.html) and open it in a current browser. Choose the unmodified JSON from a completed `aptllm review`. Add a repeat to see differences for the same edit and plan. A blocked result can match exactly. Keep the project files, environment and original test output for independent review.

The reader accepts `aptllm-review-v1` files up to 512 KiB, with at most 256 guards and 128 characters per guard name. It checks phase and measurement fingerprints and recalculates gain, thresholds, guards and the reported outcome. A skipped confirmation omits the confirmation plan. The reader cannot reconstruct the entire plan in that case. These checks establish consistency only. They cannot establish authorship or whether the runs happened. Do not trust or run commands from an unreviewed file.

Keep the HTML self-contained. Its content policy denies connections, and the reader uses no remote assets or storage. Edit the single script and style in place. Run the dashboard renderer to regenerate their content hashes, then check the downloaded file offline. A test fails when the content policy is out of date.

## Inspect a recorded edit

The six [Runner replays](https://aptllm.com/#explore) each include the exact policy and a separate review file. Open a chart and expand its inspection section. The review compares the selected edit with the original in three development pairs and one confirmation pair. This historical revision has no separate validator. A guard failure can block a lower primary score.

[Extra pairs](review/follow-up.json) records 20 more comparisons each for cache, coverage and refinement. They measure sensitivity to the seed offset. The cache policy passed one confirmation pair, yet won only 10 of 20 extra groups. Its mean score fell just 0.05%. Keep these measurements separate from the review verdict and avoid treating extra groups as independent confirmation.

To reproduce the extra groups in a disposable checkout of the stated revision, verify `sourceSha256` on `source` before applying the one `substitute` replacement. Use Bun 1.4.4 for cache or Rust 1.101.0 with `--edition=2024 -O` for the native evaluator. Pass the numeric offset as the third argument to `run("cache", policy, offset)` or the last argument to the native evaluator. Check both `original` and `proposed` at offsets zero and `offsetStep` against `development` and `confirmation`. Then compare groups 2 through 21 at `group × offsetStep`. Each pair lists original and edit in order. Compute the mean change from the two column means. Keep the original evaluator and benchmark definition untouched.

Check [the file hashes](tools/reviewed.json) against the inspected downloads before updating a replay. Include line endings. Run `node tools/check.cjs` with the dashboard dependencies to check the links, receipt values, guard outcomes and extra results.

## Maintain a repeatable decision

[Agent briefs](./agents/) and [the task catalog](./agents/tasks.json) use the same approved source records. Each brief starts with read-only inspection or asks permission for one edit. Review revision, editable path, validators, confirmation fingerprint, tools and total measurements when updating a record. Keep account details and revocable reports out of static files.

[The compression review](./review/) uses a fixed public revision, the first proposal from its checked-in generator and the unmodified result from a local CLI review. The JSON proposal includes its final line break. Rebuild the evidence from a clean checkout when these pins change. Inspect the source first. Use the public proposer with attempt 1 and the committed policy as the parent candidate. Save its returned candidate bytes exactly. Review three development pairs and one conditional confirmation. Repeat the decision in a second checkout before updating the receipt and its digest in `tools/decision.cjs`. Verify the outcome, download bytes, environment notes, chart and help text. The renderer stops on a mismatched record.

The main replay chart, score table and point links use the ordered scores in the reviewed export. Regenerate them together. Check ties, single scores and held-out losses. Keep confirmation separate from development.

When a new reviewed dashboard export is available, run `node tools/render.cjs PATH_TO_EXPORT` from the repository root with the same `NODE_PATH` as the checks below. Run it twice and confirm the second pass has no diff. Run `node tools/check.cjs` with that same environment before publication.

## Public link previews

The four entry pages have stable URLs and separate 1200 × 630 preview images. Keep them independent of visitors, filters and revocable reports. The artwork uses the local logo, licensed fonts and the same fixed evidence as the pages. Check the wording alongside the source measurements and inspect all four images when updating the public examples.

For an artwork change, make `playwright-core` 1.66.0 and its matching Chromium available to Node through a separate tools directory. Run `node tools/links.cjs` from this root. It runs offline and writes `share/*.png`. Then run the dashboard renderer to update the metadata. The normal site checks read the committed images and need only jsdom.

## Preview and publish

Run `python3 -m http.server 8080 --bind 127.0.0.1` here and open http://127.0.0.1:8080/. Check the quickstart, favicon and brand download. Keep the links in `index.html` and `llms.txt` consistent with the [project directory](https://github.com/aptllm/.github/blob/main/projects.json).

GitHub Pages publishes the root of main. Preserve the custom domain in CNAME. Check the apex and www over HTTPS after publication. Keep credentials and private workspace data out of this repository.

## Update the public dashboard

The dashboard combines a reviewed public snapshot in [projects.json](projects.json) with revocable public entries from `https://app.aptllm.com/public/directory`. The browser checks on load and on return to a visible page. After one minute it clears revocable results and refreshes for active readers. Idle tabs offer a refresh control. Local preview uses the static snapshot when the live feed rejects the preview origin. Published challenges and explicitly shared push results appear in Dashboard, Explore, and the corresponding project and organization directories. Connecting a repository alone does not publish it. Proposals remain in the repository’s pull requests.

Public feed requests omit credentials, bypass caches and send no referrer. A failed refresh clears shared entries and keeps the reviewed snapshot available. On a short, explicit rate limit, the page waits at least the requested time and spreads retries across several seconds. It tries once more while the view is still active. A longer wait, a second limit or a network failure offers a manual retry. The two feeds have independent wait times.

Never copy revocable entries into static files. Project and organization links use local directory routes so they work independently of app deployments. Enable the separate chart history feed by adding `data-public-results` to the root HTML element only after verifying anonymous access, CORS and withdrawal on the live app. When enabled, a separate view checks for explicitly shared repository reports on chart selection and every minute while visible. It omits credentials and clears results on withdrawal or failure. Each project points to a public revision. Use a pull request number for drafts. Leave challenges empty for reporting proposals without a manifest. Check the PR state again when refreshing the snapshot. For a merged repository benchmark, clear the draft, pin the merged revision and use `measurementGuide` for the reviewed guide path at that revision. Leave challenges empty until actual measurements are approved.

Scores start with the development baseline at index zero. Record the actual candidate index from the experiment in `selectedAttempt`. Never infer selection from the last or best point. For a full lower-is-better search, append each measured proposal in order. For a paired comparison append only the candidate. Keep confirmation scores in their own base/candidate pair. Record a failed guard or inconclusive result even if the development minimum improved. Publish only approved measurements. Omit local paths, raw journals, private repository details and unpublished patches.

Preview over HTTP. Check Dashboard and Explore, select points with the keyboard, filter by topic, and open a challenge link in a fresh tab. Verify the project source link at its pinned revision. Confirm the local replay uses the recorded base while a new edit compares against HEAD. The read-only agent brief contains public identifiers and instructions only. Copying it does not connect to an agent.

## Dashboard rendering

“Try a challenge” starts with a reviewed CPU replay. Only the live directory can replace that link with the matching repository-reported benchmark. An unavailable, expired or withdrawn report reverts to the separate local replay. Never embed a revocable report, its score or a visitor's workspace in the static site. Keep repository IDs separate even when two reports use the same name.

Each chart includes **Reproduce**, **Give to my agent** and **Bring a solver**. The copy buttons work locally. A user can read and select the instructions manually. The comparison preview and agent brief must include the same repeat count, revision choice and benchmark fingerprint. For an exact replay, run the preview’s `plan.command` or literal `plan.argv`. Keep the separate direct command available for a fresh comparison. **Add my benchmark** opens the command preview on the app. Keep setup, GitHub access and approval of public reporting separate.

The published HTML contains the rendered dashboard and Explore views, including chart templates for each benchmark. Refresh these views and projects.json together from the same approved snapshot. The page uses no live workspace credentials. Open a chart via #chart/epichord-resample, then try #explore and select another project. Check the pinned source, status, evidence and feedback links before publishing.

## Topics

Tag each challenge by its domain, technique and resource constraint. Reuse an existing topic before adding one. Keep project names separate. The project topic list is the union of its challenge topics. Link pending work to the project’s pull request and list only benchmarks accepted by its maintainers. Use links like [memory efficiency](https://aptllm.com/#explore/memory-efficiency) to share a cross-project view.

## Rebuild the static views

Use the platform’s `bun --no-env-file scripts/export-public-dashboard.tsx` to write a local JSON file. From this site’s root, run the following with Node.js and a temporary installation of jsdom. The renderer checks that the project data matches the reviewed snapshot before updating the page. The published page has no runtime dependency on the platform or jsdom.

```sh
tools_dir=$(mktemp -d)
npm install --prefix "$tools_dir" --ignore-scripts jsdom@26.1.0
export NODE_PATH="$tools_dir/node_modules"
node tools/render.cjs /path/to/public-dashboard.json
node tools/check.cjs
```

Each project has a shareable `#projects/OWNER%2FREPO` link. An optional draft number links to the project’s own GitHub review. A project with no challenges has no chart or score. Each replay under `results/<challenge-key>.json` pins its own candidate revision and evaluator. Keep this revision stable when a new project revision changes an unrelated challenge. Check the candidate and base solution digests against the public commits before linking them.

## GitHub activity and chart data

Keep [the replay inputs](tools/replays.json) in sync with the reviewed Git revisions. Check out each public revision in isolation, inspect the manifest and record its primary solution, timeout and full fingerprint from `aptllm --challenge NAME check`. Verify the original policy's baseline and separate confirmation command where present. When a patch is published, repeat the recorded paired comparison and check its full fingerprints, solution hashes and raw measurements. Do not describe an unavailable policy as reproduced. Do not substitute a newer evaluator at a moving branch. Keep the homepage CPU invitation tied to the reviewed benchmark and GitHub repository ID.

Selecting “Load recent activity from GitHub” checks recent pull requests for that public repository through the anonymous GitHub API. If there are no pull requests, the panel links to the latest commit. The browser omits credentials and the referrer, caches responses for five minutes per repository and keeps a direct link if GitHub is unavailable. GitHub receives the visitor’s IP address. No workspace API or private experiment data is involved.

A pull request, merge or successful workflow alone cannot supply a score. Chart points still come from the reviewed snapshot. For published paired results, include both revisions, solution digests, fingerprint, environment, exact command and raw paired values. The renderer checks that both means agree with the chart.

## Check a proposed dashboard update

With Node 24, run `npm ci --prefix .github/dashboard --ignore-scripts` and then `NODE_PATH="$PWD/.github/dashboard/node_modules" node tools/check.cjs` from the repository root. Pull requests run the same checks before publication.
