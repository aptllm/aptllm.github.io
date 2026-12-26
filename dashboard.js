const one = (s) => document.querySelector(s);
const all = (s) => Array.from(document.querySelectorAll(s));
const cards = all(".challenge"),
  entries = all(".catalog article");
const text = (s) => s.textContent.trim();
const project = (card) => text(card.querySelector("small")).split(" · ").at(-1);
const target = (hash) =>
  hash === "#epichord-resample"
    ? "epichord-resample"
    : hash.slice(7).split("/")[0];
const message = document.createElement("p");
message.textContent = "No matches. Try another topic or search term.";
one(".projectGrid").after(message);
const counts = all(".counts strong");
function update() {
  const hash = location.hash;
  const browse = hash.startsWith("#explore");
  const id = target(hash);
  const picked = cards.find((c) => c.dataset.id === id);
  one("#dashboard").hidden = browse;
  one("#explore").hidden = !browse;
  all("header nav a").forEach((a) =>
    a.setAttribute(
      "aria-current",
      a.hash === (browse ? "#explore" : "#dashboard") ? "page" : "false",
    ),
  );
  const q = one((browse ? ".discover" : ".filters") + " input[type=search]")
    .value.trim()
    .toLowerCase();
  const group = browse
    ? hash.split("?")[0].split("/")[1]?.replaceAll("%20", " ") || ""
    : one(".filters select").value;
  const title = Array.from(one(".filters select").options).find(
    (o) => o.value === group,
  )?.textContent;
  const visible = cards.filter((c, i) => {
    const ok =
      (!group ||
        project(c) === group ||
        c.dataset.topics.split(" ").includes(group)) &&
      (
        entries[i].textContent +
        " " +
        c.dataset.id +
        " " +
        c.dataset.topics.replaceAll("-", " ")
      )
        .toLowerCase()
        .includes(q);
    c.hidden = entries[i].hidden = !ok;
    return ok;
  });
  for (const event of all("#activity .event")) {
    event.hidden = !visible.some(
      (c) => event.hash === "#chart/" + c.dataset.id,
    );
  }
  const activity = one("#activity");
  activity.hidden = !one("#activity .event:not([hidden])");
  one(".panels").style.gridTemplateColumns = activity.hidden ? "100%" : "";
  const active = visible.includes(picked)
    ? picked
    : visible.find((c) => c.dataset.id === "aptllm-runner-rust-refinement") ||
      visible[0];
  const sorted = entries.slice();
  const byAttempts = hash.endsWith("?attempts");
  all(".directoryTitle a").forEach((a) => {
    a.hash =
      "#explore/" +
      encodeURIComponent(group) +
      (a.hash.endsWith("?attempts") ? "?attempts" : "");
  });
  if (byAttempts)
    sorted.sort(
      (a, b) =>
        b.querySelectorAll(".spark circle").length -
        a.querySelectorAll(".spark circle").length,
    );
  one(".catalog").append(...sorted);
  one(".directoryTitle h2").textContent =
    ((group && title) || "Challenges") +
    " · " +
    visible.length +
    " · " +
    new Set(visible.map(project)).size +
    (new Set(visible.map(project)).size === 1 ? " project" : " projects");
  one(".discover .hint").textContent = visible.length
    ? "Select a challenge for scores and contribution instructions."
    : "No matches. Try another topic or search term.";
  all(".discover nav a").forEach((a) => {
    const sort = a.closest(".directoryTitle");
    a.setAttribute(
      "aria-current",
      (
        sort
          ? a.hash.endsWith("?attempts") === hash.endsWith("?attempts")
          : a.hash === "#explore/" + encodeURIComponent(group)
      )
        ? "page"
        : "false",
    );
  });
  message.hidden = !!visible.length;
  one(".panels").hidden = !visible.length;
  one("#challenges h2").textContent = "Challenges · " + visible.length;
  counts[0].textContent = new Set(visible.map(project)).size;
  counts[1].textContent = visible.length;
  counts[2].textContent = visible.reduce(
    (sum, c) => sum + c.querySelectorAll(".spark circle").length,
    0,
  );
  counts[3].textContent = visible.filter((c) =>
    c.querySelector(".miniValue + small")?.textContent.includes("better"),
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
    if (hash === node.getAttribute("href")) {
      node.classList.add("picked");
      show();
    }
  });
}
for (const form of all(".discover form,.filters form")) {
  form.onsubmit = (event) => {
    event.preventDefault();
    update();
  };
  form.oninput = update;
}
function route() {
  if (
    location.hash.startsWith("#chart/") ||
    location.hash === "#epichord-resample"
  ) {
    one(".filters input[type=search]").value = "";
    one(".filters select").value = "";
  }
  update();
  if (location.hash === "#start") one("#start").scrollIntoView();
  else if (
    location.hash.startsWith("#chart/") ||
    location.hash === "#epichord-resample"
  )
    one("#progress").scrollIntoView({ block: "center" });
  else scrollTo(0, 0);
}
window.addEventListener("hashchange", route);
route();
