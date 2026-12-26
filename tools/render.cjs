// Offline build. Only accept the reviewed public dashboard export.
const { JSDOM } = require("jsdom");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const read = (p) => fs.readFileSync(p, "utf8");
const { items, pages, projects, explore, directory } = JSON.parse(
  read(process.argv[2]),
);
assert.deepEqual(projects, JSON.parse(read("projects.json")));
const dom = (html) => new JSDOM(html, { url: "https://aptllm.com/" });
const site = dom(read("index.html"));
const d = site.window.document;
const parse = (html) => dom(html).window.document;
const all = (el, s) => Array.from(el.querySelectorAll(s));
const topic = (t) => t.toLowerCase().replaceAll(" ", "-");
const addLink = (parent, href, label) => {
  const a = d.createElement("a");
  a.href = href;
  a.textContent = label;
  parent.append(a);
};
const byId = new Map(items.map((item) => [item.id, item]));
assert.equal(byId.size, items.length);
const dashboard = parse(pages[0]).querySelector("#dashboard");
const list = parse(explore).querySelector(".discover");
const projectsPage = parse(directory).querySelector(".projectDirectory");
projectsPage.id = "projectDirectory";
projectsPage.hidden = true;
d.querySelector("#dashboard").replaceWith(dashboard);
d.querySelector("#explore").replaceChildren(list);
d.querySelector(".projectDirectory")?.remove();
d.querySelector("#explore").after(projectsPage);
all(d, "template").forEach((t) => t.remove());
const start = d.querySelector("#start > div");
start.querySelectorAll("a").forEach((a) => a.remove());
for (const node of [...start.childNodes])
  if (node.nodeType === 3) node.remove();
addLink(start, "#projects", "Browse projects →");

dashboard.querySelector(".freeHint").textContent =
  "Start contributing for free →";
dashboard.querySelector(".disclosure").textContent =
  "Charts show reviewed measurements on pinned revisions. GitHub activity updates separately. Scores include baselines. Confirmation is reported separately. Each project reviews contributions on GitHub.";
dashboard.querySelector("#activity h2").textContent = "Experiment results";
dashboard.querySelector("#activity a[aria-label]")?.remove();
dashboard
  .querySelector('.filters nav a[href="/"]')
  .setAttribute("href", "#dashboard");
const select = dashboard.querySelector(".filters select");
for (const o of [...select.options]) o.value = topic(o.value);
const group = d.createElement("optgroup");
group.label = "Projects";
for (const p of [...projects].sort((a, b) => a.name.localeCompare(b.name))) {
  const option = d.createElement("option");
  option.textContent = p.name;
  group.append(option);
}
select.append(group);
select.setAttribute("aria-label", "Topic or project");
list.querySelector('a[href*="kind=Repository"]')?.remove();
list.querySelector('a[href*="sort=recent"]')?.remove();
list.querySelector(".startHere p").textContent =
  "Define a metric and a repeatable check. Run it locally or in GitHub Actions.";
list.querySelector(".directoryTitle nav a").textContent = "All results";
for (const card of all(dashboard, ".challenge")) {
  const item = byId.get(card.dataset.id);
  card.dataset.project = item.project;
  card.dataset.topics = item.topics.map(topic).join(" ");
  card.dataset.improved = String(item.outcome === "Improved");
  card.dataset.scores = item.points.length;
  card.querySelector(".projectName").href = "#chart/" + item.id;
  const tags = d.createElement("div");
  tags.className = "tags";
  for (const tag of item.topics) addLink(tags, "#explore/" + topic(tag), tag);
  card.querySelector(".chartLink").after(tags);
}
for (const entry of all(list, ".catalog article")) {
  const item = byId.get(entry.dataset.id);
  assert(item);
  entry.dataset.scores = item.points.length;
  const a = d.createElement("a");
  a.href = "#explore/" + encodeURIComponent(item.project);
  a.textContent = item.project;
  entry.querySelector(".metadata").prepend(a);
}
function routes(el) {
  for (const a of all(el, 'a[href^="/"]')) {
    const url = new URL(a.getAttribute("href"), "https://aptllm.com");
    const get = (k) => url.searchParams.get(k);
    if (url.pathname.startsWith("/orgs/") || url.pathname.startsWith("/projects/"))
      a.href = url.pathname.startsWith("/orgs/")
        ? "#orgs/" + encodeURIComponent(url.pathname.slice(6))
        : "#projects/" + encodeURIComponent(url.pathname.slice(10));
    else if (url.pathname === "/configure")
      a.href = "https://github.com/aptllm/aptllm-cli#measure-a-change";
    else if (get("chart")) {
      assert(byId.has(get("chart")));
      a.href =
        "#chart/" +
        get("chart") +
        (get("point") !== null ? "/" + get("point") : "");
    } else if (get("repo"))
      a.href = "#projects/" + encodeURIComponent(get("repo"));
    else if (get("view"))
      a.href =
        "#" +
        get("view") +
        (get("topic") ? "?topic=" + encodeURIComponent(get("topic")) : "");
    else if (url.pathname === "/explore")
      a.href =
        "#explore/" +
        encodeURIComponent(get("project") || topic(get("topic") || "")) +
        (get("sort") === "attempts" ? "?attempts" : "");
  }
}
for (const el of [dashboard, list, projectsPage]) routes(el);
for (const el of all(list, "[id^=mini-]")) {
  const id = "explore-" + el.id;
  for (const ref of all(el.closest("svg"), '[fill="url(#' + el.id + ')"]'))
    ref.setAttribute("fill", "url(#" + id + ")");
  el.id = id;
}
for (const [i, item] of items.entries()) {
  const panel = parse(pages[i]).querySelector("#progress");
  assert.equal(panel.querySelector("h2").textContent, item.title);
  routes(panel);
  const join = d.createElement("div");
  join.className = "row join";
  const command = d.createElement("code");
  command.textContent =
    "aptllm --challenge " + item.href.split("/").pop() + " baseline";
  join.append(command);
  const project = projects.find((p) => p.repository === item.sourceRepo);
  assert.ok(project);
  addLink(
    join,
    item.href,
    "Browse source ↗",
  );
  const file = "results/" + item.id + ".json";
  if (fs.existsSync(file)) {
    const evidence = JSON.parse(read(file));
    const revision = evidence.candidatePublished ? evidence.candidateRevision : project.revision;
    assert.match(revision, /^[a-f0-9]{40}$/);
    assert.equal(evidence.evaluator, "https://github.com/" + project.repository +
      "/tree/" + revision + "/challenges/" + evidence.challenge);
    assert.equal(evidence.evaluator, item.href);
    assert.equal(evidence.project, project.repository);
    assert.equal(evidence.challenge, item.href.split("/").pop());
    assert.equal(evidence.direction, item.direction);
    if (evidence.candidatePublished) {

      assert.match(evidence.baseRevision, /^[a-f0-9]{40}$/);
      for (const hash of [evidence.benchmark, evidence.baseSha256, evidence.candidateSha256])
        assert.match(hash, /^[a-f0-9]{64}$/);
      assert.ok(evidence.baseline.length > 0);
      assert.equal(evidence.baseline.length, evidence.candidate.length);
      assert.equal(item.points.length, 2);
      for (const [i, runs] of [evidence.baseline, evidence.candidate].entries())
        assert.ok(runs.every(Number.isFinite) &&
          runs.reduce((a, b) => a + b, 0) / runs.length === item.points[i].score,
          "Paired evidence disagrees with chart " + item.id);
      command.textContent = "aptllm --challenge " + evidence.challenge +
        " compare --base " + evidence.baseRevision + " --repeat " + evidence.baseline.length;
      assert.equal(evidence.command, command.textContent);
    }
    const note = d.createElement("p");
    if (evidence.baseline.length && evidence.candidate.length) {
      const mean = (values) =>
        values.reduce((a, b) => a + b, 0) / values.length;
      const before = mean(evidence.baseline);
      const after = mean(evidence.candidate);
      const change = before > 0 ? 100 * (after / before - 1) : null;
      note.append(
        evidence.metric +
          " · " +
          before.toLocaleString("en-US", { maximumSignificantDigits: 8 }) + " → " +
          after.toLocaleString("en-US", { maximumSignificantDigits: 8 }) +
          (change === null ? "" : " (" + (change > 0 ? "+" : "") + change.toFixed(2) + "%)") +
          " · Local replay, " +
          evidence.baseline.length +
          " baseline and " +
          evidence.candidate.length +
          " candidate runs. ",
      );
    }
    if (evidence.candidatePublished === false)
      note.append("Candidate unpublished. ");
    if (evidence.candidatePublished) {
      addLink(note, evidence.evaluator, "Replay at " + revision.slice(0, 7) + " ↗");
      note.append(" · ");
      addLink(note, "https://github.com/" + project.repository + "/compare/" +
        evidence.baseRevision + "..." + revision, "Review changes ↗");
      note.append(" · ");
    }
    addLink(note, "/" + file, "View evidence ↗");
    panel.querySelector("p").after(note);
  }
  addLink(join, "#projects/" + encodeURIComponent(project.repository), "Project page →");
  panel.append(join);
  panel.dataset.repository = project.repository;
  panel.dataset.challenge = item.href.split("/").pop();
  const activity = d.createElement("small");
  activity.className = "repoActivity";
  addLink(activity, "https://github.com/" + project.repository + "/pulls", "Review pull requests ↗");
  panel.append(activity);
  const template = d.createElement("template");
  template.id = "panel-" + item.id;
  template.content.append(panel);
  d.querySelector("main").append(template);
  if (i === 0)
    dashboard.querySelector("#progress").replaceWith(panel.cloneNode(true));
}
for (const file of ["dashboard.js", "dashboard.css"]) {
  const hash = createHash("sha256")
    .update(read(file))
    .digest("hex")
    .slice(0, 12);
  const attr = file.endsWith("js") ? "src" : "href";
  d.querySelector("[" + attr + '^="/' + file + '"]').setAttribute(
    attr,
    "/" + file + "?v=" + hash,
  );
}
const html = site.serialize();
assert(
  !/\/Users\/|private.invalid|localhost|ghp_|\[object Object\]/.test(html),
);
fs.writeFileSync("index.html", html);
