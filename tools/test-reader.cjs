const assert = require("node:assert/strict");
const { createHash, webcrypto } = require("node:crypto");
const { JSDOM } = require("jsdom");
const digest = (...parts) =>
  createHash("sha256").update(JSON.stringify(parts)).digest("hex");

module.exports = async function checkReader(read) {
  const reader = read("review/reader.html");
  assert.equal(
    require("./reader.cjs")(reader),
    reader,
    "Update the reader content policy with the renderer",
  );
  for (const page of ["teams", "review"]) {
    assert.match(
      read(page + "/index.html"),
      /href="\/review\/reader\.html" download="aptllm-review\.html"/,
    );
  }
  const { window: w } = new JSDOM(reader, {
    url: "file:///reader.html",
    runScripts: "outside-only",
  });
  try {
    const el = (id) => w.document.getElementById(id);
    assert.equal(
      w.document.querySelectorAll(
        "[src],form,iframe,a,object,style + style,base",
      ).length,
      0,
    );
    assert.equal(w.document.scripts.length, 1);
    const script = w.document.scripts[0].textContent;
    assert.doesNotMatch(
      script,
      /\b(eval|fetch|sendBeacon|XMLHttpRequest|WebSocket|innerHTML|location|postMessage|localStorage|sessionStorage|indexedDB|clipboard|document\.write)\b/,
    );
    Object.assign(w, { TextEncoder, TextDecoder });
    Object.defineProperty(w, "crypto", { value: webcrypto });
    w.eval(script);
    const first = JSON.parse(read("review/receipt.json"));
    const upload = (id, file) => {
      Object.defineProperty(el(id), "files", {
        value: [file],
        configurable: true,
      });
      return el(id).onchange();
    };
    const open = (value, id = "first") => {
      const bytes = new TextEncoder().encode(
        typeof value === "string" ? value : JSON.stringify(value),
      );
      return upload(id, {
        size: bytes.byteLength,
        arrayBuffer: async () => bytes.buffer,
      });
    };
    const result = () => el("result").textContent;
    const compare = () => el("comparison").textContent;
    const alert = () => el("message").textContent;
    assert(el("second").disabled && el("result").hidden);
    for (const name of [
      "cache",
      "balance",
      "rust-adaptive",
      "rust-coverage",
      "rust-refinement",
    ]) {
      await open(read("review/" + name + "/receipt.json"));
      assert.equal(alert(), "", name);
      assert(!el("second").disabled);
      assert.match(result(), /No validator/);
      const tables = el("result").querySelectorAll("tbody");
      assert.equal(tables[0].rows.length, 4);
      if (name === "rust-adaptive") {
        assert.match(result(), /Blocked/);
        assert.equal(tables.length, 2);
        assert.deepEqual(
          [...tables[1].rows].map((tr) => [
            tr.cells[0].textContent,
            tr.cells[4].querySelector("span").textContent,
          ]),
          [
            ["smooth", "Failed"],
            ["plateau", "Passed"],
          ],
        );
      } else assert.equal(tables.length, 1);
    }
    await open(first);
    assert.equal(alert(), "");
    assert(!el("second").disabled);
    assert.match(result(), /Blocked/);
    assert.match(result(), /regressed/i);
    assert.match(result(), /No validator/);
    assert.match(result(), /2,506\.6875/);
    assert.equal(el("result").querySelectorAll("tbody tr").length, 4);
    assert.doesNotMatch(result(), /aptllm --/);
    const firstText = result();
    await open(first, "second");
    assert.match(compare(), /same measurements/i);
    assert.match(compare(), /independent/i);
    const mismatched = structuredClone(first);
    mismatched.workingSha256 = "f".repeat(64);
    await open(mismatched, "second");
    assert.match(alert(), /same edit/i);
    assert.equal(compare(), "");
    assert.equal(result(), firstText);
    // A repeat can reproduce a blocked edit. Its plan includes the original
    // expected measurements and therefore has a distinct plan fingerprint.
    const repeat = structuredClone(first);
    repeat.reproduction = {
      originalPlan: first.planFingerprint,
      expectedDevelopment: first.developmentFingerprint,
      expectedResult: first.resultFingerprint,
      state: "matched",
    };
    repeat.planFingerprint = digest(
      "aptllm-reproduction-v1",
      first.planFingerprint,
      first.developmentFingerprint,
      first.resultFingerprint,
    );
    await open(repeat, "second");
    assert.match(compare(), /same measurements/i);
    assert.match(compare(), /blocked/i);
    const changed = structuredClone(repeat);
    const pair = changed.confirmation.pairs[0];
    pair.working += 1;
    pair.gain -= 1;
    changed.reproduction.state = "different";
    delete changed.reproduce;
    changed.resultFingerprint = digest(
      "aptllm-measurements-v1",
      first.planFingerprint,
      changed.validation,
      changed.development,
      changed.confirmation,
    );
    await open(changed, "second");
    assert.match(compare(), /differ/i);
    assert.match(compare(), /2,507\.6875/);
    assert.match(compare(), /confirmation/i);
    await open({
      ...first,
      markdown: "<img src=x>",
      reproduce: { command: "unexpected" },
    });
    assert.equal(
      result(),
      firstText,
      "Never render Markdown or copy a command from a receipt",
    );
    assert.equal(compare(), "");
    for (const alter of [
      (r) => (r.schema = "aptllm-review-v2"),
      (r) => (r.outcome = "improved"),
      (r) => (r.validation = "passed"),
      (r) => (r.challenge = "<img>"),
      (r) => r.budget.maxMeasurements++,
      (r) => (r.policy.minimumGain = -1),
      (r) => r.policy.minimumGain++,
      (r) => (r.direction = "max"),
      (r) => (r.planFingerprint = "0".repeat(64)),
      (r) => (r.developmentFingerprint = "1".repeat(64)),
      (r) => (r.confirmation.state = "passed"),
      (r) => (r.confirmation.pairs[0].reason = "tied"),
      (r) => r.confirmation.pairs[0].working++,
      (r) => (r.confirmation.pairs[0].guard = []),
      (r) => (r.confirmation.pairs[0].losses = ["<b>"]),
      (r) => r.development.pairs.pop(),
      (r) => (r.development.pairs[0].gain = 0),
      (r) => (r.confirmation = { state: "skipped", pairs: [] }),
      (r) => (r.reproduction = { ...repeat.reproduction, state: "different" }),
    ]) {
      const bad = structuredClone(first);
      alter(bad);
      await open(bad);
      assert(alert() && el("second").disabled && !result(), String(alter));
    }
    for (const invalid of [
      "",
      "oops",
      '{"schema":1,' + JSON.stringify(first).slice(1),
    ]) {
      await open(invalid);
      assert(alert() && !result());
    }
    await upload("first", {
      size: 524289,
      arrayBuffer() {
        assert.fail("check size before reading");
      },
    });
    assert.match(alert(), /512 KiB/);
    let unblock;
    const wait = upload("first", {
      size: 64,
      arrayBuffer: () => new Promise((resolve) => (unblock = resolve)),
    });
    el("clear").click();
    unblock(new TextEncoder().encode(JSON.stringify(first)).buffer);
    await wait;
    assert(!result() && !compare() && !alert());
    await open(first);
    assert.equal(result(), firstText);
    w.dispatchEvent(new w.Event("pagehide"));
    assert(!result() && !compare() && !alert());
    console.log(
      "Verified offline receipt comparison, incompatible edits, drift, invalid reports, clear and late reads.",
    );
  } finally {
    w.close();
  }
};
