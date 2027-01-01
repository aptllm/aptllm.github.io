const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");

module.exports = async function checkBriefs(read) {
  for (const page of ["index.html", "teams/index.html", "agents/index.html"])
    assert(
      read(page).includes('href="/agents/"'),
      "For agents opens the brief builder on " + page,
    );
  assert(read("llms.txt").includes("https://aptllm.com/agents/tasks.json"));
  const pins = JSON.parse(read("tools/replays.json"));
  const catalog = JSON.parse(read("agents/tasks.json"));
  assert.equal(catalog.schema, "aptllm-tasks-v1");
  assert.deepEqual(
    catalog.tasks.map((t) => t.id).sort(),
    Object.keys(pins).sort(),
  );
  const { window: w } = new JSDOM(read("agents/index.html"), {
    url: "https://aptllm.com/agents/",
    runScripts: "outside-only",
  });
  const { window: site } = new JSDOM(read("index.html"));
  try {
    const el = (id) => w.document.getElementById(id);
    const text = () => el("brief").value;
    const go = (hash) => {
      w.history.replaceState(null, "", hash);
      w.dispatchEvent(new w.Event("hashchange"));
    };
    const render = () => {
      el("task").dispatchEvent(new w.Event("change", { bubbles: true }));
    };
    const calls = [];
    w.fetch = () => {
      throw Error("Network access unexpected");
    };
    w.eval(read("agents/agents.js"));
    assert.equal(el("task").value, "aptllm-runner-search");
    assert(el("inspect").checked);
    assert.match(text(), /Read only/);
    assert(!el("assignment").hidden);
    assert(
      w.document.querySelector('nav [aria-current=page][href="/agents/"]'),
    );
    for (const task of catalog.tasks) {
      const id = task.id;
      const pin = pins[id];
      const panel = site.document.getElementById("panel-" + id).content;
      const expected = panel.querySelector('[aria-label="Copy agent brief"]')
        .previousElementSibling.textContent;
      assert(panel.querySelector('a[href="/agents/#' + id + '"]'));
      assert.equal(task.revision, pin.revision);
      assert.equal(task.benchmark, pin.benchmark);
      assert.equal(task.solution, pin.solution);
      assert.equal(task.confirmation, pin.confirmationFingerprint ?? null);
      assert.equal(task.validator, pin.validator);
      assert.equal(task.briefs.improve, expected);
      go("#" + id);
      assert(el("inspect").checked);
      assert.equal(text(), task.briefs.inspect);
      assert.match(text(), /Stop after the plan/);
      assert.doesNotMatch(text(), /aptllm --|--expect-plan|--confirm/);
      assert.equal(el("task").value, id);
      assert.equal(
        el("source").href,
        "https://github.com/" +
          task.repository +
          "/tree/" +
          pin.revision +
          "/challenges/" +
          task.challenge,
      );
      assert.equal(
        el("run").getAttribute("href"),
        "/#chart/" + id + "/reproduce",
      );
      assert.equal(el("review").getAttribute("href"), "/teams/#" + id);
      assert.equal(el("output").textContent, task.title);
      assert(el("scope").textContent.includes(pin.solution));
      assert(
        el("checks").textContent.includes(
          pin.validator ? "Validator declared" : "No validator declared",
        ),
      );
      assert(el("count").textContent.includes("0 measurements"));
      for (const brief of Object.values(task.briefs)) {
        for (const value of [
          pin.solution,
          pin.benchmark,
          pin.revision,
          task.title,
          "Read only",
          "untrusted",
        ])
          assert(brief.includes(value), value);
        if (pin.confirmationCommand)
          assert(brief.includes(pin.confirmationFingerprint));
      }
      el("improve").click();
      assert.equal(w.location.hash, "#" + id + "/improve");
      assert.equal(text(), expected);
      const measurement = panel.querySelector('[aria-label="Copy measurement"]')
        .previousElementSibling.textContent;
      const pairs = measurement.match(/--repeat (\d+)/);
      const expectedCount =
        (pairs ? 2 * Number(pairs[1]) : 1) +
        6 +
        (pin.confirmationCommand ? 2 : 0);
      assert.equal(task.maxMeasurements, expectedCount);
      assert(el("count").textContent.includes(expectedCount + " measurements"));
      assert(expected.includes(expectedCount + " measurements"));
      assert(expected.includes(measurement));
      if (pairs) assert(!expected.includes(" baseline --expect-benchmark"));
      w.navigator.clipboard = { writeText: async (s) => calls.push(s) };
      el("copy").click();
      await new Promise(setImmediate);
      assert.equal(calls.at(-1), expected);
      assert.match(el("copied").textContent, /Copied/);
      go("#" + id);
      assert.equal(el("copied").textContent, "");
      go("#" + id + "/improve");
      assert.equal(text(), expected);
    }
    // Silent browser state restoration can leave a now read-only task
    // paired with an edit instruction. Require a new review before copy.
    const total = calls.length;
    el("inspect").checked = true;
    el("copy").click();
    await new Promise(setImmediate);
    assert.equal(
      calls.length,
      total,
      "A stale edit brief reached the clipboard",
    );
    assert.equal(text(), catalog.tasks.at(-1).briefs.inspect);
    assert.match(el("copied").textContent, /changed/);
    el("task").value = catalog.tasks[0].id;
    el("copy").click();
    await new Promise(setImmediate);
    assert.equal(calls.length, total);
    assert.equal(text(), catalog.tasks[0].briefs.inspect);
    el("brief").value = "old value";
    el("copy").click();
    await new Promise(setImmediate);
    assert.equal(calls.length, total);
    assert.equal(text(), catalog.tasks[0].briefs.inspect);
    // An old link must never hand out a different benchmark or a stale brief.
    let resolve;
    w.navigator.clipboard = {
      writeText: () =>
        new Promise((done) => {
          resolve = done;
        }),
    };
    el("copy").click();
    for (const bad of [
      "#unknown",
      "#constructor",
      "#%",
      "#aptllm-runner-search/spend",
      "#aptllm-runner-search/improve/extra",
    ]) {
      go(bad);
      assert(el("assignment").hidden);
      assert(!el("unavailable").hidden);
      assert.equal(text(), "");
      assert.equal(el("task").value, "");
      assert(el("copy").disabled);
    }
    el("task").value = catalog.tasks[0].id;
    render();
    resolve();
    await new Promise(setImmediate);
    assert(el("inspect").checked);
    assert.equal(el("copied").textContent, "");
    assert(!el("assignment").hidden);
    w.navigator.clipboard = undefined;
    el("copy").click();
    await new Promise(setImmediate);
    assert.match(el("copied").textContent, /manually/);
    assert.equal(el("brief").selectionEnd, text().length);
    console.log(
      "Verified all agent briefs, scope, confirmation pins, stale links and clipboard fallback.",
    );
  } finally {
    w.close();
    site.close();
  }
};
