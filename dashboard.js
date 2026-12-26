// Only reviewed public data committed with this site. No account or API access.
const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString("en-US", { maximumSignificantDigits: 8 });
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
function render(projects) {
  const tasks = projects.flatMap((p) => p.challenges.map((c) => ({ ...c, p })));
  const url = (p) => "https://github.com/" + p.repository;
  const source = (c) =>
    url(c.p) + "/tree/" + c.p.revision + "/challenges/" + c.id;
  const key = (c) => c.p.repository.split("/")[1] + "/" + c.id;
  const compared = tasks.filter((c) => c.scores?.length > 1);
  $("stats").innerHTML = [
    [projects.length, "Projects"],
    [tasks.length, "Challenges"],
    [compared.length, "Comparisons"],
    [tasks.filter((c) => c.outcome === "Improved").length, "Improvements"],
  ]
    .map(([n, label]) => "<div><b>" + n + "</b>" + label + "</div>")
    .join("");
  let current = tasks.find((c) => c.id === "rust-refinement");
  function history(c) {
    const scores = c.scores || [];
    const best = scores.map((_, i) => Math.min(...scores.slice(0, i + 1)));
    const select = tasks
      .filter((t) => t.scores)
      .map(
        (t) =>
          '<option value="' +
          key(t) +
          '" ' +
          (t === c ? "selected" : "") +
          ">" +
          esc(t.p.name + " / " + t.id) +
          "</option>",
      )
      .join("");
    let graph = "";
    if (scores.length > 2) {
      const min = Math.min(...scores),
        max = Math.max(...scores),
        x = (i) => 92 + (i * 486) / (scores.length - 1),
        y = (v) => 18 + (146 * (max - v)) / (max - min || 1);
      const line = (vs, color) =>
        '<polyline fill="none" stroke="' +
        color +
        '" stroke-width="3" points="' +
        vs.map((v, i) => x(i) + "," + y(v)).join(" ") +
        '"/>';
      graph =
        '<div class="legend"><i>● Attempt</i><b>━ Best so far</b>Lower is better</div><svg viewBox="0 0 600 204" role="img" aria-label="Development scores by attempt. Use the slider to inspect each value.">' +
        [0, 0.5, 1]
          .map(
            (q) =>
              '<path stroke="#30425e" d="M92 ' +
              (18 + 146 * q) +
              'H578"/><text x="0" y="' +
              (23 + 146 * q) +
              '" fill="#b4c7e6" font-size="16">' +
              fmt(Math.round(max - q * (max - min))) +
              "</text>",
          )
          .join("") +
        line(scores, "#ac9dff") +
        line(best, "#00d9b0") +
        scores
          .map(
            (v, i) =>
              '<circle data-i="' +
              i +
              '" cx="' +
              x(i) +
              '" cy="' +
              y(v) +
              '" r="6" stroke="#0c162c" fill="#ac9dff" style="cursor:pointer"><title>' +
              i +
              " · " +
              fmt(v) +
              "</title></circle>",
          )
          .join("") +
        '<text x="92" y="196" fill="#b4c7e6">Baseline</text><text x="578" text-anchor="end" y="196" fill="#b4c7e6">Attempt ' +
        (scores.length - 1) +
        '</text></svg><output id="point" for="attempt"></output><input id="attempt" aria-label="Attempt number" type="range" min="0" max="' +
        (scores.length - 1) +
        '" value="' +
        best.indexOf(Math.min(...scores)) +
        '">';
    } else if (scores.length) {
      graph =
        "<div>" +
        scores
          .map(
            (v, i) =>
              '<div class="pair">' +
              (i ? "Candidate" : "Baseline") +
              "<b>" +
              fmt(v) +
              '</b></div><div class="track"><div style="width:' +
              (100 * v) / Math.max(...scores) +
              '%"></div></div>',
          )
          .join("") +
        "</div>";
    } else graph = "<p>Draft challenge. No reviewed measurements yet.</p>";
    $("lab").innerHTML =
      '<div class="row"><small>LOCAL MEASUREMENTS</small><select id="task" aria-label="Measured challenge">' +
      (!scores.length
        ? "<option selected disabled>Choose a result</option>"
        : "") +
      select +
      "</select></div><h2>" +
      esc(c.title) +
      "</h2><p>" +
      esc(c.metric) +
      " · " +
      esc(c.outcome || "Draft") +
      "</p>" +
      graph +
      (c.confirmation
        ? '<p class="note">Confirmation · ' +
          c.confirmation.map(fmt).join(" → ") +
          (c.id === "rust-adaptive"
            ? " · Smooth-task error increased."
            : c.id === "cache"
              ? " · The additional groups split evenly."
              : "") +
          "</p>"
        : "") +
      '<div class="row"><a href="' +
      source(c) +
      '">Benchmark source ↗</a><a href="#result/' +
      key(c) +
      '">Link to result</a></div><pre>aptllm --challenge ' +
      esc(c.id) +
      " baseline</pre>";
    $("task").onchange = (e) => (location.hash = "result/" + e.target.value);
    if ($("attempt")) {
      const show = (i) => {
        $("attempt").value = i;
        $("point").textContent =
          (i ? "Attempt " + i : "Baseline") +
          " · " +
          fmt(scores[i]) +
          " · Best " +
          fmt(best[i]);
        $("lab")
          .querySelectorAll("circle")
          .forEach((node, j) =>
            node.setAttribute("fill", i === j ? "white" : "#ac9dff"),
          );
      };
      $("attempt").oninput = (e) => show(+e.target.value);
      $("lab")
        .querySelectorAll("circle")
        .forEach((node, i) => (node.onclick = () => show(i)));
      show(+$("attempt").value);
    }
  }
  function directory() {
    const q = $("query").value.trim().toLowerCase(),
      filter = $("filter").value;
    let n = 0;
    $("directory").innerHTML =
      projects
        .map((p) => {
          if (
            (filter === "open" && p.draft) ||
            (filter === "draft" && !p.draft)
          )
            return "";
          const hits = tasks.filter(
            (c) =>
              c.p === p &&
              [
                p.name,
                p.repository,
                p.description,
                c.title,
                c.metric,
                c.id,
                c.outcome,
              ]
                .join(" ")
                .toLowerCase()
                .includes(q) &&
              (filter !== "results" || c.scores?.length > 1),
          );
          if (
            !hits.length &&
            (p.challenges.length ||
              filter === "results" ||
              ![p.name, p.description, p.repository]
                .join(" ")
                .toLowerCase()
                .includes(q))
          )
            return "";
          n++;
          return (
            '<article><div class="row"><h3>' +
            esc(p.name) +
            "</h3><small>" +
            (p.draft ? "DRAFT" : "OPEN") +
            "</small></div><p>" +
            esc(p.description) +
            "</p>" +
            hits
              .map(
                (c) =>
                  '<button data-key="' +
                  key(c) +
                  '" class="' +
                  (c === current ? "selected" : "") +
                  '">' +
                  esc(c.title) +
                  "<span>" +
                  esc(c.metric) +
                  " · " +
                  esc(c.outcome || "Awaiting measurements") +
                  "</span></button>",
              )
              .join("") +
            (!p.challenges.length
              ? "<p>Benchmark reporting proposal. No AptLLM manifest yet.</p>"
              : "") +
            '<div class="row"><a href="' +
            url(p) +
            '">Repository ↗</a><a href="' +
            url(p) +
            (p.draft ? "/pull/" + p.draft : "/blob/main/CHALLENGES.md") +
            '">' +
            (p.draft ? "Review draft #" + p.draft : "Contribution guide") +
            " ↗</a></div></article>"
          );
        })
        .join("") || "<p>No matches. Try another search or filter.</p>";
    $("count").textContent = n + " of " + projects.length + " projects";
    $("directory")
      .querySelectorAll("button")
      .forEach(
        (b) =>
          (b.onclick = () => {
            location.hash = "result/" + b.dataset.key;
            $("lab").scrollIntoView();
          }),
      );
  }
  function route() {
    const h = location.hash;
    const browse = h === "#explore";
    document.body.classList.toggle("browse", browse);
    document
      .querySelectorAll('nav a[href^="#"]')
      .forEach((a) =>
        a.classList.toggle(
          "active",
          a.hash === (browse ? "#explore" : "#dashboard"),
        ),
      );
    current = tasks.find((c) => "#result/" + key(c) === h) || current;
    history(current);
    directory();
    if (h.startsWith("#result/")) $("lab").scrollIntoView({ block: "center" });
    else if (h === "#epichord-resample")
      $("epichord-resample").scrollIntoView();
    else scrollTo(0, 0);
  }
  $("query").oninput = directory;
  $("filter").onchange = directory;
  window.addEventListener("hashchange", route);
  route();
}
fetch("/projects.json")
  .then((r) => r.json())
  .then(render)
  .catch(() => {
    $("count").textContent = "Project data unavailable. Reload to try again.";
  });
