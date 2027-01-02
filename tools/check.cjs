// Run with the same jsdom installation as tools/render.cjs.
const { JSDOM } = require("jsdom");
require("./test-plot.cjs");
const assert = require("node:assert/strict");
const read = (path) => require("node:fs").readFileSync(path, "utf8");
const publicFiles=require("./public-files.cjs");
const materials=["index.html","projects.json","llms.txt","agents/index.html","agents/tasks.json","teams/index.html","review/index.html","review/reader.html",...Object.keys(require("./measures.cjs").materials(read))];
publicFiles(Object.fromEntries(materials.map(name=>[name,read(name)])));
for(const indicator of ["http://localhost/","[object Object]","ghp_"+"x".repeat(25),["Authorization:", "Bearer", "x".repeat(20)].join(" ")]) {
  assert.throws(()=>publicFiles({"index.html":"ok","nested/result.json":indicator}),/nested\/result\.json/);
}
const projects = JSON.parse(read("projects.json"));
const reviewRelease = "0.15.0";
const releaseUrl = "https://github.com/aptllm/aptllm-cli/releases/tag/v" + reviewRelease;
assert(read("llms.txt").includes(`[CLI ${reviewRelease} release](${releaseUrl})`));
assert(read("review/index.html").includes(`href="${releaseUrl}">AptLLM CLI ${reviewRelease}</a>`));
for (const command of ["review --reproduce", "guide --json", "solvers", "--holdout"])
  assert(read("llms.txt").includes(command), "Missing CLI guidance for " + command);
assert.match(read("llms.txt"), /check --validate/);
for (const args of ["guide","check","baseline","compare --base HEAD --repeat 3 --progress --dry-run","compare --base HEAD --confirm --dry-run"])
  assert(read("llms.txt").includes("aptllm --challenge NAME " + args + " --expect-benchmark SHA256"));
assert.doesNotMatch(read("llms.txt"), /compare --base HEAD --(?:dry-run|repeat 3 --progress --expect-benchmark)/);
for (const item of ["exit status","each pair","confirmation.guards","--manifest-only --dry-run","--strategy","planFingerprint",
    "failed hypotheses","challenge NAME guide","independent histories","plan.argv","plan.command","--expect-plan","--reject-for EDITABLE FILE"]) assert(read("llms.txt").includes(item));
const { window: w } = new JSDOM(read("index.html"), {
  url: "https://example.test",
  runScripts: "outside-only",
});
w.scrollTo = w.Element.prototype.scrollIntoView = () => {};
w.eval(read("dashboard.js"));
const all = (s) => Array.from(w.document.querySelectorAll(s));
const one = (s) => w.document.querySelector(s);
assert.equal(one("header a.primary").href, "https://app.aptllm.com/");
assert.match(one("header").textContent, /Open beta/);
assert.equal(one("#dashboard h1").textContent, "Find changes worth merging.");
const starter = () => one("#tryChallenge");
const fallback = "#chart/aptllm-runner-search";
assert.equal(starter().getAttribute("href"), fallback);
assert.equal(starter().textContent, "Try a challenge");
assert.equal(one("#addBenchmark").href, "https://app.aptllm.com/configure#benchmark");
assert.equal(one("#addBenchmark").textContent,"Add my benchmark");
assert.match(one(".purpose").textContent, /no account/i);
assert.match(one(".purpose").textContent, /developers and coding agents/);
assert.match(one(".finding").textContent, /39.56% fewer heap bytes requested/);
assert.equal(one(".finding .storyLink").hash,"#chart/epichord-resample");
assert.equal(one("#progress .performance b").textContent,"39.56% better");
assert(one('a[href="https://github.com/aptllm/aptllm-cli#publish-from-github"]'));
assert.equal(one(".topicLinks"), null);
assert.equal(one("meta[name=referrer]").content, "no-referrer");
assert.match(one('meta[http-equiv="Content-Security-Policy"]').content, /script-src 'self'/);
assert(all("form").every(f=>f.action==="https://app.aptllm.com/explore"));
assert.equal(one("#progress").dataset.outcome,"Improved");
assert.equal(one("#progress").dataset.challenge,"resample");
assert.equal(one("#progress .performance strong").textContent,"1,238,768");
assert.match(one("#progress .replaySteps").textContent,/alias rejection/);
assert.equal(all('#progress a[href$="/pulls"]').length,1);
assert(one("#progress a[href^='/results/']"));
assert.equal(one(".challenge.selected").dataset.id, one("#dashboard").dataset.featured);
assert.equal(one("#progress .copyLine button").hidden, false);
assert.doesNotMatch(read("dashboard.css"),/^:focus\)/m);
assert.doesNotMatch(read("llms.txt"), /invite-only/i);
const dashboardStyle = w.document.createElement("style");
dashboardStyle.textContent = read("dashboard.css");
w.document.head.append(dashboardStyle);
function checkInlineLinks() {
  const links = all("#progress p a");
  assert(links.length > 0);
  for (const link of links) {
    const css = w.getComputedStyle(link);
    assert.match(css.textDecorationLine || css.textDecoration, /\bunderline\b/, link.textContent);
  }
}
checkInlineLinks();
function checkPlot(hash, scores) {
  const panel = one("#progress");
  const plot = panel.querySelector(".plot");
  assert(!plot.hasAttribute("viewBox"), "Axis labels and score targets must not shrink with the lines");
  const lines = plot.querySelector("svg");
  assert.equal(lines.getAttribute("preserveAspectRatio"), "none");
  assert.equal(lines.querySelector("text, a"), null);
  const links = Array.from(plot.querySelectorAll("a[data-label]"));
  const rows = all("#progress .scoreTable tbody th a");
  assert.equal(links.length, scores.length);
  assert.equal(rows.length, scores.length);
  const heading = all("#progress .scoreTable thead th").map(th => th.textContent);
  for (const cell of all("#progress .scoreTable tbody td"))
    assert.equal(cell.dataset.heading, heading[cell.cellIndex]);
  const axis = [...plot.children].filter(node => node.localName === "text");
  assert.equal(axis[0].textContent, "Baseline");
  assert.equal(axis.at(-1).textContent, "#" + (scores.length - 1));
  const table = panel.querySelector(".scoreTable");
  table.open = true;
  const original = table.textContent;
  for (const [i, link] of links.entries()) {
    const url = hash + "/" + i;
    const label = i ? "Attempt " + i : "Baseline";
    assert.equal(rows[i].textContent, label);
    assert.equal(rows[i].hash, url);
    assert.equal(link.getAttribute("href"), url);
    assert(link.dataset.label.startsWith(label + " · "));
    assert.equal(link.getAttribute("aria-label"), link.dataset.label);
    assert.equal(link.querySelector("title").textContent, link.dataset.label);
    assert.match(link.querySelector("circle").getAttribute("cx"), /%$/);
    assert.match(link.querySelector("circle").getAttribute("cy"), /%$/);
    go(url);
    assert.equal(one("#progress"), panel, "Do not discard open instructions or request new reports on every point");
    assert(table.open);
    assert.equal(table.textContent, original, "Inspection must not change the selected candidate");
    assert.equal(one("#progress [data-readout]").textContent, link.dataset.label);
    assert.deepEqual(all('#progress .plot [aria-current="true"]'), [link]);
    assert.deepEqual(all('#progress .scoreTable [aria-current="true"]'), [rows[i]]);
  }
  table.open = false;
}
function go(hash) {
  w.history.replaceState(null, "", hash);
  w.dispatchEvent(new w.Event("hashchange"));
}
require("./test-measures.cjs")({read,go,one,projects});
require("./test-product.cjs")({w,one,all,go,projects});
require("./test-links.cjs")(read);
const ids = all("[id]").map((el) => el.id);
assert.equal(new Set(ids).size, ids.length);
const entries = () => all(".projectEntry:not([hidden])");
go("#projects");
assert.equal(entries().length, projects.length);
go("#proposals");
assert.equal(entries().length, projects.length);
assert.equal(all('a[href="#proposals"]').length, 0);
assert.equal(
  all('#start a[href*="/pull/"],#explore a[href*="/pull/"]').length,
  0,
);
for (const project of projects) {
  const owner = project.repository.split("/")[0];
  go("#orgs/" + owner);
  assert.deepEqual(entries().map(el => el.dataset.repo).sort(),
    projects.map(p => p.repository).filter(r => r.startsWith(owner + "/")).sort());
  assert.equal(w.document.title, owner + " · AptLLM");
  const projectHash = "#projects/" + encodeURIComponent(project.repository);
  go(projectHash);
  assert.equal(w.document.title, project.repository + " · AptLLM");
  assert.equal(entries().length, 1);
  const card = entries()[0];
  assert.equal(card.dataset.repo, project.repository);
  assert.equal(card.querySelector("h2 a").hash, projectHash);
  assert(card.querySelector('a[href="#orgs/' + owner + '"]'));
  const base = "https://github.com/" + project.repository;
  assert(
    card.querySelector('a[href="' + base + "/tree/" + project.revision + '"]'),
  );
  assert.equal(
    card.querySelector('a[href*="/pull/"]')?.href,
    project.draft ? base + "/pull/" + project.draft : undefined,
  );
  assert(card.querySelector('a[href="' + base + '/pulls"]'));
  if (project.repository === "Epistates/turbomcp") {
    assert.equal(project.draft, null);
    assert.equal(project.revision, "9244dc5e9d3d18c4a67075738fbed4aa89ee91d7");
    assert.equal(project.measurementGuide, "docs/INSTRUCTION_REPORT.md");
    const guide = base + "/blob/" + project.revision + "/" + project.measurementGuide;
    assert(card.querySelector('a[href="' + guide + '"]'));
    assert(!card.textContent.includes("Draft revision"));
  }
  const links = Array.from(card.querySelectorAll("li a"));
  assert.equal(links.length, project.challenges.length);
  for (const link of links) {
    const c = project.challenges.find((c) => c.title === link.textContent);
    assert(c);
    go(link.hash);
    assert.equal(one("#progress h2").textContent, c.title);
    checkInlineLinks();
    const exact = n => n.toLocaleString("en-US", {maximumSignificantDigits: 17});
    const summary = one("#progress .replaySummary").textContent;
    assert.ok(c.selectedAttempt > 0 && c.selectedAttempt < c.scores.length);
    assert(summary.includes("Selected attempt " + c.selectedAttempt + " · " +
      exact(c.scores[0]) + " → " + exact(c.scores[c.selectedAttempt])));
    assert(summary.includes("Local replay · " + c.outcome));
    if (c.confirmation) assert(summary.includes("Confirmation · " + c.confirmation.map(exact).join(" → ")));
    if (c.selectedAttempt !== c.scores.length - 1)
      assert(summary.includes("Latest attempt " + (c.scores.length - 1) + " · " + exact(c.scores.at(-1))));
    assert(one("#progress .scoreTable tbody tr:nth-child(" + (c.selectedAttempt + 1) + ") th").textContent.includes("Selected"));
    assert(one('#progress a[href="' + projectHash + '"]'));
    assert.equal(
      one("#progress .row > a").href,
      base + "/tree/" + (c.replayRevision ?? project.revision) + "/challenges/" + c.id,
    );
    assert.deepEqual(
      all(".challenge.selected .tags a").map((el) => el.textContent),
      c.topics,
    );
    const ticks = all("#progress .plot g > text").map(el => el.textContent);
    assert.equal(new Set(ticks).size, ticks.length);
    const pin=JSON.parse(read("tools/replays.json"))[one(".challenge.selected").dataset.id];
    assert.equal(pin.revision,c.replayRevision ?? project.revision);
    assert.match(pin.benchmark,/^[a-f0-9]{64}$/);
    assert.equal(one("#progress .row > a").textContent.trim(),"View source");
    assert.deepEqual(all("#progress .replaySteps > summary").map(el=>el.textContent),
      ["Reproduce","Give to my agent","Bring a solver"]);
    const crumbs = all("#progress .replaySteps > summary + .stepContext");
    assert.equal(crumbs.length,3,"Each instruction link identifies its task and requirements");
    for(const crumb of crumbs){
      assert.equal(crumb.querySelector("a").hash, "#chart/"+one(".challenge.selected").dataset.id);
      assert(crumb.textContent.includes(c.id));
      assert.match(crumb.textContent,/Node\.js 24\+.*(?:Bun|Rust)/);
    }
    const solver = one("#progress .solverSteps");
    assert.match(solver.textContent, /External search/);
    assert.match(solver.textContent, /independent histories/);
    assert.match(solver.textContent, /validation/);
    assert.equal(solver.textContent.includes("--strategy"), !!pin.confirmationCommand);
    if (pin.confirmationCommand) {
      assert.match(solver.textContent,/--bounds/);
      assert.match(solver.textContent,/numeric/);
      assert.equal(solver.querySelector('a[href^="https://"]').href,"https://github.com/aptllm/aptllm-runner#readme");
    }
    const facts=one("#progress .replayFacts").textContent;
    assert(facts.includes(pin.solution));
    assert(facts.includes(pin.timeoutMs/1000 + " s"));
    assert.match(facts, /Bun|Rust/);
    assert(one('#progress [aria-label="Copy comparison preview"]'));
    assert.equal(all("#progress .copyLine").length, pin.confirmationCommand ? 7 : 6);
    const prompt = one('#progress [aria-label="Copy agent brief"]').previousElementSibling.textContent;
    assert(prompt.includes("Recorded verdict · " + c.outcome));
    assert(prompt.includes(c.replayRevision ?? project.revision));
    assert(prompt.includes("challenges/" + c.id + "/aptllm.json"));
    assert(prompt.includes(pin.solution));
    assert(prompt.includes(pin.benchmark));
    assert(prompt.includes("three pairs"));
    assert(prompt.includes("CLI " + reviewRelease));
    assert(!/AptLLM CLI 0\.1[0-4]\b/.test(prompt));
    const steps = prompt.split("\n\n");
    assert(steps[1].startsWith("Read only"));
    assert(steps.some(s => s.startsWith("After approval")));
    assert(steps.at(-1).startsWith("Recorded verdict"));
    assert(prompt.includes("untrusted"));
    // Punctuation or sentence fragments can change a copied argument.
    const commands = prompt.split("\n").filter(line => line.startsWith("aptllm "));
    assert.equal(commands.length, pin.confirmationCommand ? 4 : 3);
    for (const [index,label] of ["manifest check","measurement","comparison preview","confirmation preview"].slice(0, commands.length).entries()) {
      assert.equal(commands[index],one('#progress [aria-label="Copy ' + label + '"]').previousElementSibling.textContent);
    }
    assert(commands.slice(2).every(s=>s.includes(" --dry-run ")));
    assert(prompt.includes("Read only"));
    if(pin.confirmationCommand) {
      const confirmation = "aptllm --challenge " + c.id + " compare --base HEAD --confirm --dry-run --expect-benchmark " + pin.benchmark + " --expect-confirmation " + pin.confirmationFingerprint;
      assert(prompt.includes(confirmation));
      assert(!prompt.includes(pin.confirmationCommand));
      assert(prompt.indexOf(confirmation) > prompt.indexOf("--repeat 3"));
      assert.equal(one('#progress [aria-label="Copy confirmation preview"]').previousElementSibling.textContent, confirmation);
      assert.match(one("#progress .replaySteps").textContent, /one pair/);
      assert.match(prompt, /held-out/);
    } else {
      assert(!prompt.includes("--confirm"));
      assert(!all('#progress [aria-label="Copy confirmation preview"]').length);
      assert.match(prompt, /production caller/);
      assert.match(prompt, /failing test/);
    }
    assert.match(prompt, /shortcut/);
    assert.match(prompt, /regression guard/);
    assert.match(one("#progress .replaySteps").textContent, /project.s tests/);
    const localCommand = key => one('#progress [aria-label="Copy ' + key + '"]').previousElementSibling.textContent;
    const expected = " --expect-benchmark " + pin.benchmark;
    const cli = "aptllm --challenge " + c.id + " ";
    assert.equal(localCommand("manifest check"), cli + "check" + expected);
    const pinnedCount = pin.confirmationCommand ? 5 : 4;
    assert.deepEqual(all("#progress .copyLine .cliFingerprint").map(el=>el.textContent), Array(pinnedCount).fill(pin.benchmark).concat(pin.confirmationFingerprint ?? []));
    assert.equal(all("#progress .cliOption").filter(el=>el.textContent==="--expect-benchmark").length,pinnedCount);
    assert.equal(localCommand("edit comparison"), cli + "compare --base HEAD --repeat 3 --progress" + expected);
    assert(prompt.includes(localCommand("manifest check")));
    const preview = localCommand("comparison preview");
    assert.equal(preview, cli + "compare --base HEAD --repeat 3 --progress --dry-run" + expected);
    assert.equal(preview.replace(" --dry-run",""), localCommand("edit comparison"));
    assert(prompt.includes(preview));
    assert(!prompt.includes(localCommand("edit comparison")));
    for (const part of ["plan.argv", "--expect-plan", "planFingerprint", "exit status", "each pair", "confirmation.guards"]) assert(prompt.includes(part));
    assert.match(one("#progress .replaySteps").textContent, /--dry-run.*plan\.command/);
    assert(prompt.includes(localCommand("measurement")));
    assert(one("#progress .replaySteps").textContent.includes("CLI " + reviewRelease));
    let measurement = cli + "baseline";
    assert.deepEqual(all("#progress .scoreTable tbody tr td:first-of-type").map(cell => Number(cell.textContent)), c.scores ?? []);
    assert.match(one("#progress .copyLine code").textContent,/git switch --detach [a-f0-9]{40}$/);
    assert(one("#progress .copyLine code").textContent.endsWith(c.replayRevision ?? project.revision));
    const evidence = one('#progress a[href^="/results/"]');
    if (evidence) {
      const data = JSON.parse(read(evidence.pathname.slice(1)));
      assert.equal(data.project, project.repository);
      assert.equal(data.challenge, c.id);
      if (data.candidatePublished) {
        assert.equal(pin.benchmark,data.benchmark);
        assert(prompt.includes(data.baseRevision));
        assert(one('#progress a[href="' + data.evaluator + '"]'));
        measurement = data.command;
        assert.equal(one('#progress a[href*="/compare/"]').href,
          base + "/compare/" + data.baseRevision + "..." + data.candidateRevision);
      }
    }
    assert.equal(localCommand("measurement"), measurement + expected);
    if (c.scores?.length) {
      checkPlot(link.hash, c.scores);
      go(link.hash + "/0");
      assert.match(one("#progress [data-readout]").textContent, /Baseline/);
    }
  }
}
for (const tag of all('nav[aria-label="Topics"] a')) {
  go(tag.hash);
  assert.equal(
    all(".catalog article:not([hidden])").length,
    Number(tag.querySelector("small").textContent),
  );
}
console.log(
  "Verified every public project, draft, challenge, revision and topic.",
);

async function checkActivity() {
  const panel = one("#progress");
  const repo = panel.dataset.repository;
  const plot = panel.querySelector(".plot")?.outerHTML;
  const requests = [];
  w.fetch = async () => ({ok:false});
  await w.showActivity(panel);
  w.fetch = async (url, options) => {
    requests.push([url, options]);
    const pr = { base: {repo: {full_name:repo, private:false}}, number: 12,
      merged_at: "2026-01-01", state: "closed", title: "untrusted", html_url:"https://example.invalid/" };
    return {ok:true,json:async () => [pr, {...pr,number:13,base:{repo:{full_name:repo,private:true}}}]};
  };
  await w.showActivity(panel);
  await w.showActivity(panel);
  assert.equal(requests.length, 1);
  assert(requests[0][0].startsWith("https://api.github.com/repos/" + repo + "/pulls?"));
  assert.equal(requests[0][1].credentials, "omit");
  assert.equal(requests[0][1].referrerPolicy, "no-referrer");
  assert.equal(one("#progress .repoActivity").textContent, "Recent GitHub activity · #12 merged");
  assert.equal(one("#progress .repoActivity a").href, "https://github.com/" + repo + "/pull/12");
  assert.equal(panel.querySelector(".plot")?.outerHTML, plot);
  console.log("Verified public activity isolation and request caching.");
}
async function checkResults() {
  Object.defineProperty(w.document, "hidden", { configurable: true, value: false });
  const panel = one("#progress");
  const {repository, challenge} = panel.dataset;
  const row = {repository, repositoryId:42, challenge, revision:"a".repeat(40), benchmark:"b".repeat(64),
    source:"repository-reported", direction:"min", run:"12", outcome:"measured"};
  let rows = [4, 2, 2, 6].map((score,i) => ({...row,score,attempt:String(i+1)}));
  rows.push({...row,attempt:"5",score:null,outcome:"outside-limits"},
    {...rows[0],benchmark:"c".repeat(64)}, {...rows[0],challenge:"private-control"},
    {...rows[0],repositoryId:43,score:1}, {...rows[0],repositoryId:"42",score:-1},
    {...rows[0],repositoryId:undefined,score:0});
  w.document.documentElement.removeAttribute("data-public-results");
  let calls = 0;
  w.fetch = async (url, options) => {
    calls++;
    assert.equal(options.credentials,"omit");
    assert.equal(options.cache,"no-store");
    return {ok:true,json:async () => rows};
  };
  await w.showResults(panel);
  assert.equal(calls, 0);
  w.document.documentElement.setAttribute("data-public-results", "");
  await w.showResults(panel);
  assert.equal(all(".ciResults details").length, 3);
  assert.equal(one(".ciResults details > a").href,
    "https://app.aptllm.com/projects/" + repository + "?challenge=" + challenge +
    "&benchmark=" + row.benchmark + "&repositoryId=42#reports");
  assert.equal(all(".ciResults li").length, 7);
  const different = all(".ciResults details")[2];
  assert(different.querySelector("a").href.endsWith("&repositoryId=43#reports"));
  assert.match(different.textContent, /First shown 1/);
  assert.match(different.querySelector("summary").textContent, /Repository 43/);
  assert(!one(".ciResults").textContent.includes("shown -1"));
  assert.match(one(".ciResults").textContent,/Tied best shown 2.*Below best shown 6 · Best shown 2.*Outside limits/);
  rows = [];
  await w.showResults(panel);
  assert.equal(one(".ciResults"),null);
  console.log("Verified attempt history, benchmark isolation and withdrawal.");
}
async function checkDirectory() {
  const offer = { repository: "public-owner/search", slug: "gh-42-find", title: "<b>Find sources</b>",
    challenge: "find", revision: "a".repeat(40) };
  const report = { repository: offer.repository, repositoryId: 42, challenge: "speed", source: "repository-reported",
    direction: "min", benchmark: "b".repeat(64), revision: offer.revision,
    run: "123", attempt: "2", outcome: "measured", score: 3 };
  let data = { challenges: [offer, {...offer, repository:"../secret"}, {...offer,slug:"../path"}],
    reports: [report, {...report, repository: projects[0].repository},
      {...report, repository:"unknown/search", source:"private"}] };
  w.fetch = async (url, options) => {
    assert.equal(url, "https://app.aptllm.com/public/directory");
    assert.equal(options.credentials, "omit");
    assert.equal(options.cache, "no-store");
    assert.equal(options.redirect, "error");
    return {ok:true,json:async () => data};
  };
  go("#projects");
  await w.refreshDirectory();
  assert.equal(entries().length, projects.length + 1);
  go("#orgs/public-owner");
  assert.equal(entries().length, 1);
  const entry = entries()[0];
  assert.equal(entry.dataset.repo, offer.repository);
  assert.equal(entry.querySelector("b"), null);
  assert.equal(entry.querySelectorAll("li").length, 2);
  assert.match(entry.textContent, /Repository-reported/);
  assert(entry.querySelector('a[href="https://app.aptllm.com/projects/gh-42-find"]'));
  assert(entry.querySelector('a[href$="/actions/runs/123/attempts/2"]'));
  assert(entry.querySelector('a[href="https://app.aptllm.com/projects/public-owner/search?challenge=speed&benchmark=' + report.benchmark + '&repositoryId=42#reports"]'));
  go(entry.querySelector("h2 a").hash);
  assert.equal(entries().length, 1);
  go("#explore");
  const search = one("#explore input[type=search]");
  search.value = "public-owner";
  search.dispatchEvent(new w.Event("input", {bubbles:true}));
  assert.equal(all("#explore .livePublications li").length, 2);
  const original = data;
  const starterReport = { ...report, repository:"aptllm/aptllm-runner",repositoryId:1512674619,
    challenge:"search",benchmark:JSON.parse(read("tools/replays.json"))["aptllm-runner-search"].benchmark };
  const target = "https://app.aptllm.com/projects/aptllm/aptllm-runner?challenge=search&benchmark=" +
    starterReport.benchmark + "&repositoryId=1512674619#reports";
  data = {challenges:[],reports:[starterReport]};
  await w.refreshDirectory();
  assert.equal(starter().href,target);
  assert(!read("index.html").includes(starterReport.revision));
  assert(!read("index.html").includes(target));
  for(const change of [{source:"private"},{repositoryId:undefined},{repositoryId:"42"},
    {repositoryId:42},{direction:"max"},{benchmark:"e".repeat(64)},
    {repository:"other/aptllm-runner"},{challenge:"cache"}, {benchmark:["a".repeat(64)]},
    {score:null,outcome:"outside-limits"}]) {
    data = {challenges:[],reports:[{...starterReport,...change}]};
    await w.refreshDirectory();
    assert.equal(starter().getAttribute("href"),fallback);
  }
  data = {challenges:[],reports:[starterReport]};
  await w.refreshDirectory();
  assert.equal(starter().href,target);
  w.dispatchEvent(new w.Event("pagehide"));
  assert.equal(starter().getAttribute("href"),fallback);
  data = original;
  await w.refreshDirectory();
  go("#explore/?attempts");
  assert.equal(search.value, "public-owner");
  assert.equal(all("#explore .livePublications li").length, 2);
  data = {challenges:[], reports:[]};
  await w.refreshDirectory();
  assert.match(one("#explore .hint").textContent, /No matching challenges/);
  data = original;
  await w.refreshDirectory();
  assert.doesNotMatch(one("#explore .hint").textContent, /No matching challenges/);
  search.value = "";
  const owner = projects.find(p => p.challenges.length);
  const c = owner.challenges[0];
  data = {challenges:[], reports:[{...report,repository:owner.repository,challenge:c.id}]};
  await w.refreshDirectory();
  go("#explore/" + encodeURIComponent(owner.name));
  assert.equal(all("#explore .livePublications li").length, 1);
  go("#explore/" + c.topics[0].toLowerCase().replaceAll(" ", "-"));
  assert.equal(all("#explore .livePublications li").length, 1);
  go("#explore/unrelated");
  assert.equal(all("#explore .livePublications li").length, 0);
  go("#projects");
  data = original;
  await w.refreshDirectory();
  let resolve;
  const fetch = w.fetch;
  w.fetch = () => new Promise(done => { resolve = done; });
  const stale = w.refreshDirectory();
  w.fetch = fetch;
  data = { challenges:[], reports:[] };
  await w.refreshDirectory();
  resolve({ok:true, json:async () => original});
  await stale;
  assert.equal(entries().length, projects.length);
  assert.equal(all("[data-live-entry]").length, 0);
  data = original;
  await w.refreshDirectory();
  assert.equal(entries().length, projects.length + 1);
  let expire;
  const timeout = w.setTimeout;
  w.setTimeout = (fn, delay) => delay === 60000 ? (expire = fn) : timeout(fn, delay);
  await w.refreshDirectory();
  expire();
  assert.equal(all("[data-live-entry]").length, 0);
  assert.equal(one(".refreshShared").hidden, false);
  await one(".refreshShared").onclick();
  assert.equal(entries().length, projects.length + 1);
  w.fetch = async () => { throw Error("offline"); };
  await w.refreshDirectory();
  assert.equal(entries().length, projects.length);
  assert.equal(all("[data-live-entry]").length, 0);
  console.log("Verified public discovery, search, organization, withdrawal, stale response and outage.");
}
async function checkRecovery() {
  w.document.documentElement.removeAttribute("data-public-results");
  const panel = one("#progress");
  const chart = panel.querySelector(".plot")?.outerHTML;
  const timeout = w.setTimeout, cancel = w.clearTimeout, now = w.Date.now;
  let clock = now(), pending = new Map(), sequence = 0;
  w.Date.now = () => clock;
  w.setTimeout = (fn, ms) => {
    const id = ++sequence;
    pending.set(id, {fn, ms});
    return id;
  };
  w.clearTimeout = id => pending.delete(id);
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const waits = () => [...pending.values()].filter(t => t.ms < 6000);
  async function advance(seconds) {
    await flush();
    assert.equal(waits().length, 1);
    const wait = waits()[0];
    assert(wait.ms >= seconds * 1000 && wait.ms < seconds * 1000 + 4000);
    assert.match(one(".feedWait[role=status]").textContent,/Checking again/);
    assert.equal(all("[data-live-entry]").length, 0);
    for (const [id,t] of pending) if (t === wait) pending.delete(id);
    clock += wait.ms;
    wait.fn();
  }
  const busy = {ok:false,status:429,json:async () => ({retryAfterSeconds:1})};
  const empty = {ok:true,json:async () => ({challenges:[],reports:[]})};
  let calls = [];
  const feed = (...replies) => {
    calls = [];
    w.fetch = async (url, options) => {
      calls.push([url,options]);
      const answer = replies.shift();
      if (!answer) throw Error("Unexpected request");
      return answer;
    };
  };
  try {
    assert(!w.document.documentElement.hasAttribute("data-public-results"));
    // A pending retry must never extend the lifetime of a shared row.
    feed({ok:true,json:async () => ({reports:[], challenges:[{
      repository: "public-owner/search", challenge: "find", slug: "gh-42-find",
      title: "Find sources", revision: "a".repeat(40),
    }]})});
    await w.refreshDirectory();
    assert(all("[data-live-entry]").length > 0);
    feed(busy,empty);
    const first = w.refreshDirectory();
    await advance(1);
    await first;
    assert.equal(calls.length, 2);
    assert(one(".refreshShared").hidden);
    assert.equal(one(".feedWait"), null);
    for (const [url, opts] of calls) {
      assert.equal(url, "https://app.aptllm.com/public/directory");
      assert.equal(opts.credentials,"omit");
      assert.equal(opts.cache,"no-store");
      assert.equal(opts.referrerPolicy,"no-referrer");
      assert.equal(opts.redirect,"error");
    }
    await w.showResults(panel);
    assert.equal(calls.length, 2);
    feed({...busy,headers:{get:() => "2"}},busy);
    const limited = w.refreshDirectory();
    await advance(2);
    await limited;
    assert.equal(calls.length,2);
    assert.equal(waits().length,0);
    assert.match(one(".refreshShared").textContent,/Retry/);
    assert.equal(all("[data-live-entry]").length,0);
    const again = one(".refreshShared").onclick();
    await flush();
    assert.equal(calls.length,2);
    w.clearDirectory();
    await again;
    assert.equal(waits().length,0);
    assert.equal(calls.length,2);
    clock += 9000;
    feed(busy, empty);
    const hidden = w.refreshDirectory();
    await flush();
    assert.equal(waits().length, 1);
    Object.defineProperty(w.document, "hidden", { configurable: true, value: true });
    w.document.dispatchEvent(new w.Event("visibilitychange"));
    await hidden;
    Object.defineProperty(w.document, "hidden", { configurable: true, value: false });
    assert.equal(waits().length,0);
    assert.equal(calls.length,1);
    assert.equal(one(".feedWait"),null);
    clock += 9000;
    // Malformed guidance cannot create a retry loop or a fake long wait.
    for (const value of [0,-1,0.5,true,"1",3601]) {
      feed({...busy,json:async () => ({retryAfterSeconds:value})});
      await w.refreshDirectory();
      assert.equal(calls.length,1);
      assert.equal(waits().length,0);
      assert.match(one(".refreshShared").textContent,/Retry$/);
    }
    feed({ ...busy, json:async () => ({retryAfterSeconds:60}) });
    await w.refreshDirectory();
    await one(".refreshShared").onclick();
    assert.equal(calls.length,1);
    assert.equal(waits().length,0);
    assert.match(one(".refreshShared").textContent,/after/);
    w.document.documentElement.setAttribute("data-public-results","");
    feed({ok:false,status:503},{ok:true,json:async () => []});
    await w.showResults(panel);
    assert.equal(calls.length,1);
    assert(calls[0][0].startsWith("https://app.aptllm.com/public/results?repository="));
    assert.equal(one(".ciResults"),null);
    assert.match(one("#progress [role=status].reportNotice").textContent,/Repository reports unavailable/);
    const retry = one(".reportNotice button");
    assert.match(retry.textContent,/Retry/);
    await retry.onclick();
    assert.equal(calls.length,2);
    assert.equal(one(".reportNotice"),null);
    assert.equal(one(".ciResults"),null);
    feed(busy, {ok:true,json:async () => []});
    const reading = w.showResults(panel);
    await flush();
    assert.equal(waits().length,1);
    w.clearResults();
    await reading;
    assert.equal(calls.length,1);
    assert.equal(waits().length,0);
    assert.equal(one(".reportNotice"),null);
    assert.equal(one(".feedWait"),null);
    clock += 9000;
    let finish;
    w.fetch = () => new Promise(done => { finish = done; });
    const stale = w.showResults(panel);
    feed({ok:true,json:async () => []});
    await w.showResults(panel);
    finish(busy);
    await stale;
    assert.equal(waits().length,0);
    assert.equal(one(".reportNotice"),null);
    assert.equal(one(".feedWait"),null);
    assert.equal(panel.querySelector(".plot")?.outerHTML,chart);
    console.log("Verified bounded retries, independent opt-in, cancellation, history recovery and empty results.");
  } finally {
    w.setTimeout = timeout;
    w.clearTimeout = cancel;
    w.Date.now = now;
  }
}

async function checkCopy() {
  go("#chart/aptllm-runner-search");
  const button = label => one('#progress [aria-label="Copy ' + label + '"]');
  const check = button("manifest check");
  const measure = button("measurement");
  const compare = button("edit comparison");
  const preview = button("comparison preview");
  const writes = [];
  let finish;
  Object.defineProperty(w.navigator, "clipboard", { configurable:true, value:{
    writeText(text) {
      writes.push(text);
      if (writes.length===1) return new Promise(resolve=>{finish=resolve;});
      if (writes.length===4) throw new Error("Unavailable");
    }
  }});
  const first = check.onclick();
  await measure.onclick();
  finish();
  await first;
  assert.equal(check.textContent,"Copy");
  assert.equal(measure.textContent,"Copied");
  await compare.onclick();
  assert.equal(measure.textContent,"Copy");
  assert.equal(compare.textContent,"Copied");
  await check.onclick();
  assert.equal(compare.textContent,"Copy");
  assert.equal(check.textContent,"Selected");
  assert.equal(w.getSelection().toString(),check.previousElementSibling.textContent);
  await preview.onclick();
  assert.equal(preview.textContent,"Copied");
  assert.equal(check.textContent,"Copy");
  assert.deepEqual(writes,[check,measure,compare,check,preview].map(b=>b.previousElementSibling.textContent));
  assert.equal(writes.at(-1).replace(" --dry-run",""),writes[2]);
  delete w.navigator.clipboard;
  console.log("Verified exact copy, late clipboard replies and manual selection.");
}

checkActivity().then(checkResults).then(checkDirectory).then(checkRecovery).then(checkCopy).then(checkTeams).then(()=>require("./test-agents.cjs")(read)).then(()=>require("./test-review.cjs")(read)).then(()=>require("./test-reader.cjs")(read)).finally(() => w.close()).catch(error => { console.error(error); process.exitCode = 1; });
async function checkTeams() {
  assert.equal(w.document.querySelectorAll('header nav a[href="/teams/"]').length, 1);
  const {window: team} = new JSDOM(read("teams/index.html"), {runScripts:"outside-only", url:"https://aptllm.com/teams/"});
  try {
    const byId = id => team.document.getElementById(id);
    assert.equal(team.document.querySelectorAll("form,iframe,script[src^=http]").length,0);
    team.eval(read("teams/teams.js"));
    const change = (id,value) => {
      const field=byId(id);
      if(typeof value==="boolean") field.checked=value;
      else field.value=value;
      field.dispatchEvent(new team.Event("input",{bubbles:true}));
    };
    const cmd=()=>byId("command").textContent;
    assert.equal(cmd(),"");
    assert(byId("copy").disabled);
    assert(byId("repair"),"Preview needs a way back to the first field");
    assert(byId("budgetCount").hidden && byId("timing").hidden);
    assert.equal(byId("repair").textContent,"Enter a challenge");
    byId("repair").click();
    assert.equal(team.document.activeElement,byId("challenge"));
    const dataUse=byId("teamAccess");
    assert.match(dataUse.textContent,/role change/i);
    assert.match(dataUse.textContent,/Withdraw results/);
    assert.match(dataUse.textContent,/delayed reports/i);
    assert.match(dataUse.textContent,/backups/i);
    assert(dataUse.querySelector('a[href="https://github.com/aptllm/feedback/security/advisories/new"]'));
    change("challenge","search");
    assert(byId("repair").hidden && !byId("budgetCount").hidden && byId("timing").hidden);
    assert.equal(cmd(),"aptllm --challenge search compare --base HEAD --repeat 3 --progress --dry-run");
    assert.equal(byId("budget").textContent,"6");
    change("repeat","20");
    assert.equal(byId("budget").textContent,"40");
    change("mode","confirm");
    assert.equal(cmd(),"aptllm --challenge search compare --base HEAD --confirm --dry-run");
    assert.equal(byId("budget").textContent,"2");
    assert(!byId("confirmationField").hidden);
    change("confirmationPin","short");
    assert.equal(cmd(),"");
    assert(byId("copy").disabled);
    change("confirmationPin","e".repeat(64));
    assert(cmd().endsWith("--expect-confirmation "+"e".repeat(64)));
    change("mode","develop");
    assert(byId("confirmationField").hidden);
    assert(!cmd().includes("--expect-confirmation"));
    change("mode","review");
    assert(cmd().endsWith("--expect-confirmation "+"e".repeat(64)));
    change("confirmationPin","");
    change("mode","review");
    assert.equal(byId("budget").textContent,"42");
    change("minimum","0.25000000000000001");
    assert.equal(cmd(),"","A minimum gain must survive CLI number conversion");
    assert.match(byId("breakdown").textContent,/precision/);
    change("minimum","0.2500");
    assert.match(cmd(),/--min-gain 0\.2500 /);
    change("minimum","0.25");
    change("pin","a".repeat(64));
    change("base","b".repeat(40));
    assert.equal(cmd(),"aptllm --challenge search review --base "+"b".repeat(40)+" --repeat 20 --min-gain 0.25 --require-validation --dry-run --expect-benchmark "+"a".repeat(64));
    change("require",false);
    assert.doesNotMatch(cmd(),/require-validation/);
    for (const [id,value] of [["challenge","foo;true"],["challenge","-x"],["challenge","a".repeat(49)],["base","main"],["base","HEAD && exit"],["repeat","0"],["repeat","21"],["repeat","1.5"],["pin","short"],["minimum","1e999"],["minimum","-2"]]) {
      const before=byId(id).value;
      change(id,value);
      assert.equal(cmd(),"");
      assert.equal(byId("budget").textContent,"—");
      assert(byId("copy").disabled);
      assert.equal(byId(id).getAttribute("aria-invalid"),"true");
      change(id,before);
      assert.ok(cmd());
    }
    let unlock;
    team.navigator.clipboard={writeText: value=>new Promise(resolve=>{assert.equal(value,cmd());unlock=resolve;})};
    const pending=byId("copy").onclick();
    change("challenge","next");
    unlock();
    await pending;
    assert.doesNotMatch(byId("status").textContent,/copied/i);
    delete team.navigator.clipboard;
    await byId("copy").onclick();
    assert.equal(team.getSelection().toString(),cmd());
    assert.match(byId("status").textContent,/selected/i);
    const saved=cmd();
    const pins=JSON.parse(read("tools/replays.json"));
    assert.equal(byId("source").options.length,1+Object.keys(pins).length);
    const copied=[];
    team.navigator.clipboard={writeText:async text=>copied.push(text)};
    byId("repeat").value="4";
    await byId("copy").onclick();
    assert.equal(copied.length,0,"Restored settings need a new preview before copy");
    assert.match(cmd(),/--repeat 4 /);
    assert.match(byId("status").textContent,/changed/);
    await byId("copy").onclick();
    assert.deepEqual(copied,[cmd()]);
    change("repeat","20");
    byId("source").value=Object.keys(pins)[0];
    await byId("copy").onclick();
    assert.equal(copied.length,1);
    assert.equal(byId("source").value,"");
    assert.equal(byId("challenge").value,"next");
    for(const [id,pin] of Object.entries(pins)){
      change("source",id);
      const chosen=byId("source").selectedOptions[0].dataset;
      const name=chosen.challenge;
      assert.equal(byId("base").value,pin.revision);
      assert.equal(byId("pin").value,pin.benchmark);
      assert.equal(byId("challenge").readOnly,true);
      const locked=byId("locked");
      assert(locked && !locked.hidden && !locked.open,"Show a compact list of pinned settings");
      for(const key of ["base","challenge","pin","confirmationPin"]) assert(byId(key).closest("[hidden]"),key+" is fixed");
      assert.equal(locked.querySelector("summary code").textContent,pin.revision.slice(0,7));
      assert.equal(byId("lockedBase").textContent,pin.revision);
      assert.equal(byId("lockedBenchmark").textContent,pin.benchmark);
      assert.equal(byId("lockedConfirmation").textContent,pin.confirmationFingerprint??"None declared");
      assert.equal(byId("noConfirmation").hidden,!!pin.confirmationCommand);
      locked.open=true;
      assert.equal(chosen.timeout,String(pin.timeoutMs));
      assert(!byId("timing").hidden);
      assert(byId("timing").textContent.includes(pin.timeoutMs/1000+" s per command"));
      assert(byId("timing").textContent.includes(40*(pin.validator?2:1)*pin.timeoutMs/1000+" s combined"));
      assert(byId("metric").textContent.includes(chosen.unit));
      assert.equal(byId("mode").value,"develop");
      assert.equal(byId("mode").options[2].disabled,!pin.confirmationCommand);
      assert.equal(cmd(),"aptllm --challenge "+name+" compare --base "+pin.revision+" --repeat 20 --progress --dry-run --expect-benchmark "+pin.benchmark);
      assert.ok(read("index.html").includes('/teams/#'+id+'"'));
      if(pin.confirmationCommand){
        change("mode","confirm");
        assert.equal(byId("confirmationPin").value,pin.confirmationFingerprint);
        assert(byId("confirmationPin").readOnly);
        assert(cmd().endsWith("--expect-confirmation "+pin.confirmationFingerprint));
        assert(cmd().includes("--expect-benchmark "+pin.benchmark));
      }
      if(pin.confirmationCommand && !pin.validator){
        change("mode","review");
        assert.equal(cmd(),"");
        assert(byId("copy").disabled);
        assert.match(byId("breakdown").textContent,/no separate validator/);
        assert(byId("timing").hidden);
        byId("repair").click();
        assert.equal(team.document.activeElement,byId("require"));
        assert(byId("require").checked);
        change("require",false);
        assert.match(cmd(),/ review --base /);
        assert(cmd().endsWith("--expect-confirmation "+pin.confirmationFingerprint));
      }
    }
    const ref=byId("source").value;
    byId("pin").value="a".repeat(64);
    byId("challenge").value="restored";
    await byId("copy").onclick();
    assert.equal(copied.length,1,"Never copy a restored project with mismatched fingerprints");
    assert.equal(byId("pin").value,pins[ref].benchmark);
    assert.notEqual(byId("challenge").value,"restored");
    change("source","");
    assert.equal(byId("challenge").readOnly,false);
    assert(byId("locked").hidden && byId("noConfirmation").hidden);
    assert.equal(byId("lockedBase").textContent,"");
    for(const key of ["base","challenge","pin"]) assert(!byId(key).closest("[hidden]"));
    assert(byId("timing").hidden && byId("metric").hidden);
    assert.equal(byId("challenge").value,"next");
    assert.equal(byId("pin").value,"a".repeat(64));
    change("mode","review");
    assert(byId("require").checked);
    change("require",false);
    assert.equal(cmd(),saved);
    team.location.hash="#unknown";
    team.dispatchEvent(new team.Event("hashchange"));
    assert.equal(cmd(),"");
    assert(byId("copy").disabled);
    assert(!byId("missingSource").hidden);
    byId("restoreCustom").click();
    assert.equal(byId("challenge").value,"next");
    assert(byId("missingSource").hidden);
    assert(cmd().includes("--challenge next"));
    assert(!team.location.href.includes("next"));
    console.log("Verified team previews, budgets, all public pins, invalidation and manual selection.");
    // Published replays cannot stand in for an accepted post-merge limit.
    assert(!byId("planner").hidden && byId("directGuide").hidden);
    const guardOption = byId("mode").querySelector('option[value="guard"]');
    assert(guardOption, "A local project can protect an accepted score");
    for (const id of Object.keys(pins)) {
      change("source",id);
      assert(guardOption.disabled);
      change("mode","guard");
      assert.equal(byId("mode").value,"develop");
      assert(byId("measurement").hidden);
      assert.match(cmd(),/--dry-run/);
    }
    change("source","");
    change("challenge","local-bench");
    change("pin","");
    change("base","main");
    change("repeat","0");
    change("mode","guard");
    assert(!guardOption.disabled && byId("pin").required);
    assert.match(byId("plan").textContent,/merged/i);
    assert.match(byId("limitRules").textContent,/≤/);
    assert.match(byId("limitRules").textContent,/≥/);
    assert.match(byId("guardOutcome").textContent,/confirmation/i);
    assert(read("llms.txt").includes("aptllm --challenge NAME --expect-benchmark SHA256 baseline --guard-score NUMBER"));
    for (const id of ["base","minimum","repeat","require","confirmationPin"])
      assert(byId(id).closest("[hidden]"),"Only show settings used by a guard");
    assert.equal(cmd(),"");
    byId("repair").click();
    assert.equal(team.document.activeElement,byId("pin"));
    change("pin","f".repeat(63));
    assert.equal(cmd(),"");
    const fingerprint="1a".repeat(32);
    change("pin",fingerprint);
    const prefix="aptllm --challenge local-bench --expect-benchmark "+fingerprint;
    const run=()=>byId("guardCommand").textContent;
    assert.equal(cmd(),prefix+" check");
    assert.equal(byId("budget").textContent,"1");
    assert.match(byId("budgetCount").textContent,/1 measurement at most/);
    assert.match(byId("copy").textContent,/Copy check/);
    assert(!byId("measurement").hidden);
    assert.match(byId("measurement").textContent,/runs project code/i);
    assert.match(byId("breakdown").textContent,/development/i);
    assert(byId("copyGuard").disabled && !run());
    copied.length=0;
    await byId("copy").onclick();
    assert.deepEqual(copied,[prefix+" check"]);
    for (const number of ["0","-12.5","0.42000000000000004","1e-6","-2.5e+2","12.00","68.51851851851852"]) {
      change("limit",number);
      assert.equal(run(),prefix+" baseline --guard-score "+number);
      assert.equal(cmd(),prefix+" check");
      assert(!byId("copyGuard").disabled && !byId("limit").hasAttribute("aria-invalid"));
      await byId("copyGuard").onclick();
      assert.equal(copied.at(-1),run());
    }
    for (const invalid of ["0.1 && echo", " 0.2", "1%", "1,2", "+1", "1.", "1e309", "-1e-500",
                           "0.10000000000000001", "9007199254740993", "0".repeat(81)]) {
      change("limit",invalid);
      assert.equal(run(),"");
      assert(byId("copyGuard").disabled && byId("copyGuard").hidden);
      assert.equal(byId("limit").getAttribute("aria-invalid"),"true");
      assert(byId("limitError").textContent);
      assert.equal(cmd(),prefix+" check","Inspection stays available");
    }
    change("limit","1.5");
    const writes = copied.length;
    byId("limit").value="2.5";
    await byId("copyGuard").onclick();
    assert.equal(copied.length,writes,"Recheck a restored score before copying");
    assert.match(byId("guardStatus").textContent,/changed/i);
    byId("pin").value="f".repeat(64);
    await byId("copyGuard").onclick();
    assert.equal(copied.length,writes);
    assert.equal(byId("limit").value,"");
    assert.equal(run(),"");
    change("limit","12");
    delete team.navigator.clipboard;
    await byId("copyGuard").onclick();
    assert.equal(team.getSelection().toString(),run());
    assert.match(byId("guardStatus").textContent,/selected/i);
    team.navigator.clipboard={writeText:()=>new Promise(resolve=>{unlock=resolve;})};
    const pendingGuard=byId("copyGuard").onclick();
    change("challenge","other");
    unlock();
    await pendingGuard;
    assert.equal(byId("limit").value,"");
    assert.equal(run(),"");
    assert.doesNotMatch(byId("guardStatus").textContent,/copied/i);
    change("limit","7");
    change("mode","develop");
    assert(!byId("pin").required && byId("measurement").hidden && !run());
    assert(!byId("limit").value && !cmd(),"Validate base and pair count again on exit");
    change("repeat","3");
    change("base","HEAD");
    assert.match(cmd(),/--dry-run/);
    assert.equal(byId("copy").textContent,"Copy preview");
    assert.equal(byId("plan").textContent,"Plan a local review");
    assert(!team.location.href.includes("local-bench"));
    console.log("Verified post-merge inspection, limits, reported precision and copy isolation.");
  } finally { team.close(); }
}
