// Build only from reviewed local replays. Revocable reports never enter this file.
const assert = require("node:assert/strict");
const number = (n) =>
  n.toLocaleString("en-US", { maximumSignificantDigits: 17 });
const fraction = (start, end) => {
  assert(start > 0 && Number.isFinite(end));
  return (Math.abs(end / start - 1) * 100).toFixed(2) + "%";
};
function node(parent, tag, className = "", text = "") {
  const el = parent.ownerDocument.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  parent.append(el);
  return el;
}
function link(parent, cls, label, href) {
  const a = node(parent, "a", cls, label);
  a.href = href;
  return a;
}

function caseStudy(parent, item, label, headline, rows, note, selected) {
  const button = node(
    parent.querySelector(".cases"),
    "button",
    "storyChoice",
    label,
  );
  button.type = "button";
  button.dataset.story = item.id;
  button.setAttribute("aria-pressed", String(selected));
  button.setAttribute("aria-controls", "story-" + item.id);
  const story = node(parent.querySelector(".findings"), "article", "finding");
  story.id = "story-" + item.id;
  story.hidden = !selected;
  story.setAttribute("aria-label", item.title);
  node(story, "div", "caseName", item.project + " / " + label);
  const title = node(story, "h2");
  node(title, "strong", "", headline[0]);
  title.append(" " + headline[1]);
  const scale = Math.max(...rows.map((r) => r[2]));
  assert(scale > 0 && rows.every((r) => Number.isFinite(r[2]) && r[2] >= 0));
  for (const [name, value, n] of rows) {
    const row = node(story, "div", "barGroup");
    const labels = node(row, "div", "barLabel");
    node(labels, "span", "", name);
    node(labels, "b", "", value);
    const bar = node(row, "div", "track");
    bar.setAttribute("aria-hidden", "true");
    node(bar, "div", "fill").style.width = ((n / scale) * 100).toFixed(4) + "%";
  }
  node(story, "p", "caseNote", note);
  const actions = node(story, "div", "caseActions");
  link(actions, "storyLink", "Inspect the replay →", "#chart/" + item.id);
  link(actions, "runLocal", "Run locally", "#chart/" + item.id + "/reproduce");
  return story;
}
function introduction(dashboard, items, proof) {
  const heading = dashboard.querySelector(".heading");
  const purpose = dashboard.querySelector(".purpose");
  const paths = dashboard.querySelector(".startPaths");
  const hero = node(dashboard, "div", "intro");
  heading.before(hero);
  const content = node(hero, "div", "pitch");
  node(content, "span", "eyebrow", "Open research · GitHub benchmarks");
  content.append(heading, purpose, paths);
  const install = paths.querySelector(".freeHint");
  const foot = node(content, "div", "installLine");
  foot.append(install, paths.querySelector("#tryContext"));
  const evidence = node(hero, "div", "caseStudy");
  const top = node(evidence, "div", "caseHead");
  node(top, "strong", "eyebrow", "Local replay");
  const choices = node(top, "div", "cases");
  choices.hidden = true;
  choices.setAttribute("role", "group");
  choices.setAttribute("aria-label", "Choose a measured result");
  const findings = node(evidence, "div", "findings");
  findings.setAttribute("aria-live", "polite");
  findings.setAttribute("aria-atomic", "true");
  // The feature has a public diff. Fall back to the dashboard if the source
  // export changes instead of implying that an unpublished edit is available.
  const first = items.find((item) => item.id === "epichord-resample");
  if (!first || !proof?.candidatePublished || first.outcome !== "Improved") {
    evidence.remove();
    hero.classList.add("noStory");
    return;
  }
  const [before, after] = first.points.map((p) => p.score);
  assert(
    first.direction === "min" && first.selectedAttempt === 1 && after < before,
  );
  assert(first.href === proof.evaluator && proof.guardsPassed.length > 0);
  const story = caseStudy(
    evidence,
    first,
    "Resampling",
    [fraction(before, after), "fewer heap bytes requested"],
    [
      ["Before", number(before) + " B", before],
      ["After", number(after) + " B", after],
    ],
    proof.candidate.length +
      " pairs across four audio conversions. Checks passed for " +
      proof.guardsPassed.join(", ") +
      ".",
    true,
  );
  const diff = dashboard.querySelector("#progress a[href*='/compare/']");
  if (diff)
    link(story.querySelector(".caseActions"), "diff", "View diff ↗", diff.href);
  const second = items.find((item) => item.id === "aptllm-runner-search");
  if (second?.outcome === "Regressed" && second.confirmation) {
    const dev = second.points[0].score,
      edit = second.points[second.selectedAttempt].score;
    const [base, candidate] = second.confirmation;
    assert(second.direction === "min" && edit < dev && candidate > base);
    const loss = caseStudy(
      evidence,
      second,
      "Compression",
      [fraction(base, candidate), "worse on confirmation"],
      [
        ["Development", fraction(dev, edit) + " better", (dev - edit) / dev],
        [
          "Confirmation",
          fraction(base, candidate) + " worse",
          (candidate - base) / base,
        ],
      ],
      "The new policy reduced average file size, then lost that gain on different random seeds. Keep the original policy.",
      false,
    );
    loss.classList.add("setback");
    const repeat = loss.querySelector(".runLocal");
    repeat.href = "/review/";
    repeat.textContent = "See why it failed →";
  }
}
function discovery(list) {
  const aside = list.querySelector(".directory > aside");
  const groups = Array.from(aside.children);
  const drawer = node(aside, "details", "topicDrawer");
  drawer.open = true;
  node(drawer, "summary", "", "Topics and projects");
  drawer.append(...groups);
  const form = node(
    list.querySelector(".directoryTitle").parentNode,
    "div",
    "finder",
  );
  list.querySelector(".directoryTitle").after(form);
  form.hidden = true;
  function select(id, label, options) {
    const wrapper = node(form, "label", "", label);
    const control = node(wrapper, "select");
    control.id = id;
    for (const [value, description] of options)
      node(control, "option", "", description).value = value;
  }
  select("runtime", "Toolchain", [
    ["", "All tools"],
    ["bun", "Bun"],
    ["rust", "Rust"],
    ["python", "Python"],
    ["shell", "Shell"],
  ]);
  select("evidence", "Replay", [
    ["", "All outcomes"],
    ["paired", "Published diff"],
    ["confirmation", "Held-out set"],
    ["improved", "Improved"],
    ["regressed", "Regressed"],
    ["guard", "Guard failed"],
    ["inconclusive", "Inconclusive"],
  ]);
  const reset = node(form, "button", "quiet", "Reset filters");
  reset.type = "button";
  reset.id = "clearChoices";
  reset.hidden = true;
  list.querySelector(".hint").setAttribute("role", "status");
  list.querySelector("input[type=search]").placeholder =
    "Search by project, task, file or tool";
}
function describe({
  item,
  pin,
  panel,
  list,
  toolchain,
  evidence,
  local,
  goal,
  record,
}) {
  const id = item.id;
  const entry = list.querySelector('article[data-id="' + id + '"]');
  const labels = node(
    entry.querySelector(".metadata").parentNode,
    "div",
    "entryActions",
  );
  node(labels, "span", "runtime", toolchain);
  link(
    labels,
    "tryLocal",
    "Run locally →",
    "#chart/" + id + "/reproduce",
  ).setAttribute("aria-label", "Run locally · " + item.title);
  link(
    labels,
    "tryAgent",
    "Agent brief",
    "#chart/" + id + "/agent",
  ).setAttribute("aria-label", "Agent brief · " + item.title);
  entry.dataset.runtime = toolchain.startsWith("Bun")
    ? "bun"
    : toolchain.includes("Python")
      ? "python rust"
      : "shell rust";
  const outcome =
    item.outcome === "Guard failed" ? "guard" : item.outcome.toLowerCase();
  entry.dataset.proof = [
    outcome,
    item.confirmation ? "confirmation" : "",
    evidence?.candidatePublished ? "paired" : "",
  ]
    .filter(Boolean)
    .join(" ");
  entry.dataset.extra = [
    pin.solution,
    item.sourceRepo,
    item.title,
    item.project,
    item.outcome,
    item.metric,
    toolchain,
  ]
    .join(" ")
    .toLowerCase();
  const measured = item.points.map((p) => p.score);
  assert(measured.every(Number.isFinite));
  const best =
    item.direction === "min" ? Math.min(...measured) : Math.max(...measured);
  const score = panel.querySelector(".performance strong");
  score.textContent = number(best);
  // A better development score may have lost on confirmation. Keep the
  // decision in one place and the exact values available for inspection.
  if (item.confirmation) {
    panel.querySelector(".replaySummary > strong").hidden = true;
    const metadata = panel.querySelector(".performance + div > p");
    if (
      metadata &&
      !metadata.children.length &&
      metadata.textContent.endsWith(" · " + item.outcome)
    ) {
      metadata.textContent = metadata.textContent.slice(
        0,
        -3 - item.outcome.length,
      );
    }
  }
  const decision = node(panel, "div", "decision");
  decision.dataset.outcome = item.outcome;
  node(decision, "strong", "", item.outcome);
  let message;
  if (record?.explanation) message = record.explanation;
  else if (item.outcome === "Guard failed")
    message =
      "A guard rejected the selected edit despite the primary score. Check the limits before trying another approach.";
  else if (item.outcome === "Inconclusive")
    message =
      "The evidence was inconclusive. Keep the baseline until a new comparison supports the change.";
  else if (item.outcome === "Regressed" && item.confirmation) {
    const [before, after] = item.confirmation;
    message =
      "The selected edit was " +
      (before > 0 ? fraction(before, after) + " " : "") +
      "worse on confirmation. Keep the baseline.";
  } else if (item.outcome === "Improved" && item.confirmation)
    message =
      "The selected edit improved on separate confirmation inputs. Check the tests and every guard before relying on it.";
  else if (evidence?.candidatePublished)
    message =
      "Compare the published commits in " +
      evidence.candidate.length +
      " pairs. Use the newer commit as the baseline for your own edit.";
  else if (evidence?.candidatePublished === false)
    message =
      "The candidate is unpublished. Only the baseline can be reproduced from this checkout.";
  else message = "Inspect the individual measurements and project tests.";
  node(decision, "span", "", message);
  if (item.id === "aptllm-runner-search" && item.outcome === "Regressed") {
    const detail = decision.querySelector("span");
    detail.append(" ");
    link(
      detail,
      "readReview",
      "See the edit and replay the decision →",
      "/review/",
    );
  }
  panel.querySelector(".performance").after(decision);
  if (record) {
    const summary = panel.querySelector(".replaySummary");
    const short = (n) =>
      n.toLocaleString("en-US", { maximumFractionDigits: 4 });
    score.textContent = short(best);
    const visible = node(summary, "dl", "compactScores");
    const selected = item.selectedAttempt;
    for (const [label, values] of [
      [
        "Development · #" + selected,
        [item.points[0].score, item.points[selected].score],
      ],
      ["Confirmation", item.confirmation],
    ]) {
      // Use full precision if rounding would conceal a change.
      const numbers = values.map(short);
      const tied = numbers[0] === numbers[1] && values[0] !== values[1];
      node(visible, "dt", "", label);
      node(
        visible,
        "dd",
        "",
        (tied ? values.map(number) : numbers).join(" → "),
      );
    }
    const details = node(summary, "details", "reviewEvidence");
    const exact = node(details, "div", "exactScores");
    node(exact, "b", "", "Exact scores");
    exact.append(...summary.querySelectorAll(":scope > p"));
    require("./measures.cjs").describe(details, item, record, node, link);
    details.append(exact);
  }
  for (const section of panel.querySelectorAll(".replaySteps")) {
    const crumb = node(section, "div", "stepContext");
    link(
      crumb,
      "",
      item.project + " / " + item.href.split("/").at(-1),
      "#chart/" + id,
    );
    node(crumb, "span", "", "Git · Node.js 24+ · " + toolchain);
    section.querySelector("summary").after(crumb);
  }
  const expect = node(local, "p", "expectation");
  const start = number(item.points[0].score);
  if (evidence?.candidatePublished) {
    expect.textContent =
      "Recorded pair means · " +
      start +
      " → " +
      number(item.points[item.selectedAttempt].score) +
      " · " +
      item.metric +
      ".";
  } else
    expect.textContent =
      "Recorded baseline · " + start + " · " + item.metric + ".";
  expect.append(
    " If your measurement differs, compare revisions, toolchains and inputs before editing.",
  );
  goal.after(expect);
  const names = {
    checkout: "1. Check out the recorded commit",
    "manifest check": "2. Check the benchmark fingerprint",
    measurement: "3. Measure before editing",
    "comparison preview": "4. Preview your change",
    "edit comparison": "Alternative comparison without a saved plan",
    "confirmation preview": "5. Confirm one selected edit",
  };
  for (const button of local.querySelectorAll(".copyLine button")) {
    const key = button.getAttribute("aria-label").slice(5);
    assert(names[key]);
    button.parentNode.before(node(local, "strong", "copyHeading", names[key]));
  }
}
module.exports = { introduction, discovery, describe };
