// Run with the same jsdom installation as tools/render.cjs.
const { JSDOM } = require("jsdom");
const assert = require("node:assert/strict");
const read = (path) => require("node:fs").readFileSync(path, "utf8");
const projects = JSON.parse(read("projects.json"));
assert.match(read("llms.txt"), /releases\/tag\/v0\.10\.0/);
assert.match(read("llms.txt"), /check --validate/);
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
assert.match(one(".purpose").textContent, /developers and coding agents/);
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
function go(hash) {
  w.history.replaceState(null, "", hash);
  w.dispatchEvent(new w.Event("hashchange"));
}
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
  const links = Array.from(card.querySelectorAll("li a"));
  assert.equal(links.length, project.challenges.length);
  for (const link of links) {
    const c = project.challenges.find((c) => c.title === link.textContent);
    assert(c);
    go(link.hash);
    assert.equal(one("#progress h2").textContent, c.title);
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
    assert.equal(all("#progress .copyLine").length, 5);
    const prompt = one('#progress [aria-label="Copy agent brief"]').previousElementSibling.textContent;
    assert(prompt.includes(c.replayRevision ?? project.revision));
    assert(prompt.includes("challenges/" + c.id + "/aptllm.json"));
    assert(prompt.includes("Read only"));
    assert.match(prompt, /production caller/);
    assert.match(prompt, /failing test/);
    assert.match(prompt, /shortcut/);
    assert.match(prompt, /regression guard/);
    assert.match(one("#progress .replaySteps").textContent, /project.s tests/);
    const localCommand = key => one('#progress [aria-label="Copy ' + key + '"]').previousElementSibling.textContent;
    assert.equal(localCommand("edit comparison"), "aptllm --challenge " + c.id + " compare --base HEAD --repeat 3 --progress");
    assert.deepEqual(all("#progress .scoreTable tbody tr td:first-of-type").map(cell => Number(cell.textContent)), c.scores ?? []);
    assert.match(one("#progress .copyLine code").textContent,/git switch --detach [a-f0-9]{40}$/);
    assert(one("#progress .copyLine code").textContent.endsWith(c.replayRevision ?? project.revision));
    const evidence = one('#progress a[href^="/results/"]');
    if (evidence) {
      const data = JSON.parse(read(evidence.pathname.slice(1)));
      assert.equal(data.project, project.repository);
      assert.equal(data.challenge, c.id);
      if (data.candidatePublished) {
        assert(one('#progress a[href="' + data.evaluator + '"]'));
        assert.equal(localCommand("measurement"), data.command);
        assert.equal(one('#progress a[href*="/compare/"]').href,
          base + "/compare/" + data.baseRevision + "..." + data.candidateRevision);
      }
    }
    if (c.scores?.length) {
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
  const panel = one("#progress");
  const {repository, challenge} = panel.dataset;
  const row = {repository, challenge, revision:"a".repeat(40), benchmark:"b".repeat(64),
    source:"repository-reported", direction:"min", run:"12", outcome:"measured"};
  let rows = [4, 2, 2, 6].map((score,i) => ({...row,score,attempt:String(i+1)}));
  rows.push({...row,attempt:"5",score:null,outcome:"outside-limits"},
    {...rows[0],benchmark:"c".repeat(64)}, {...rows[0],challenge:"private-control"});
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
  assert.equal(all(".ciResults details").length, 2);
  assert.equal(all(".ciResults li").length, 6);
  assert.match(one(".ciResults").textContent,/Tied 2.*Regressed 6 · Best shown 2.*Outside limits/);
  rows = [];
  await w.showResults(panel);
  assert.equal(one(".ciResults"),null);
  console.log("Verified attempt history, benchmark isolation and withdrawal.");
}
async function checkDirectory() {
  Object.defineProperty(w.document, "hidden", { configurable: true, value: false });
  const offer = { repository: "public-owner/search", slug: "gh-42-find", title: "<b>Find sources</b>",
    challenge: "find", revision: "a".repeat(40) };
  const report = { repository: offer.repository, challenge: "speed", source: "repository-reported",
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
  assert(entry.querySelector('a[href="https://app.aptllm.com/projects/gh-42-find"]'));
  assert(entry.querySelector('a[href$="/actions/runs/123/attempts/2"]'));
  assert(entry.querySelector('a[href="https://app.aptllm.com/projects/public-owner/search#reports"]'));
  go(entry.querySelector("h2 a").hash);
  assert.equal(entries().length, 1);
  go("#explore");
  const search = one("#explore input[type=search]");
  search.value = "public-owner";
  search.dispatchEvent(new w.Event("input", {bubbles:true}));
  assert.equal(all("#explore .livePublications li").length, 2);
  const original = data;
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
checkActivity().then(checkResults).then(checkDirectory).finally(() => w.close()).catch(error => { console.error(error); process.exitCode = 1; });
