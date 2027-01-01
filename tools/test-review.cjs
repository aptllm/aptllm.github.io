const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { JSDOM } = require("jsdom");
const digest = (value) => createHash("sha256").update(value).digest("hex");

module.exports = async function checkReview(read) {
  const html = read("index.html");
  assert(
    html.includes('href="/review/"'),
    "Reach a recorded decision from the homepage",
  );
  assert(read("teams/index.html").includes('href="/review/"'));
  assert(read("llms.txt").includes("https://aptllm.com/review/receipt.json"));
  const { window: w } = new JSDOM(read("review/index.html"), {
    runScripts: "outside-only",
    url: "https://aptllm.com/review/",
  });
  try {
    const get = (s) => w.document.querySelector(s);
    const all = (s) => Array.from(w.document.querySelectorAll(s));
    const result = JSON.parse(read("review/receipt.json"));
    const pins = JSON.parse(read("tools/replays.json"))["aptllm-runner-search"];
    const row = JSON.parse(read("projects.json"))
      .find((p) => p.repository === "aptllm/aptllm-runner")
      .challenges.find((c) => c.id === "search");
    assert.equal(result.base, pins.revision);
    assert.equal(result.benchmark, pins.benchmark);
    assert.equal(result.confirmationFingerprint, pins.confirmationFingerprint);
    assert.equal(result.outcome, "blocked");
    assert.equal(result.validation, "undeclared");
    assert.equal(result.warningCount, 0);
    assert.deepEqual(result.budget, {
      developmentPairs: 3,
      confirmationPairs: 1,
      maxMeasurements: 8,
      maxValidations: 0,
    });
    assert.deepEqual(result.policy, {
      minimumGain: 0,
      requireValidation: false,
    });
    assert.equal(result.development.state, "passed");
    assert.equal(result.confirmation.state, "blocked");
    const numbers = (r) => [r.base, r.working];
    const pairs = [...result.development.pairs, ...result.confirmation.pairs];
    assert.equal(pairs.length, 4);
    assert.deepEqual(pairs.map(numbers), [
      row.scores,
      row.scores,
      row.scores,
      row.confirmation,
    ]);
    assert.equal(digest(read("review/policy.json")), result.workingSha256);
    assert.equal(read("review/policy.json"), "[1,10,0]\n");
    assert.equal(
      get("#proposal").textContent,
      read("review/policy.json").trim(),
    );
    assert.equal(
      digest(get("#original").textContent + "\n"),
      result.baseSha256,
    );
    assert.equal(get("#sha").textContent, result.workingSha256);
    assert.equal(
      get("a[download='policy.json']").getAttribute("href"),
      "policy.json",
    );
    assert.equal(
      get("a[download='receipt.json']").getAttribute("href"),
      "receipt.json",
    );
    assert(get("a[href*='" + result.base + "/challenges/search/evaluate.js']"));
    assert(get("a[href*='" + result.base + "/challenges/search/propose.js']"));
    assert.match(get("h1").textContent, /2\.74%/);
    assert.match(get("#confirmation").textContent, /0\.51%/);
    assert.match(get("main").textContent, /exit 1/i);
    assert.match(get("main").textContent, /no separate validator/i);
    assert.match(get("main").textContent, /same (seeds|inputs)/i);
    assert.deepEqual(
      all("tbody tr").map((tr) =>
        Array.from(tr.querySelectorAll("td"))
          .slice(0, 2)
          .map((c) => Number(c.textContent.replaceAll(",", ""))),
      ),
      pairs.map(numbers),
    );
    assert.equal(get("#preview").textContent, result.reproduce.command);
    const steps = get("#preview").textContent.split(" ");
    assert.deepEqual(steps, [
      "aptllm",
      "--challenge",
      "search",
      "--expect-benchmark",
      pins.benchmark,
      "review",
      "--base",
      pins.revision,
      "--repeat",
      "3",
      "--min-gain",
      "0",
      "--expect-confirmation",
      pins.confirmationFingerprint,
      "--reproduce",
      [
        result.planFingerprint,
        result.developmentFingerprint,
        result.resultFingerprint,
      ].join("."),
      "--dry-run",
    ]);
    assert.match(
      get("#checkout").textContent,
      /^git clone --no-checkout https:\/\/github.com\/aptllm\/aptllm-runner.git aptllm-review && cd aptllm-review && git switch --detach [a-f0-9]{40}$/,
    );
    assert(get("#checkout").textContent.endsWith(result.base));
    assert(!get("form,iframe,script[src^='http'],[onclick]"));
    assert.match(get("meta[http-equiv]").content, /connect-src 'none'/);
    assert(all("[data-copy]").every((button) => button.hidden));
    assert.equal(all("[data-copy]").length, 2);
    w.fetch = () => {
      throw Error("No network required");
    };
    w.eval(read("review/review.js"));
    const copied = [];
    w.navigator.clipboard = { writeText: async (s) => copied.push(s) };
    for (const button of all("[data-copy]")) {
      assert.equal(button.hidden, false);
      button.click();
      await new Promise(setImmediate);
      assert.equal(copied.at(-1), get("#" + button.dataset.copy).textContent);
    }
    w.navigator.clipboard = undefined;
    get("[data-copy=preview]").click();
    await new Promise(setImmediate);
    assert.equal(w.getSelection().toString(), result.reproduce.command);
    assert.match(get("#replay [role=status]").textContent, /manually/i);
    console.log(
      "Verified the recorded decision, pinned edit, all four pairs and preview-only copy.",
    );
  } finally {
    w.close();
  }
};
