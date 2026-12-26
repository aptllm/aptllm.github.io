const dashboardTitle = document.title;
const one = (s) => document.querySelector(s);
const all = (s) => Array.from(document.querySelectorAll(s));
const cards = all(".challenge");
const entries = new Map(
  all(".catalog article").map((el) => [el.dataset.id, el]),
);
const repositories = all(".projectEntry");
const text = (el) => el.textContent.trim();
const decode = (value) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return "";
  }
};
function chartId() {
  const hash = location.hash.slice(1);
  return hash.startsWith("chart/")
    ? hash.split("/")[1]
    : cards.find((c) => c.dataset.id === hash)?.dataset.id;
}
function emptyAfter(el) {
  const node = document.createElement("p");
  node.setAttribute("role", "status");
  el.after(node);
  return node;
}
const emptyDashboard = emptyAfter(one(".projectGrid"));
const projectEmpty = emptyAfter(one(".projectDirectoryGrid"));
const counts = all(".counts strong");
function matches(el, q) {
  return el.textContent.toLowerCase().includes(q);
}
// Revalidate revocable CI measurements separately from reviewed local replays.
let pendingResults;
async function showResults(panel) {
  pendingResults?.abort();
  panel.querySelector(".ciResults")?.remove();
  const { repository, challenge } = panel.dataset;
  if (!document.documentElement.hasAttribute("data-public-results") ||
      !window.fetch || !repository || !challenge) return;
  const controller = new AbortController();
  pendingResults = controller;
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch("https://app.aptllm.com/public/results?repository=" +
      encodeURIComponent(repository), {
      credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer",
      redirect: "error", signal: controller.signal,
    });
    if (!response.ok) return;
    const rows = await response.json();
    if (!Array.isArray(rows) || controller.signal.aborted || !panel.isConnected) return;
    const groups = new Map();
    for (const row of rows) {
      if (row?.repository !== repository || row.challenge !== challenge ||
          row.source !== "repository-reported" || !["min", "max"].includes(row.direction) ||
          !/^[a-f0-9]{64}$/.test(row.benchmark) || !/^[a-f0-9]{40}$/.test(row.revision) ||
          ![row.run, row.attempt].every(id => /^[1-9][0-9]*$/.test(id)) ||
          !(row.outcome === "outside-limits" && row.score === null ||
            row.outcome === "measured" && Number.isFinite(row.score))) continue;
      const key = row.benchmark + "/" + row.direction;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
    }
    if (!groups.size) return;
    const section = document.createElement("section");
    section.className = "ciResults";
    const title = document.createElement("strong");
    title.textContent = "Repository reports";
    section.append(title);
    for (const group of groups.values()) {
      const details = document.createElement("details");
      const summary = document.createElement("summary");
      const first = group[0];
      const lower = first.direction === "min";
      summary.textContent = "Benchmark " + first.benchmark.slice(0, 12) + " · " +
        (lower ? "lower" : "higher") + " is better · " + group.length +
        (group.length === 1 ? " attempt" : " attempts");
      summary.title = first.benchmark;
      details.append(summary);
      const list = document.createElement("ol");
      let best;
      for (const row of group) {
        const entry = document.createElement("li");
        const run = document.createElement("a");
        run.href = "https://github.com/" + repository + "/actions/runs/" +
          row.run + "/attempts/" + row.attempt;
        run.textContent = row.revision.slice(0, 8) + " · Attempt " + row.attempt;
        entry.append(run);
        if (row.score === null) entry.append(" · Outside limits");
        else {
          const gain = best === undefined || (lower ? row.score < best : row.score > best);
          const label = best === undefined ? "First shown" : gain ? "Improved" :
            row.score === best ? "Tied" : "Regressed";
          if (gain) best = row.score;
          entry.append(" · " + label + " " + row.score + " · Best shown " + best);
        }
        list.append(entry);
      }
      details.append(list);
      section.append(details);
    }
    panel.append(section);
  } catch {
    // Keep the local chart and source links usable during an outage.
  } finally {
    clearTimeout(timer);
  }
}
function clearResults() {
  pendingResults?.abort();
  one("#progress .ciResults")?.remove();
}
function refreshResults() {
  const panel = one("#progress");
  if (document.hidden || !panel || !panel.getClientRects().length) clearResults();
  else showResults(panel);
}
window.addEventListener("pagehide", clearResults);
window.addEventListener("pageshow", event => { if (event.persisted) refreshResults(); });
document.addEventListener("visibilitychange", refreshResults);
setInterval(refreshResults, 60000);

// Only query the reviewed repository attached to the selected public chart.
// A merge provides activity, never a measurement.
const activityCache = new Map();
async function showActivity(panel) {
  const repo = panel.dataset.repository;
  const box = panel.querySelector(".repoActivity");
  if (!box || !/^[\w.-]+\/[\w.-]+$/.test(repo) || !window.fetch) return;
  let entry = activityCache.get(repo);
  if (!entry || entry.until <= Date.now()) {
    const request = (path) => fetch("https://api.github.com/repos/" + repo + path, {
      credentials: "omit", referrerPolicy: "no-referrer", redirect: "error",
      signal: AbortSignal.timeout(6000),
    }).then(response => {
      if (!response.ok) throw Error("GitHub unavailable");
      return response.json();
    });
    const data = request("/pulls?state=all&sort=updated&direction=desc&per_page=3")
      .then(async pulls => {
        if (!Array.isArray(pulls)) return [];
        if (!pulls.length) {
          const [commit] = await request("/commits?per_page=1");
          if (!/^[a-f0-9]{40}$/.test(commit?.sha)) return [];
          return [["commit/" + commit.sha, "Latest commit " + commit.sha.slice(0, 7)]];
        }
        return pulls.filter(pr => pr.base?.repo?.private === false &&
          pr.base.repo.full_name.toLowerCase() === repo.toLowerCase() &&
          Number.isSafeInteger(pr.number) && pr.number > 0 &&
          ["open", "closed"].includes(pr.state)).map(pr => {
            const status = pr.merged_at ? "merged" : pr.state === "open" && pr.draft ? "draft" : pr.state;
            return ["pull/" + pr.number, "#" + pr.number + " " + status];
          });
      }).catch(() => []);
    entry = { until: Date.now() + 300000, data };
    activityCache.set(repo, entry);
  }
  const rows = await entry.data;
  if (!rows.length || !panel.isConnected) return;
  box.replaceChildren("Recent GitHub activity");
  for (const [path, label] of rows) {
    const link = document.createElement("a");
    link.href = "https://github.com/" + repo + "/" + path;
    link.textContent = label;
    box.append(" · ", link);
  }
}
function update() {
  const [path, query] = location.hash.slice(1).split("?");
  const [route, key] = path.split("/");
  const view = route === "proposals" ? "projects" : route;
  const browse = view === "explore";
  const directory = view === "projects" || view === "orgs";
  document.title = dashboardTitle;
  if (directory || browse) clearResults();
  one("#dashboard").hidden = browse || directory;
  one("#explore").hidden = !browse;
  one("#projectDirectory").hidden = !directory;
  all("header nav a").forEach((a) =>
    a.setAttribute(
      "aria-current",
      a.hash === (browse || directory ? "#explore" : "#dashboard")
        ? "page"
        : "false",
    ),
  );
  const q = one(
    (directory ? "#projectDirectory" : browse ? "#explore" : ".filters") +
      " input[type=search]",
  )
    .value.trim()
    .toLowerCase();
  if (directory) {
    const topic = new URLSearchParams(query).get("topic");
    const owner = view === "orgs" ? decode(key || "") : "";
    const repo = view === "projects" ? decode(key || "") : "";
    const page = one("#projectDirectory");
    page
      .querySelector(".projectDirectoryGrid")
      .toggleAttribute("data-detail", !!repo);
    for (const a of all("#projectDirectory .directoryTabs a"))
      a.setAttribute(
        "aria-current",
        a.dataset.view === "projects" ? "page" : "false",
      );
    for (const a of all("#projectDirectory [data-topic]"))
      a.href = (owner ? "#orgs/" + encodeURIComponent(owner) : "#projects") +
        "?topic=" + encodeURIComponent(a.dataset.topic);
    const visible = repositories.filter((el) => {
      const ok =
        (!owner || owner.toLowerCase() === el.dataset.repo.split("/")[0].toLowerCase()) &&
        (!repo || repo.toLowerCase() === el.dataset.repo.toLowerCase()) &&
        (!topic ||
          [...el.querySelectorAll("[data-topic]")].some(
            (a) => a.dataset.topic === topic,
          )) &&
        matches(el, q);
      el.hidden = !ok;
      return ok;
    });
    const name = owner || repo;
    if (name) document.title = name + " · AptLLM";
    page.querySelector(".directorySummary h2").textContent =
      [name || "Projects", topic, repo ? null : String(visible.length)].filter(Boolean).join(" · ");
    const clear = page.querySelector(".directorySummary a");
    clear.href = "#projects";
    clear.hidden = !(topic || repo || owner || q);
    clear.textContent = name ? "All projects" : "Clear filters";
    projectEmpty.hidden = !!visible.length;
    projectEmpty.textContent = "No matches. Try another topic or search term.";
    return;
  }
  const group = browse ? decode(key || "") : one(".filters select").value;
  const title = [...one(".filters select").options].find(
    (o) => o.value === group,
  )?.textContent;
  const visible = cards.filter((c) => {
    const entry = entries.get(c.dataset.id);
    const ok =
      (!group ||
        c.dataset.project === group ||
        c.dataset.topics.split(" ").includes(group)) &&
      (matches(entry, q) ||
        c.dataset.id.includes(q) ||
        c.dataset.topics.replaceAll("-", " ").includes(q));
    c.hidden = entry.hidden = !ok;
    return ok;
  });
  const picked = cards.find((c) => c.dataset.id === chartId());
  const active = visible.includes(picked) ? picked : visible[0];
  for (const event of all("#activity .event"))
    event.hidden = !visible.some(
      (c) => event.hash === "#chart/" + c.dataset.id,
    );
  const activity = one("#activity");
  activity.hidden = !one("#activity .event:not([hidden])");
  one(".panels").style.gridTemplateColumns = activity.hidden ? "100%" : "";
  const byAttempts = query === "attempts";
  const sorted = [...entries.values()];
  if (byAttempts)
    sorted.sort((a, b) => Number(b.dataset.scores) - Number(a.dataset.scores));
  one(".catalog").append(...sorted);
  const n = new Set(visible.map((c) => c.dataset.project)).size;
  one(".directoryTitle h2").textContent =
    ((group && title) || "Challenges") +
    " · " +
    visible.length +
    " · " +
    n +
    (n === 1 ? " project" : " projects");
  for (const a of all("#explore .directory nav a")) {
    const sort = a.closest(".directoryTitle");
    const attempts = a.hash.endsWith("?attempts");
    if (sort)
      a.hash =
        "#explore/" + encodeURIComponent(group) + (attempts ? "?attempts" : "");
    a.setAttribute(
      "aria-current",
      (
        sort
          ? attempts === byAttempts
          : a.hash === "#explore/" + encodeURIComponent(group)
      )
        ? "page"
        : "false",
    );
  }
  const hint = one("#explore .hint");
  hint.textContent = visible.length
    ? "Select a challenge for scores and contribution instructions."
    : "No matching challenges. ";
  emptyDashboard.textContent = "No matching challenges. ";
  for (const el of repositories) {
    if (
      el.querySelector("li") ||
      !(q || group) ||
      !matches(el, q) ||
      (group && text(el.querySelector("h2")) !== group)
    )
      continue;
    for (const target of [hint, emptyDashboard]) {
      const a = el.querySelector("h2 a").cloneNode(true);
      a.append(" · View project →");
      target.append(" ", a);
    }
  }
  emptyDashboard.hidden =
    !!visible.length && !emptyDashboard.querySelector("a");
  one(".panels").hidden = !visible.length;
  one("#challenges h2").textContent = "Challenges · " + visible.length;
  counts[0].textContent = n;
  counts[1].textContent = visible.length;
  counts[2].textContent = visible.reduce(
    (sum, c) => sum + Number(c.dataset.scores),
    0,
  );
  counts[3].textContent = visible.filter(
    (c) => c.dataset.improved === "true",
  ).length;
  if (!active || browse) return;
  for (const c of cards) {
    c.classList.toggle("selected", c === active);
    c.querySelector(".chartLink").setAttribute(
      "aria-label",
      "Show chart for " + text(c.querySelector(".projectName")),
    );
    c.querySelector(".chartLink").setAttribute(
      "aria-current",
      String(c === active),
    );
    c.querySelector(".row:last-child a").textContent =
      c === active ? "Viewing chart" : "Show chart";
  }
  const template = document.getElementById("panel-" + active.dataset.id);
  const panel = template.content.firstElementChild.cloneNode(true);
  one("#progress").replaceWith(panel);
  showActivity(panel);
  if (!browse) showResults(panel);
  const points = all("#progress [data-label]");
  const readout = one("#progress [data-readout]");
  points.forEach((node, i) => {
    node.setAttribute("href", "#chart/" + active.dataset.id + "/" + i);
    const show = () => {
      readout.textContent = node.dataset.label;
    };
    node.onmouseenter = node.onfocus = show;
    if (location.hash === node.getAttribute("href")) {
      node.classList.add("picked");
      show();
    }
  });
}
one("#projectDirectory .directorySummary").append(document.createElement("a"));
one("#projectDirectory .directorySummary a").textContent = "Clear filters";
one("#projectDirectory .directorySummary a").onclick = () => {
  one("#projectDirectory input[type=search]").value = "";
  update();
};
for (const form of all(".discover form,.filters form")) {
  form.onsubmit = (event) => {
    event.preventDefault();
    update();
  };
  form.oninput = update;
}
function route() {
  for (const input of all(".discover input[type=search]")) input.value = "";
  if (location.hash === "#dashboard") {
    one(".filters select").value = "";
    one(".filters input[type=search]").value = "";
  }
  if (chartId()) {
    one(".filters input[type=search]").value = "";
    one(".filters select").value = "";
  }
  update();
  if (location.hash === "#start") one("#start").scrollIntoView();
  else if (chartId()) one("#progress").scrollIntoView({ block: "center" });
  else scrollTo(0, 0);
}
window.addEventListener("hashchange", route);
route();
