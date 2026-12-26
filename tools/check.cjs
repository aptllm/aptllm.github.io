// Run with the same jsdom installation as tools/render.cjs.
const { JSDOM } = require("jsdom");
const assert = require("node:assert/strict");
const read = (path) => require("node:fs").readFileSync(path, "utf8");
const projects = JSON.parse(read("projects.json"));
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
    const evidence = one('#progress a[href^="/results/"]');
    if (evidence) {
      const data = JSON.parse(read(evidence.pathname.slice(1)));
      assert.equal(data.project, project.repository);
      assert.equal(data.challenge, c.id);
      if (data.candidatePublished) {
        assert(one('#progress a[href="' + data.evaluator + '"]'));
        assert.equal(one("#progress .join code").textContent, data.command);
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
checkActivity().then(checkResults).finally(() => w.close()).catch(error => { console.error(error); process.exitCode = 1; });
