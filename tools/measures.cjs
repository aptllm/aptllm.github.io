// Reviewed local measurements only. The historical checkout and every downloadable
// file are pinned independently of the rotating directory and repository feeds.
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const checksums = require("./reviewed.json");
const hash = (s) => createHash("sha256").update(s).digest("hex");

function materials(read) {
  const files = {};
  for (const [file, sha] of Object.entries(checksums)) {
    assert.match(file, /^(?:results|review)(?:\/[a-z0-9-]+){1,2}\.json$/);
    const content = read(file);
    assert.equal(
      hash(content),
      sha,
      "Update the reviewed evidence for " + file,
    );
    files[file] = content;
  }
  return files;
}

function measure(item, pin, files) {
  if (!item.id.startsWith("aptllm-runner-")) return;
  const name = item.id.slice("aptllm-runner-".length);
  const path = "review/" + (name === "search" ? "" : name + "/");
  const receipt = JSON.parse(files[path + "receipt.json"]);
  const policy = files[path + "policy.json"];
  assert.equal(
    item.href,
    "https://github.com/aptllm/aptllm-runner/tree/" +
      pin.revision +
      "/challenges/" +
      name,
  );
  assert.equal(receipt.challenge, name);
  assert.equal(receipt.schema, "aptllm-review-v1");
  assert.equal(receipt.base, pin.revision);
  assert.equal(receipt.benchmark, pin.benchmark);
  assert.equal(receipt.confirmationFingerprint, pin.confirmationFingerprint);
  assert.equal(pin.solution, "challenges/" + name + "/policy.json");
  assert.equal(receipt.workingSha256, hash(policy));
  assert.equal(receipt.direction, "min");
  assert.equal(item.direction, "min");
  assert.equal(receipt.validation, "undeclared");
  assert.equal(pin.validator, false);
  assert.equal(receipt.development.pairs.length, 3);
  assert.equal(receipt.confirmation.pairs.length, 1);
  const dev = [item.points[0].score, item.points[item.selectedAttempt].score];
  assert(dev[0] > dev[1]);
  for (const p of receipt.development.pairs)
    assert.deepEqual([p.base, p.working], dev);
  const pair = receipt.confirmation.pairs[0];
  assert.deepEqual([pair.base, pair.working], item.confirmation);
  const guard = pair.guards.find((g) => !g.passed);
  const better = pair.working < pair.base && !guard;
  assert.equal(receipt.outcome, better ? "improved" : "blocked");

  const extra = JSON.parse(files["review/follow-up.json"])[item.id];
  let explanation;
  if (extra) {
    assert(better && !pair.guards.length);
    assert.equal(extra.revision, receipt.base);
    assert.equal(extra.benchmark, pin.benchmark);
    assert.equal(extra.attempt, item.selectedAttempt);
    assert.deepEqual(extra.proposed, JSON.parse(policy));
    assert.deepEqual(extra.development, dev);
    assert.deepEqual(extra.confirmation, item.confirmation);
    assert.equal(extra.firstGroup, 2);
    assert.equal(extra.offsetStep, name === "cache" ? 1234567 : 1000000);
    const pairs = extra.pairs;
    assert.equal(pairs.length, 20);
    assert(
      pairs.every(
        (p) => p.length === 2 && p.every((n) => Number.isFinite(n) && n > 0),
      ),
    );
    const lower = pairs.filter(([a, b]) => b < a).length;
    const ratio =
      pairs.reduce((s, p) => s + p[1], 0) / pairs.reduce((s, p) => s + p[0], 0);
    assert(ratio < 1);
    assert.equal(item.outcome, name === "cache" ? "Inconclusive" : "Improved");
    const difference = ((1 - ratio) * 100).toFixed(2) + "%";
    explanation =
      "The edit passed confirmation and scored lower in " +
      lower +
      " of 20 extra groups. " +
      "Its mean score fell " +
      difference +
      "." +
      (item.outcome === "Inconclusive" ? " Keep the baseline." : "");
  } else if (guard) {
    assert.equal(item.outcome, "Guard failed");
    assert(pair.working < pair.base);
    for (const g of pair.guards) {
      assert.equal(g.direction, "min");
      assert.equal(g.tolerance, 0);
      assert.equal(g.passed, g.working <= g.base);
    }
    explanation =
      "Average error fell, but the " +
      guard.metric +
      " guard caught a rise from " +
      guard.base.toFixed(2) +
      " to " +
      guard.working.toFixed(2) +
      " on confirmation. Keep the baseline.";
  } else {
    assert.equal(item.outcome, "Regressed");
    assert(pair.working > pair.base);
  }
  return {
    path,
    name,
    extra,
    guards: pair.guards,
    explanation,
    policy: policy.trim(),
  };
}

function describe(details, item, record, node, link) {
  const { path, name, extra, guards, policy } = record;
  node(
    details,
    "summary",
    "",
    extra
      ? "Inspect 20 comparisons"
      : guards.length
        ? "Inspect both guards"
        : "Inspect the selected edit",
  );
  const edit = node(details, "p");
  edit.append("Selected edit · ");
  node(edit, "code", "", policy);
  const files = node(details, "div", "downloads");
  const download = (label, href, saveAs) => {
    link(files, "", label, "/" + href).download = saveAs;
  };
  download("Policy JSON", path + "policy.json", name + "-policy.json");
  download("Review JSON", path + "receipt.json", name + "-review.json");
  download("Offline reader", "review/reader.html", "aptllm-review.html");
  if (extra)
    download("Extra pairs JSON", "review/follow-up.json", "follow-up.json");
  node(
    details,
    "p",
    "",
    "Open the review JSON in the offline reader. It covers three development pairs and one confirmation pair. This revision has no separate validator.",
  );
  if (!extra && !guards.length) return;
  if (extra)
    node(
      details,
      "p",
      "",
      "We ran 20 extra groups separately. Their seed offset equals the group number × " +
        extra.offsetStep.toLocaleString("en-US") +
        ". Extra pairs JSON includes the exact scores and evaluator change.",
    );
  const table = node(details, "table");
  node(
    table,
    "caption",
    "",
    extra
      ? item.metric + " · Lower is better · Rounded to two decimals"
      : "Confirmation · Both scores must hold or fall",
  );
  const header = node(node(table, "thead"), "tr");
  for (const title of [
    extra ? "Group" : "Guard",
    "Base",
    "Edit",
    extra ? "Change" : "Result",
  ])
    node(header, "th", "", title).scope = "col";
  const body = node(table, "tbody");
  const row = (key, base, edit, result) => {
    const tr = node(body, "tr");
    node(tr, "th", "", key).scope = "row";
    for (const value of [base, edit, result]) node(tr, "td", "", value);
  };
  if (extra)
    extra.pairs.forEach(([base, edit], idx) =>
      row(
        String(extra.firstGroup + idx),
        base.toFixed(2),
        edit.toFixed(2),
        base > edit ? "Lower" : base < edit ? "Higher" : "Tied",
      ),
    );
  else
    for (const g of guards)
      row(
        g.metric,
        g.base.toFixed(2),
        g.working.toFixed(2),
        g.passed ? "Passed" : "Failed",
      );
}

module.exports = { measure, materials, describe };
