# AptLLM public site

[Website](https://aptllm.com/) · [Agent guide](./llms.txt) · [Brand kit](./brand/README.md)

This static site introduces reproducible experiments. Start with the [project directory](https://aptllm.com/#projects) or [add a benchmark](https://github.com/aptllm/aptllm-cli). Local evaluation is open to everyone. [Hosted workspaces](https://app.aptllm.com/) are in free open beta. Sign in with GitHub to connect a repository.

## Preview and publish

Run `python3 -m http.server 8080 --bind 127.0.0.1` here and open http://127.0.0.1:8080/. Check the quickstart, favicon and brand download. Keep the links in `index.html` and `llms.txt` consistent with the [project directory](https://github.com/aptllm/.github/blob/main/projects.json).

GitHub Pages publishes the root of main. Preserve the custom domain in CNAME. Check the apex and www over HTTPS after publication. Keep credentials and private workspace data out of this repository.

## Update the public dashboard

The dashboard combines a reviewed public snapshot in [projects.json](projects.json) with revocable public entries from `https://app.aptllm.com/public/directory`. The browser checks on load and on return to a visible page. After one minute it clears revocable results and refreshes for active readers. Idle tabs offer a refresh control. Local preview uses the static snapshot when the live feed rejects the preview origin. Published challenges and explicitly shared push results appear in Dashboard, Explore, and the corresponding project and organization directories. Connecting a repository alone does not publish it. Proposals remain in the repository’s pull requests.

Public feed requests omit credentials, bypass caches and send no referrer. A failed refresh clears shared entries and keeps the reviewed snapshot available. On a short, explicit rate limit, the page waits at least the requested time and spreads retries across several seconds. It tries once more while the view is still active. A longer wait, a second limit or a network failure offers a manual retry. The two feeds have independent wait times.

Never copy revocable entries into static files. Project and organization links use local directory routes so they work independently of app deployments. Enable the separate chart history feed by adding `data-public-results` to the root HTML element only after verifying anonymous access, CORS and withdrawal on the live app. When enabled, a separate view checks for explicitly shared repository reports on chart selection and every minute while visible. It omits credentials and clears results on withdrawal or failure. Each project points to a public revision. Use a pull request number for drafts. Leave challenges empty for reporting proposals without a manifest. Check the PR state again when refreshing the snapshot.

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
