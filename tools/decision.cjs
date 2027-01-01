const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");

// Historical public checkout only. Refresh the review, source and bounds
// together. Never generate commands from an uploaded or live report.
module.exports = function renderDecision(doc, read, pin) {
  const text = read("review/receipt.json");
  const policy = read("review/policy.json");
  const sha = (value) => createHash("sha256").update(value).digest("hex");
  assert.equal(
    sha(text),
    "7acd3b3d1b03a589e15b9ffd4efd8f8504e148daae5731cca7feb14954abd9f2",
  );
  const result = JSON.parse(text);
  assert.equal(result.schema, "aptllm-review-v1");
  assert.equal(result.workingSha256, sha(policy));
  assert.equal(result.base, pin.revision);
  assert.equal(result.benchmark, pin.benchmark);
  assert.equal(result.confirmationFingerprint, pin.confirmationFingerprint);
  assert.equal(pin.timeoutMs, 15000);
  assert.equal(pin.solution, "challenges/search/policy.json");
  assert(!pin.validator);
  const node = (id) => doc.getElementById(id);
  const set = (id, value) => {
    node(id).textContent = value;
  };
  const fmt = (n) =>
    n.toLocaleString("en-US", { maximumSignificantDigits: 17 });
  const repo = "https://github.com/aptllm/aptllm-runner";
  const dir = repo + "/blob/" + result.base + "/challenges/search/";
  node("proposer").href = dir + "propose.js";
  node("evaluator").href = dir + "evaluate.js";
  node("source").href = repo + "/tree/" + result.base;
  node("path").href = dir + "policy.json";
  set("path", pin.solution);
  set("proposal", policy.trim());
  set("sha", result.workingSha256);
  set(
    "checkout",
    "git clone --no-checkout " +
      repo +
      ".git aptllm-review && cd aptllm-review && git switch --detach " +
      result.base,
  );
  set("preview", result.reproduce.command);
  const body = doc.querySelector("tbody");
  body.replaceChildren();
  const svg = "http://www.w3.org/2000/svg";
  for (const [kind, rows] of [
    ["development", result.development.pairs],
    ["confirmation", result.confirmation.pairs],
  ]) {
    const dev = kind === "development";
    const pair = rows[0];
    const gain = (pair.working / pair.base - 1) * 100;
    assert(gain !== 0 && gain < 0 === dev && Math.abs(gain) <= 3);
    const label = Math.abs(gain).toFixed(2) + "%";
    if (dev) set("gain", label);
    set(kind, label + (dev ? " smaller" : " larger"));
    set(
      dev ? "firstPair" : "lastPair",
      fmt(pair.base) + " → " + fmt(pair.working) + " bytes",
    );
    const plot = node(kind).closest(".mark").querySelector(".track");
    const graph = doc.createElementNS(svg, "svg");
    graph.setAttribute("viewBox", "0 0 600 10");
    graph.setAttribute("preserveAspectRatio", "none");
    const bar = doc.createElementNS(svg, "rect");
    bar.setAttribute("x", (300 + Math.min(gain, 0) * 100).toFixed(4));
    bar.setAttribute("width", (Math.abs(gain) * 100).toFixed(4));
    bar.setAttribute("height", "10");
    graph.append(bar);
    plot.replaceChildren(graph);
    rows.forEach((row, index) => {
      const line = body.insertRow();
      const name = doc.createElement("th");
      name.scope = "row";
      name.textContent = dev ? "Dev " + (index + 1) : "Confirm";
      line.append(name);
      line.insertCell().textContent = fmt(row.base);
      line.insertCell().textContent = fmt(row.working);
    });
  }
};
