const dashboardTitle = document.title;
const one = (s) => document.querySelector(s);
const all = (s) => Array.from(document.querySelectorAll(s));
const cards = all(".challenge");
const entries = new Map(
  all(".catalog article").map((el) => [el.dataset.id, el]),
);
let repositories = all(".projectEntry");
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
// Each public feed has its own allowance. Never mix repositories in a response
// cache or retry a request after its view has been replaced.
const retryAt = new Map();
function retryLabel(feed) {
  const until = retryAt.get(feed);
  return until > Date.now() + 6000
    ? "Retry after " + new Date(until).toLocaleTimeString()
    : "Retry";
}
function waitForFeed(feed, ms, signal) {
  const message = document.createElement("p");
  message.className = "feedWait";
  message.setAttribute("role", "status");
  if (feed === "directory") {
    refreshButton.after(message);
    message.textContent = "Shared results are busy. Checking again shortly.";
  } else {
    one("#progress").append(message);
    message.textContent = "Repository reports are busy. Checking again shortly.";
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", stop);
      resolve();
    }, ms);
    function stop() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener("abort", stop, { once: true });
  }).finally(() => message.remove());
}
async function sharedJSON(feed, controller, query = "") {
  const { signal } = controller;
  for (let attempt = 0; attempt < 2; attempt++) {
    signal.throwIfAborted();
    const wait = (retryAt.get(feed) || 0) - Date.now();
    if (wait > 6000) throw Error("Busy");
    if (wait > 0) await waitForFeed(feed, wait, signal);
    signal.throwIfAborted();
    if (document.hidden) throw Error("Inactive view");
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const response = await fetch("https://app.aptllm.com/public/" + feed + query, {
        credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer",
        redirect: "error", signal,
      });
      if (response.ok) return await response.json();
      if (response.status !== 429) throw Error("Unavailable");
      // A cross-origin response may expose the wait only in its JSON body.
      const header = response.headers?.get("Retry-After");
      const seconds = header ? Number(header) : (await response.json())?.retryAfterSeconds;
      signal.throwIfAborted();
      if (!Number.isSafeInteger(seconds) || seconds < 1 || seconds > 3600)
        throw Error("Unknown retry time");
      // Stagger readers sharing an address. Only retry short waits automatically.
      const spread = seconds <= 5 ? Math.min(4, 6 - seconds) : 0;
      retryAt.set(feed, Date.now() + seconds * 1000 + Math.floor(Math.random() * spread * 1000));
      if (feed === "directory") applyDirectory([]);
    } finally {
      clearTimeout(timer);
    }
  }
  throw Error("Busy");
}

// Revalidate revocable CI measurements separately from reviewed local replays.
let pendingResults;
async function showResults(panel) {
  clearResults();
  const { repository, challenge } = panel.dataset;
  if (!document.documentElement.hasAttribute("data-public-results") ||
      !window.fetch || !repository || !challenge || document.hidden || !panel.isConnected) return;
  const controller = new AbortController();
  pendingResults = controller;
  try {
    const rows = await sharedJSON("results", controller, "?repository=" + encodeURIComponent(repository));
    if (pendingResults !== controller || !panel.isConnected) return;
    if (controller.signal.aborted || !Array.isArray(rows)) throw Error("Invalid reports");
    const groups = new Map();
    for (const row of rows) {
      if (row?.repository !== repository || row.challenge !== challenge ||
          !Number.isSafeInteger(row.repositoryId) || row.repositoryId <= 0 ||
          row.source !== "repository-reported" || !["min", "max"].includes(row.direction) ||
          typeof row.benchmark !== "string" || !/^[a-f0-9]{64}$/.test(row.benchmark) ||
          typeof row.revision !== "string" || !/^[a-f0-9]{40}$/.test(row.revision) ||
          ![row.run, row.attempt].every(id => typeof id === "string" && /^[1-9][0-9]*$/.test(id)) ||
          !(row.outcome === "outside-limits" && row.score === null ||
            row.outcome === "measured" && Number.isFinite(row.score))) continue;
      const key = row.repositoryId + "/" + row.benchmark + "/" + row.direction;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
    }
    if (!groups.size) return;
    const section = document.createElement("section");
    section.className = "ciResults";
    const title = document.createElement("strong");
    title.textContent = "Repository reports";
    section.append(title);
    const reusedName = new Set([...groups.values()].map(group => group[0].repositoryId)).size > 1;
    for (const group of groups.values()) {
      const details = document.createElement("details");
      const summary = document.createElement("summary");
      const first = group[0];
      const lower = first.direction === "min";
      summary.textContent = (reusedName ? "Repository " + first.repositoryId + " · " : "") +
        "Benchmark " + first.benchmark.slice(0, 12) + " · " +
        (lower ? "lower" : "higher") + " is better · " + group.length +
        (group.length === 1 ? " attempt" : " attempts");
      summary.title = first.benchmark;
      details.append(summary);
      details.append(liveLink("Reproduce this benchmark", reportURL(first)));
      const list = document.createElement("ol");
      let best;
      for (const row of group) {
        const entry = document.createElement("li");
        const run = document.createElement("a");
        run.href = "https://github.com/" + repository + "/actions/runs/" +
          row.run + "/attempts/" + row.attempt;
        run.textContent = row.revision.slice(0, 8) + (row.attempt === "1" ? " · First run" : " · Rerun " + row.attempt);
        entry.append(run);
        if (row.score === null) entry.append(" · Outside limits");
        else {
          const gain = best === undefined || (lower ? row.score < best : row.score > best);
          const label = best === undefined ? "First shown" : gain ? "New best shown" :
            row.score === best ? "Tied best shown" : "Below best shown";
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
    if (pendingResults !== controller || document.hidden || !panel.isConnected) return;
    const notice = document.createElement("p");
    notice.className = "reportNotice";
    notice.setAttribute("role", "status");
    const retry = document.createElement("button");
    retry.type = "button";
    retry.textContent = retryLabel("results");
    retry.setAttribute("aria-label", retry.textContent + " · Repository reports");
    retry.onclick = () => showResults(panel);
    notice.append("Repository reports unavailable. ", retry);
    panel.append(notice);
  }
}
function clearResults() {
  pendingResults?.abort();
  pendingResults = undefined;
  one("#progress .ciResults, #progress .reportNotice")?.remove();
}
function refreshResults() {
  const panel = one("#progress");
  if (document.hidden || !panel || !panel.getClientRects().length) clearResults();
  else showResults(panel);
}
window.addEventListener("pagehide", clearResults);
window.addEventListener("pageshow", event => { if (event.persisted) refreshResults(); });
document.addEventListener("visibilitychange", refreshResults);
if (document.documentElement.hasAttribute("data-public-results"))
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
  if (!rows.length && activityCache.get(repo) === entry) activityCache.delete(repo);
  if (!rows.length || !panel.isConnected) return;
  box.replaceChildren("Recent GitHub activity");
  for (const [path, label] of rows) {
    const link = document.createElement("a");
    link.href = "https://github.com/" + repo + "/" + path;
    link.textContent = label;
    box.append(" · ", link);
  }
}
// Revocable publications stay in memory. Never copy them into the reviewed snapshot.
const liveSections = [one("#challenges"), one(".catalog")].map(anchor => {
  const section = document.createElement("section");
  section.className = "box livePublications";
  section.hidden = true;
  anchor.before(section);
  return section;
});
let directoryRequest;
let expiry;
let activeUntil = 0;
let nextRefresh = 0;
const refreshButton = document.createElement("button");
refreshButton.type = "button";
refreshButton.className = "quiet refreshShared";
refreshButton.hidden = true;
refreshButton.onclick = () => refreshDirectory();
const feedStatus = document.createElement("div");
feedStatus.className = "feedStatus";
feedStatus.append(refreshButton);
one(".filters").before(feedStatus);
let liveRows = [];
let lastDirectory = "";
function liveLink(label, href) {
  const a = document.createElement("a");
  a.textContent = label;
  a.href = href;
  return a;
}
function reportURL(row) {
  const query = new URLSearchParams({ challenge:row.challenge, benchmark:row.benchmark,
    repositoryId:String(row.repositoryId) });
  return "https://app.aptllm.com/projects/" + row.repository + "?" + query + "#reports";
}
function liveItem(row, includeRepo) {
  const li = document.createElement("li");
  const repo = row.repository;
  if (includeRepo) li.append(liveLink(repo, "#projects/" + encodeURIComponent(repo)), " · ");
  if (row.slug) {
    li.append(liveLink(row.title, "https://app.aptllm.com/projects/" + row.slug),
      " · Open challenge");
  } else {
    const run = "https://github.com/" + repo + "/actions/runs/" + row.run + "/attempts/" + row.attempt;
    const score = row.score === null ? "Outside limits" :
      row.score + (row.direction === "min" ? " · Lower wins" : " · Higher wins");
    li.append(liveLink(row.challenge, reportURL(row)),
      " · Repository-reported · " + score + " · ", liveLink(row.revision.slice(0, 8), run));
  }
  return li;
}
// Borrow filter labels only from a reviewed chart for this exact challenge.
// The chart and the revocable report keep distinct measurement histories.
const chartLabels = new Map(cards.map(card => {
  const panel = document.getElementById("panel-" + card.dataset.id).content.firstElementChild;
  const {repository, challenge} = panel.dataset;
  return [repository.toLowerCase() + "/" + challenge, card.dataset];
}));
function filterLive(index, q, group) {
  const section = liveSections[index];
  const visible = liveRows.filter(row => {
    // A local replay outcome cannot be applied to a different live revision.
    if (index && hasSelection()) return false;
    const labels = chartLabels.get(row.repository.toLowerCase() + "/" + row.challenge);
    if (group && group !== labels?.project && !labels?.topics.split(" ").includes(group)) return false;
    return matchQuery([row.repository, row.challenge, row.title, labels?.project,
      labels?.topics.replaceAll("-", " ")].join(" "),q);
  });
  section.hidden = !visible.length;
  section.replaceChildren();
  if (!visible.length) return false;
  const title = document.createElement("h2");
  title.textContent = "Shared by projects";
  const list = document.createElement("ul");
  for (const row of visible) list.append(liveItem(row, true));
  section.append(title, list);
  return true;
}
// The invitation must expire with the directory. Fall back to the separate
// reviewed CPU replay on withdrawal, stale data or an unavailable service.
function updateInvitation(rows) {
  const link = one("#tryChallenge");
  if (!link) return;
  const report = rows.find(row => !row.slug && row.repository === "aptllm/aptllm-runner" &&
    row.repositoryId === 1512674619 && row.challenge === "search" && row.outcome === "measured" &&
    row.direction === "min" && row.benchmark === link.dataset.replayBenchmark);
  link.setAttribute("href", report ? reportURL(report) : "#chart/aptllm-runner-search");
  one("#tryContext").textContent = report ? "CPU · Repository-reported" : "CPU · Local replay";
}
updateInvitation([]);
function applyDirectory(rows) {
  const signature = JSON.stringify(rows);
  if (signature === lastDirectory) return;
  lastDirectory = signature;
  liveRows = rows;
  updateInvitation(rows);
  for (const el of all("[data-live-entry]")) el.remove();
  for (const section of liveSections) {
    section.replaceChildren();
    section.hidden = true;
  }
  const grid = one(".projectDirectoryGrid");
  const byRepo = new Map(all(".projectEntry").map(el => [el.dataset.repo.toLowerCase(), el]));
  const lists = new Map();
  for (const row of rows) {
    const repo = row.repository;
    const key = repo.toLowerCase();
    let card = byRepo.get(key);
    if (!card) {
      card = document.createElement("article");
      card.className = "box projectEntry";
      card.dataset.repo = repo;
      card.dataset.liveEntry = "";
      const title = document.createElement("h2");
      title.append(liveLink(repo.split("/")[1], "#projects/" + encodeURIComponent(repo)));
      const owner = repo.split("/")[0];
      const links = document.createElement("div");
      links.className = "projectLinks";
      links.append(liveLink("View project", "#projects/" + encodeURIComponent(repo)),
        liveLink("GitHub", "https://github.com/" + repo),
        liveLink("Pull requests", "https://github.com/" + repo + "/pulls"));
      card.append(title, liveLink(owner, "#orgs/" + owner), links);
      grid.append(card);
      byRepo.set(key, card);
    }
    if (!lists.has(key)) {
      const section = document.createElement("div");
      section.dataset.liveEntry = "";
      const list = document.createElement("ul");
      section.append("Shared by project", list);
      card.querySelector(".projectLinks").before(section);
      lists.set(key, list);
    }
    lists.get(key).append(liveItem(row, false));
  }
  repositories = all(".projectEntry");
  // Refresh search hints and empty states without resetting the selected
  // chart, keyboard focus or the independent history request.
  update(false);
}
function clearDirectory() {
  clearTimeout(expiry);
  directoryRequest?.abort();
  directoryRequest = undefined;
  applyDirectory([]);
}
async function refreshDirectory() {
  directoryRequest?.abort();
  if (document.hidden || !window.fetch) return clearDirectory();
  clearTimeout(expiry);
  refreshButton.hidden = true;
  const controller = new AbortController();
  directoryRequest = controller;
  nextRefresh = Date.now() + 60000;
  try {
    const { challenges, reports } = await sharedJSON("directory", controller);
    if (directoryRequest !== controller) return;
    if (controller.signal.aborted || !Array.isArray(challenges) || !Array.isArray(reports) ||
        challenges.length > 1000 || reports.length > 1000) throw Error("Invalid directory");
    const valid = row => typeof row?.repository === "string" &&
      /^[a-zA-Z0-9-]{1,39}\/[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,99}$/.test(row.repository) &&
      typeof row.challenge === "string" && /^[a-z0-9][a-z0-9-]{0,47}$/.test(row.challenge) &&
      typeof row.revision === "string" && /^[a-f0-9]{40}$/.test(row.revision);
    applyDirectory([
      ...challenges.filter(r => valid(r) && typeof r.title === "string" && r.title.length <= 140 &&
        typeof r.slug === "string" && /^gh-[1-9][0-9]*-[a-z0-9-]+$/.test(r.slug) &&
        r.slug.endsWith("-" + r.challenge)),
      ...reports.filter(r => valid(r) && !r.slug && !r.title && r.source === "repository-reported" &&
        Number.isSafeInteger(r.repositoryId) && r.repositoryId > 0 &&
        ["min","max"].includes(r.direction) && typeof r.benchmark === "string" && /^[a-f0-9]{64}$/.test(r.benchmark) &&
        [r.run,r.attempt].every(id => typeof id === "string" && /^[1-9][0-9]*$/.test(id)) &&
        (r.outcome === "measured" && Number.isFinite(r.score) ||
          r.outcome === "outside-limits" && r.score === null)).reverse(),
    ]);
    // Idle tabs discard revocable data instead of polling indefinitely.
    expiry = setTimeout(() => {
      if (directoryRequest !== controller) return;
      clearDirectory();
      if (!document.hidden && activeUntil >= Date.now()) refreshDirectory();
      else if (!document.hidden) offerRefresh("Refresh shared results");
    }, 60000);
  } catch {
    if (directoryRequest === controller) {
      applyDirectory([]);
      offerRefresh("Shared results unavailable · " + retryLabel("directory"));
    }
  }
}
window.addEventListener("pagehide", clearDirectory);
window.addEventListener("pageshow", e => { if (e.persisted) refreshDirectory(); });
document.addEventListener("visibilitychange", refreshDirectory);
function offerRefresh(label) {
  refreshButton.textContent = label;
  refreshButton.hidden = false;
}
function activeVisitor(event) {
  if (event.target === refreshButton) return;
  activeUntil = Date.now() + 45000;
  if (!document.hidden && !refreshButton.hidden && Date.now() >= nextRefresh)
    refreshDirectory();
}
for (const event of ["keydown", "pointerdown", "scroll"])
  document.addEventListener(event, activeVisitor, { passive: true });

function enableCopy(panel) {
  let latest = 0;
  let clearFeedback;
  for (const button of panel.querySelectorAll(".copyLine button")) {
    button.hidden = false;
    button.onclick = async () => {
      const request = ++latest;
      clearFeedback?.();
      const code = button.previousElementSibling;
      const status = button.closest("details").querySelector("[role=status]");
      try {
        await navigator.clipboard.writeText(code.textContent);
        if (request !== latest || !button.isConnected) return;
        button.textContent = "Copied";
        status.textContent = "Copied " + button.getAttribute("aria-label").slice(5) + ".";
      } catch {
        if (request !== latest || !button.isConnected) return;
        const range = document.createRange();
        range.selectNodeContents(code);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        button.textContent = "Selected";
        status.textContent = "Command selected. Use your device’s copy command.";
      }
      const restore = setTimeout(() => { button.textContent = "Copy"; }, 1800);
      clearFeedback = () => {
        clearTimeout(restore);
        button.textContent = "Copy";
        status.textContent = "";
      };
    };
  }
}

// Static findings and links always come from the reviewed export. A URL can
// select an existing item but cannot supply a repository, score or command.
const choices = all(".storyChoice");
if (choices.length > 1) {
  one(".cases").hidden = false;
  choices.forEach(choice => {
    choice.onclick = () => {
      for (const button of choices) {
        const selected = button === choice;
        button.setAttribute("aria-pressed", String(selected));
        document.getElementById(button.getAttribute("aria-controls")).hidden = !selected;
      }
    };
  });
}

const chartMessage = document.createElement("section");
chartMessage.id = "chartMessage";
chartMessage.className = "box";
chartMessage.hidden = true;
chartMessage.tabIndex = -1;
const chartReason = document.createElement("h2");
chartMessage.append(chartReason, liveLink("Browse available challenges →", "#explore"));
one(".panels").before(chartMessage);
const stepNames = ["reproduce", "agent", "solver"];
function chartRoute() {
  if (!/^#chart(?:\/|$)/.test(location.hash)) return {};
  const [,id,step,...extra] = location.hash.split("/");
  const card = cards.find(c => c.dataset.id === id);
  if (!card) return { error:"This replay is unavailable" };
  if (extra.length || (step !== undefined && !stepNames.includes(step) &&
      (!/^(0|[1-9]\d*)$/.test(step) || Number(step) >= Number(card.dataset.scores)))) {
    return { error:"This attempt is unavailable" };
  }
  return { card, step };
}

const topics=one(".topicDrawer");
const narrow=window.matchMedia?.("(max-width: 900px)");
const adaptTopics=()=>{topics.open=!narrow?.matches;};
narrow?.addEventListener("change",adaptTopics);
adaptTopics();
const finder = one(".finder");
finder.hidden = false;
const reset = one("#clearChoices");
const selectors = ["runtime","evidence"].map(id => document.getElementById(id));
const exploreSearch = one("#explore input[type=search]");
const hasSelection = () => selectors.some(node => node.value);
function applyChoices(query) {
  const params = new URLSearchParams(query);
  for (const node of selectors) {
    const value = params.get(node.id);
    node.value = [...node.options].some(o => o.value === value) ? value : "";
  }
}
function browseHash(group, attempts) {
  const options = attempts ? ["attempts"] : [];
  for (const field of selectors) if (field.value)
    options.push(field.id+"="+encodeURIComponent(field.value));
  return "#explore/" + encodeURIComponent(group) + (options.length ? "?"+options.join("&") : "");
}
function matchQuery(text, q) {
  const source = text.toLowerCase();
  return q.split(/\s+/).every(term => source.includes(term));
}
finder.oninput = () => {
  const [path,query] = location.hash.slice(1).split("?");
  const group = decode(path.split("/")[1] || "");
  history.replaceState(null,"",browseHash(group, new URLSearchParams(query).has("attempts")));
  update(false);
};
reset.onclick = () => {
  exploreSearch.value = "";
  applyChoices("");
  history.replaceState(null,"","#explore");
  update(false);
  exploreSearch.focus();
};
const dashboardSearch=one(".filters input[type=search]");
const clearDashboard = document.createElement("button");
clearDashboard.className = "quiet clearDashboard";
clearDashboard.type = "button";
clearDashboard.textContent = "Reset filters";
clearDashboard.hidden = true;
one(".filters nav").append(clearDashboard);
clearDashboard.onclick = () => {
  one(".filters select").value = dashboardSearch.value = "";
  update(true,true);
  dashboardSearch.focus();
};

function update(renderChart = true, preserveSelection = false) {
  const [path, query] = location.hash.slice(1).split("?");
  const [route, key] = path.split("/");
  const view = route === "proposals" ? "projects" : route;
  const browse = view === "explore";
  const directory = view === "projects" || view === "orgs";
  const target = chartRoute();
  chartMessage.hidden = !target.error;
  if (target.error) chartReason.textContent = target.error;
  document.title = target.error ? target.error + " · AptLLM" :
    browse ? "Explore challenges · AptLLM" : directory ? "Explore projects · AptLLM" : dashboardTitle;
  const feedAnchor = one(directory ? "#projectDirectory .directorySummary" : browse ? "#explore .directory" : ".filters");
  if (feedAnchor.previousElementSibling !== feedStatus) feedAnchor.before(feedStatus);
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
  if (browse) topics.querySelector("summary").textContent = title && group ? "Topics and projects · "+title : "Topics and projects";
  const shared = filterLive(Number(browse), q, group);
  const visible = cards.filter((c) => {
    const entry = entries.get(c.dataset.id);
    const ok =
      (!group ||
        c.dataset.project === group ||
        c.dataset.topics.split(" ").includes(group)) &&
      (!browse || selectors.every((node,i) => !node.value ||
        entry.dataset[i ? "proof" : "runtime"].split(" ").includes(node.value))) &&
      matchQuery([entry.dataset.extra,c.dataset.id,
        c.dataset.topics.replaceAll("-", " ")].join(" "),q);
    c.hidden = entry.hidden = !ok;
    return ok;
  });
  const picked = cards.find((c) => c.dataset.id === chartId());
  const featured = one("#dashboard").dataset.featured;
  const active = target.error ? undefined : visible.includes(picked) ? picked :
    visible.find(c => c.dataset.id === featured) ?? visible[0];
  for (const event of all("#activity .event")) {
    event.hidden = !visible.some(c => event.hash === "#chart/" + c.dataset.id);
    if (active && event.hash === "#chart/" + active.dataset.id) event.setAttribute("aria-current","true");
    else event.removeAttribute("aria-current");
  }
  const activity = one("#activity");
  activity.hidden = !one("#activity .event:not([hidden])");
  one(".panels").style.gridTemplateColumns = activity.hidden ? "100%" : "";
  const byAttempts = new URLSearchParams(query).has("attempts");
  reset.hidden = !(group || q || hasSelection() || byAttempts);
  clearDashboard.hidden = !(group || q);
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
    const [tag, filters] = a.hash.slice(1).split("?");
    const attempts = new URLSearchParams(filters).has("attempts");
    const topic = decode(tag.split("/")[1] || "");
    if (sort) a.hash = browseHash(group,attempts);
    else if(tag.startsWith("explore/")) a.hash = browseHash(topic,byAttempts);
    a.setAttribute("aria-current",(sort ? attempts === byAttempts : topic === group) ? "page" : "false");
  }
  const hint = one("#explore .hint");
  hint.textContent = shared && !visible.length ? "No reviewed charts match." : visible.length
    ? hasSelection() ? "Showing local replays only. Reset filters to include shared challenges."
      : "Choose a challenge to see the scores, run it locally or brief your agent."
    : "No matching challenges. ";
  emptyDashboard.textContent = "No matching challenges. ";
  for (const el of repositories) {
    if (
      (browse && hasSelection()) ||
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
    (shared || !!visible.length) && !emptyDashboard.querySelector("a");
  one(".panels").hidden = !active;
  if (!active) for (const card of cards) {
    card.classList.remove("selected");
    card.querySelector(".chartLink").setAttribute("aria-current","false");
    card.querySelector(".row:last-child a").textContent = "Show chart";
  }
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
  const keepPanel = preserveSelection && active?.classList.contains("selected");
  if (active && picked === active && !browse) {
    const heading=document.getElementById("panel-"+active.dataset.id).content.querySelector("h2");
    document.title = text(heading) + " · AptLLM";
  }
  if (!active) clearResults();
  if (!active || browse || !renderChart || keepPanel) return;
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
  enableCopy(panel);
  const activityBox = panel.querySelector(".repoActivity");
  if (activityBox) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Load recent activity from GitHub";
    button.onclick = async () => {
      button.disabled = true;
      await showActivity(panel);
      button.disabled = false;
      button.textContent = "GitHub activity unavailable · Retry";
    };
    activityBox.append(button);
  }
  if (!browse) showResults(panel);
  const readout = panel.querySelector("[data-readout]");
  const summary = readout?.textContent;
  for (const [i, node] of all("#progress .plot [data-label]").entries()) {
    node.setAttribute("href", "#chart/" + active.dataset.id + "/" + i);
    node.onmouseenter = node.onfocus = () => {
      readout.textContent = node.dataset.label;
    };
    node.onmouseleave = node.onblur = () => {
      const current = panel.querySelector('.plot [aria-current="true"]');
      readout.textContent = current?.dataset.label ?? summary;
    };
  }
  // A link to the current fragment will not fire hashchange a second time.
  panel.addEventListener("click", event => {
    const link = event.target.closest(".scoreTable th a, .plot a");
    if (link?.getAttribute("href") === location.hash && !event.ctrlKey && !event.metaKey && !event.shiftKey)
      inspectPoint();
  });
}

// A point is a view of this replay. Keep open instructions, the selected
// candidate and any in-flight history request intact while inspecting it.
function inspectPoint() {
  const links = all("#progress .plot a[data-label]");
  const matches = el => el.getAttribute("href") === location.hash;
  const point = links.find(matches);
  if (!point) return false;
  for (const el of [...links, ...all("#progress .scoreTable th a")])
    el.setAttribute("aria-current", String(matches(el)));
  one("#progress [data-readout]").textContent = point.dataset.label;
  point.focus?.({ preventScroll: true });
  point.closest(".plotFrame").scrollIntoView({ block: "nearest" });
  return true;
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
    update(true,true);
  };
  form.oninput = () => update(true,true);
}
function route() {
  const target = chartRoute();
  if (narrow?.matches && location.hash.startsWith("#explore")) topics.open=false;
  if (target.card && !one("#dashboard").hidden && !one(".panels").hidden && inspectPoint()) return;
  applyChoices(location.hash.startsWith("#explore") ? location.hash.split("?")[1] : "");
  // Preserve a search when sorting or changing topics within Explore.
  if (!location.hash.startsWith("#explore") || one("#explore").hidden)
    one("#explore input[type=search]").value = "";
  one("#projectDirectory input[type=search]").value = "";
  if (location.hash === "#dashboard") {
    one(".filters select").value = "";
    one(".filters input[type=search]").value = "";
  }
  if (target.error || chartId()) {
    one(".filters input[type=search]").value = "";
    one(".filters select").value = "";
  }
  update();
  if (target.error) {
    chartMessage.focus({preventScroll:true});
    chartMessage.scrollIntoView({block:"nearest"});
  } else if (location.hash === "#start") one("#start").scrollIntoView();
  else if (chartId()) {
    if (inspectPoint()) return;
    const panel = one("#progress");
    const step = panel.querySelectorAll(".replaySteps")[stepNames.indexOf(target.step)];
    if (step) {
      step.open = true;
      step.querySelector("summary").focus({preventScroll:true});
      step.scrollIntoView({block:"start"});
      return;
    }
    panel.setAttribute("tabindex","-1");
    panel.focus({preventScroll:true});
    panel.scrollIntoView({ block: "start" });
  }
  else scrollTo(0, 0);
}
// Reloading with instructions previously expanded can restore a scroll offset
// far below the chart. Realign the deep link after initial history restoration.
window.addEventListener("pageshow", event => {
  const point = one('#progress .plot [aria-current="true"]');
  if (!event.persisted && point && window.requestAnimationFrame)
    requestAnimationFrame(() => {
      if (point.isConnected && document.activeElement === point)
        point.closest(".plotFrame").scrollIntoView({ block: "nearest" });
    });
});
// The browser will not emit hashchange when the user follows the same link
// after filtering or closing the instructions. Restore the intended result.
document.addEventListener("click",event=>{
  if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link=event.target.closest('a[href^="#chart/"]');
  if (link && link.getAttribute("href")===location.hash && !link.closest(".plot,.scoreTable")) route();
});
window.addEventListener("hashchange", route);
route();
refreshDirectory();
