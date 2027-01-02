const assert = require("node:assert/strict");

module.exports = function checkProduct({ w, one, all, go, projects }) {
  const input = (selector, value) => {
    const node = one(selector);
    node.value = value;
    node.dispatchEvent(new w.Event("input", { bubbles: true }));
  };
  const visible = () =>
    all(".catalog article:not([hidden])")
      .map((e) => e.dataset.id)
      .sort();
  const offer = (suffix) =>
    one("#chartMessage")?.hidden === false &&
    one(".panels").hidden &&
    !one("#dashboard").hidden &&
    one("#chartMessage").textContent.includes(suffix);

  go("#dashboard");
  const stablePanel = one("#progress");
  stablePanel.querySelector("details").open = true;
  input(".filters input[type=search]", "resampling");
  assert.equal(
    one("#progress"),
    stablePanel,
    "A matching search must preserve the measurement panel",
  );
  assert(one("#progress details").open);
  one(".clearDashboard").click();
  go("#chart/removed-challenge");
  assert(
    offer("unavailable"),
    "A missing replay must never show another challenge as its result",
  );
  assert.equal(all(".challenge.selected").length, 0);
  assert.equal(one("#progress .ciResults"), null);
  go("#chart/aptllm-runner-search/99");
  assert(offer("attempt"));
  go("#chart/aptllm-runner-search/0/extra");
  assert(offer("attempt"));
  go("#chart/aptllm-runner-search/not-a-number");
  assert(offer("attempt"));
  go("#chart/epichord-resample/reproduce");
  assert(one("#chartMessage").hidden);
  assert.equal(one("#progress").dataset.challenge, "resample");
  assert(one("#progress .replaySteps").open);
  assert.equal(w.document.activeElement, one("#progress .replaySteps summary"));
  for (const [slug, name] of [
    ["teams", "Teams"],
    ["agents", "Agents"],
  ]) {
    const audience = one('header.site nav a[href="/' + slug + '/"]');
    assert(
      audience.querySelector(".leadIn"),
      "Narrow navigation needs a short label",
    );
    assert.equal(audience.textContent, "For " + name.toLowerCase());
    assert.equal(audience.lastChild.textContent, name.toLowerCase());
  }
  assert(one("#progress .replaySteps").textContent.includes("2,049,424"));
  assert(one("#progress .replaySteps").textContent.includes("1,238,768"));
  for (const [action, index] of [
    ["agent", 1],
    ["solver", 2],
  ]) {
    go("#chart/aptllm-runner-search/" + action);
    assert.deepEqual(
      all("#progress .replaySteps").map((d) => d.open),
      [0, 1, 2].map((i) => i === index),
    );
  }
  go("#chart/aptllm-runner-search");
  assert.match(one("#progress .decision").textContent, /confirmation/i);
  assert.match(one("#progress .decision").textContent, /0\.51%/);
  assert.match(one("#progress .replaySteps").textContent, /2,439/);
  assert.equal(one("#progress .decision").dataset.outcome, "Regressed");
  assert.equal(one("#progress .performance strong").textContent, "2,372.125");
  assert(one("#progress .replaySummary strong").hidden);
  go("#chart/aptllm-runner-rust-adaptive");
  assert.equal(one("#progress .decision").dataset.outcome, "Guard failed");
  assert.match(one("#progress .decision").textContent, /guard/i);
  assert.match(
    one("#progress .decision").textContent,
    /smooth.*44\.54.*67\.77/i,
  );
  assert.match(one("#progress .reviewEvidence").textContent, /plateau.*pass/i);
  assert.equal(all("#progress .reviewEvidence tbody tr").length, 2);
  go("#chart/aptllm-runner-cache");
  assert.equal(one("#progress .decision").dataset.outcome, "Inconclusive");
  assert.doesNotMatch(
    one("#progress .decision").textContent,
    /confirmed improvement/i,
  );
  for (const [challenge, wins, delta] of [
    ["cache", 10, "0.05%"],
    ["rust-coverage", 20, "17.05%"],
    ["rust-refinement", 14, "9.76%"],
  ]) {
    go("#chart/aptllm-runner-" + challenge);
    const reason = one("#progress .decision").textContent;
    assert(reason.includes(wins + " of 20"), reason);
    assert(reason.includes(delta), reason);
    assert.match(reason, /confirmation/i);
    const summary = one("#progress .compactScores").textContent;
    assert.doesNotMatch(summary, /\.\d{5}/);
    assert.match(summary, /Confirmation/);
    assert.match(one("#progress .reviewEvidence").textContent, /Exact scores/);
    const evidence = one("#progress .reviewEvidence");
    assert(!evidence.open);
    assert.match(evidence.textContent, /offset/i);
    assert.equal(evidence.querySelectorAll("tr th[scope=col]").length, 4);
    assert.equal(evidence.querySelectorAll("tr th[scope=row]").length, 20);
    assert(
      evidence.querySelector('a[download][href="/review/follow-up.json"]'),
    );
  }
  for (const name of [
    "cache",
    "search",
    "balance",
    "rust-coverage",
    "rust-refinement",
    "rust-adaptive",
  ]) {
    go("#chart/aptllm-runner-" + name);
    const path = "/review/" + (name === "search" ? "" : name + "/");
    for (const file of ["receipt", "policy"])
      assert(
        one(
          '#progress .reviewEvidence a[download][href="' +
            path +
            file +
            '.json"]',
        ),
        name + " " + file,
      );
    assert.match(
      one("#progress .reviewEvidence").textContent,
      /one confirmation pair/i,
    );
    assert(
      one('#progress .reviewEvidence a[download][href="/review/reader.html"]'),
    );
  }
  go("#chart/epichord-resample");
  assert.equal(one("#progress .reviewEvidence"), null);
  go("#dashboard");
  assert.equal(
    one(".storyChoice[aria-pressed=true]").dataset.story,
    "epichord-resample",
  );
  const success = one(".finding:not([hidden])");
  assert.match(success.textContent, /39\.56%/);
  assert.match(success.textContent, /2,049,424/);
  assert.match(success.textContent, /1,238,768/);
  assert.equal(
    success.querySelector(".storyLink").hash,
    "#chart/epichord-resample",
  );
  one('.storyChoice[data-story="aptllm-runner-search"]').click();
  const miss = one(".finding:not([hidden])");
  assert.match(miss.textContent, /2\.74%/);
  assert.match(miss.textContent, /0\.51%/);
  assert.equal(
    miss.querySelector(".storyLink").hash,
    "#chart/aptllm-runner-search",
  );
  assert.equal(all(".storyChoice[aria-pressed=true]").length, 1);
  one('.storyChoice[data-story="epichord-resample"]').click();
  go("#explore");
  const search = "#explore input[type=search]";
  input(search, "bun   compression");
  assert.deepEqual(visible(), ["aptllm-runner-search"]);
  input(search, "resampling");
  assert.deepEqual(visible(), ["epichord-resample"]);
  input(search, "policy.json");
  assert.equal(visible().length, 6);
  input(search, "epistates/epichord");
  assert.equal(visible().length, 2);
  input(search, "");
  input("#runtime", "python");
  assert.deepEqual(visible(), [
    "aptllm-runner-rust-adaptive",
    "aptllm-runner-rust-coverage",
    "aptllm-runner-rust-refinement",
  ]);
  input("#evidence", "guard");
  assert.deepEqual(visible(), ["aptllm-runner-rust-adaptive"]);
  input("#runtime", "bun");
  assert.deepEqual(visible(), []);
  assert(!one("#clearChoices").hidden);
  one("#clearChoices").click();
  assert.equal(visible().length, 9);
  assert.equal(one("#runtime").value, "");
  go("#explore/");
  assert.match(one("#explore .hint").textContent, /challenge/i);
  go("#explore/rust?runtime=python&evidence=confirmation");
  assert.equal(visible().length, 3);
  assert.equal(one("#runtime").value, "python");
  assert.equal(one("#evidence").value, "confirmation");
  assert.match(
    one("#explore .directoryTitle nav a:last-child").hash,
    /attempts/,
  );
  go(one("#explore .directoryTitle nav a:last-child").hash);
  assert.equal(visible().length, 3);
  input(search, "no-matching-private-search");
  assert(!w.location.href.includes("private-search"));
  one("#clearChoices").click();
  assert.equal(visible().length, 9);
  assert.equal(one(search).value, "");
  go("#dashboard");
  for (const project of projects)
    for (const c of project.challenges) {
      const id = project.repository.split("/")[1] + "-" + c.id;
      const entry = one('.catalog article[data-id="' + id + '"]');
      assert.equal(
        entry.querySelector(".tryLocal").hash,
        "#chart/" + id + "/reproduce",
      );
      assert.equal(
        entry.querySelector(".tryAgent").hash,
        "#chart/" + id + "/agent",
      );
      assert(entry.querySelector(".runtime").textContent.length);
      go("#chart/" + id + "/reproduce");
      assert.equal(one("#progress").dataset.challenge, c.id);
      assert(one("#progress .replaySteps").open);
      assert.equal(one("#progress .decision").dataset.outcome, c.outcome);
    }
  go("#dashboard");
  console.log(
    "Verified real outcomes, missing charts, pinned deep links, toolchains, search, filters and empty-state recovery.",
  );
};
