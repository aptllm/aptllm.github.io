const assert = require("node:assert/strict");
const { measure, materials } = require("./measures.cjs");

module.exports = function testMeasures({ read, go, one, projects }) {
  const inputs = materials(read);
  const pins = JSON.parse(read("tools/replays.json"));
  const catalog = JSON.parse(read("agents/tasks.json")).tasks;
  const source = projects.find((r) => r.repository === "aptllm/aptllm-runner");
  assert(source);
  const all = new Set([
    "review/follow-up.json",
    "results/compressllm-diff.json",
    "results/epichord-resample.json",
    "results/epichord-speech.json",
  ]);
  // Every file is reviewed as bytes, including whitespace in the policy file.
  for (const file of Object.keys(inputs)) {
    assert.throws(
      () => materials((k) => inputs[k] + (k === file ? "\n" : "")),
      /reviewed evidence/,
    );
  }
  for (const c of source.challenges) {
    const id = "aptllm-runner-" + c.id;
    const pin = pins[id];
    const url =
      "https://github.com/" +
      source.repository +
      "/tree/" +
      (c.replayRevision ?? source.revision) +
      "/challenges/" +
      c.id;
    const item = {
      ...c,
      id,
      points: c.scores.map((score) => ({ score })),
      href: url,
    };
    const result = measure(item, pin, inputs);
    assert(result);
    all.add(result.path + "receipt.json");
    all.add(result.path + "policy.json");
    go("#chart/" + id);
    const content = one("#progress .reviewEvidence");
    assert.equal(content.querySelector("code").textContent, result.policy);
    assert.equal(
      content.querySelectorAll("tbody tr").length,
      result.extra?.pairs.length ?? result.guards.length,
    );
    if (result.explanation) {
      assert.equal(
        one("#progress .decision span").textContent,
        result.explanation,
      );
      assert(
        catalog
          .find((t) => t.id === id)
          .briefs.improve.includes(result.explanation),
      );
    }
    if (result.extra) {
      const rows = content.querySelectorAll("tbody tr");
      result.extra.pairs.forEach(([base, edit], index) => {
        assert.deepEqual(
          [...rows[index].cells].map((cell) => cell.textContent),
          [
            String(index + 2),
            base.toFixed(2),
            edit.toFixed(2),
            base > edit ? "Lower" : base < edit ? "Higher" : "Tied",
          ],
        );
      });
    }
    for (const changed of [
      { ...item, confirmation: [c.confirmation[0], 0] },
      { ...item, selectedAttempt: 0 },
      { ...item, direction: "max" },
      { ...item, href: url + "-changed" },
      { ...item, outcome: "unknown" },
    ])
      assert.throws(() => measure(changed, pin, inputs), assert.AssertionError);
    for (const key of [
      "revision",
      "benchmark",
      "confirmationFingerprint",
      "solution",
    ])
      assert.throws(
        () => measure(item, { ...pin, [key]: pin[key] + "-changed" }, inputs),
        assert.AssertionError,
      );
    assert.throws(
      () =>
        measure(item, pin, { ...inputs, [result.path + "policy.json"]: "[]" }),
      assert.AssertionError,
    );
  }
  assert.deepEqual(Object.keys(inputs).sort(), Array.from(all).sort());
  go("#dashboard");
  console.log(
    "Verified local policies, confirmation decisions, separate seed groups and all pinned review files.",
  );
};
