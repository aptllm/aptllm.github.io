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
assert.equal(entries().length, projects.filter((p) => p.draft !== null).length);
assert.equal(
  all('#start a[href*="/pull/"],#explore a[href*="/pull/"]').length,
  0,
);
for (const project of projects) {
  go("#projects/" + encodeURIComponent(project.repository));
  assert.equal(entries().length, 1);
  const card = entries()[0];
  assert.equal(card.dataset.repo, project.repository);
  const base = "https://github.com/" + project.repository;
  assert(
    card.querySelector('a[href="' + base + "/tree/" + project.revision + '"]'),
  );
  assert.equal(
    card.querySelector('a[href*="/pull/"]')?.href,
    project.draft ? base + "/pull/" + project.draft : undefined,
  );
  const links = Array.from(card.querySelectorAll("li a"));
  assert.equal(links.length, project.challenges.length);
  for (const link of links) {
    const c = project.challenges.find((c) => c.title === link.textContent);
    assert(c);
    go(link.hash);
    assert.equal(one("#progress h2").textContent, c.title);
    assert.equal(
      one("#progress .row > a").href,
      base + "/tree/" + project.revision + "/challenges/" + c.id,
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
        assert.equal(one("#progress .join code").textContent, data.command);
        assert.equal(one('#progress a[href*="/compare/"]').href,
          base + "/compare/" + data.baseRevision + "..." + project.revision);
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
