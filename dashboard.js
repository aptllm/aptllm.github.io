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
function update() {
  const [path, query] = location.hash.slice(1).split("?");
  const [view, key] = path.split("/");
  const browse = view === "explore";
  const directory = view === "projects" || view === "proposals";
  const proposals = view === "proposals";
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
    const repo = decode(key || "");
    const page = one("#projectDirectory");
    page
      .querySelector(".projectDirectoryGrid")
      .toggleAttribute("data-detail", !!repo);
    page.querySelector("h1").textContent = proposals
      ? "Benchmark proposals"
      : "Explore projects";
    page.querySelector(".hint").textContent = proposals
      ? "Review proposed benchmarks on GitHub. A draft can have local results before it is merged."
      : "Browse public repositories, inspect pinned revisions and follow the results of each challenge.";
    for (const a of all("#projectDirectory .directoryTabs a"))
      a.setAttribute(
        "aria-current",
        a.dataset.view === view ? "page" : "false",
      );
    for (const a of all("#projectDirectory [data-topic]"))
      a.href = "#" + view + "?topic=" + encodeURIComponent(a.dataset.topic);
    const visible = repositories.filter((el) => {
      const ok =
        (!proposals || el.dataset.draft) &&
        (!repo || repo === el.dataset.repo) &&
        (!topic ||
          [...el.querySelectorAll("[data-topic]")].some(
            (a) => a.dataset.topic === topic,
          )) &&
        matches(el, q);
      el.hidden = !ok;
      return ok;
    });
    page.querySelector(".directorySummary h2").textContent =
      (topic || (proposals ? "Proposals" : "Projects")) +
      " · " +
      visible.length;
    const clear = page.querySelector(".directorySummary a");
    clear.href = "#" + view;
    clear.hidden = !(topic || repo || q);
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
