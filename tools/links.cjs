// Stable public data only. Never generate share text or art from live feeds.
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const site = "https://aptllm.com/";
const files = {
  home: {
    topic: "Open research",
    title: ["Find changes", "worth merging."],
    sub: "Run a benchmark locally. Bring evidence to your pull request.",
    label: "Epichord  /  Local replay",
    alt: "Epichord resampling, local replay of four audio conversions. 39.56% fewer heap bytes requested.",
  },
  teams: {
    topic: "For teams",
    title: ["Set the bar", "before you run."],
    sub: "Choose a budget. Check the tests. Give a reviewer the exact steps.",
    label: "Runner  /  Review budget",
    alt: "A Runner review plan uses three development pairs and one conditional confirmation pair, at most eight measurements.",
  },
  agents: {
    topic: "For agents",
    title: ["Give your agent", "a benchmark."],
    sub: "Choose the file it can edit and the tests the change must pass.",
    label: "One change at a time",
    alt: "A brief for a coding agent covers the revision, permitted edit, tests, run budget and what to report.",
  },
  review: {
    topic: "Local review",
    title: ["A gain that", "didn’t hold up."],
    sub: "A compression change looked better on every development run.",
    label: "Runner  /  Compression",
    alt: "The compression policy used 2.74% fewer bytes in development and 0.51% more on confirmation. The edit was blocked.",
  },
};
module.exports = function addLinks(page, route) {
  const url = site + (route ? route + "/" : "");
  const key = route || "home";
  const file = "share/" + key + ".png";
  const version = createHash("sha256")
    .update(fs.readFileSync(file))
    .digest("hex")
    .slice(0, 12);
  const card = {
    title: page.title,
    description: page.querySelector('meta[name="description"]').content,
    image: site + file + "?v=" + version,
    "image:alt": files[key].alt,
  };
  for (const old of page.head.querySelectorAll(
    'meta[property^="og:"],meta[name^="twitter:"],link[rel="canonical"]',
  ))
    old.remove();
  const canonical = page.createElement("link");
  canonical.rel = "canonical";
  canonical.href = url;
  page.head.append(canonical);
  for (const [attr, prefix, values] of [
    [
      "property",
      "og:",
      {
        type: "website",
        url,
        site_name: "AptLLM",
        ...card,
        "image:type": "image/png",
        "image:width": 1200,
        "image:height": 630,
      },
    ],
    ["name", "twitter:", { card: "summary_large_image", ...card }],
  ]) {
    for (const [name, content] of Object.entries(values)) {
      const meta = page.createElement("meta");
      meta.setAttribute(attr, prefix + name);
      meta.content = content;
      page.head.append(meta);
    }
  }
};

// Only the optional artwork rebuild needs Chromium. Use the same browser,
// fonts and approved measurement files for all four images.
async function draw() {
  const { chromium } = require("playwright-core");
  const asset = (file, type) =>
    "data:" + type + ";base64," + fs.readFileSync(file).toString("base64");
  const source = require("../projects.json")
    .find((p) => p.repository === "Epistates/epichord")
    .challenges.find((c) => c.id === "resample");
  const receipt = require("../review/receipt.json");
  assert.equal(source.direction, "min");
  assert.deepEqual(source.scores, [2049424, 1238768]);
  assert.equal(source.selectedAttempt, 1);
  assert.deepEqual(receipt.budget, {
    developmentPairs: 3,
    confirmationPairs: 1,
    maxMeasurements: 8,
    maxValidations: 0,
  });
  assert.equal(receipt.outcome, "blocked");
  const percent = ({ working, base }) =>
    Math.abs(100 * (1 - working / base)).toFixed(2) + "%";
  assert(
    receipt.development.pairs.every(
      (p) => p.working < p.base && percent(p) === "2.74%",
    ),
  );
  const [last] = receipt.confirmation.pairs;
  assert(last.working > last.base && percent(last) === "0.51%");
  const [base, working] = source.scores;
  assert.equal(percent({ base, working }), "39.56%");
  const panels = {
    home:
      '<div class="big">39.56%</div><b>fewer heap bytes requested</b><div class="bars"><i></i><i style="width:' +
      (100 * working) / base +
      '%"></i></div>',
    review:
      '<div class="pair">Development<strong>2.74% smaller</strong></div><div class="pair">Confirmation<strong class="loss">0.51% larger</strong></div>',
    agents: [
      "Pin the revision",
      "Limit the edit",
      "Check the tests",
      "Report every pair",
    ]
      .map(
        (text, i) =>
          '<div class="line"><i>0' + (i + 1) + "</i>" + text + "</div>",
      )
      .join(""),
    teams:
      '<div class="line"><em>3</em>Development pairs</div><div class="line"><em>1</em>Confirmation pair</div><div class="line"><em>8</em>Measurements max.</div>',
  };
  fs.mkdirSync("share", { recursive: true });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1200, height: 630 },
      deviceScaleFactor: 1,
      offline: true,
    });
    const requests = [];
    page.on("request", (r) => requests.push(r.resourceType()));
    for (const [id, card] of Object.entries(files)) {
      const text =
        '<!doctype html><html lang="en"><meta charset="utf-8"><style>' +
        "@font-face{font-family:g;src:url(" +
        asset("fonts/geist.woff2", "font/woff2") +
        ");font-weight:100 900}" +
        "@font-face{font-family:m;src:url(" +
        asset("fonts/geist-mono.woff2", "font/woff2") +
        ");font-weight:100 900}" +
        "*{box-sizing:border-box}body{font:28px/1.4 g;color:#fff;padding:59px 68px;margin:0;background:radial-gradient(ellipse at 82% 38%,#0a4849,transparent 52%),#0b192a}" +
        "header,main,.line{display:flex;align-items:center;justify-content:space-between}header{padding-bottom:30px;border-bottom:1px solid #96c1ce54;font:540 23px m;color:#d2e6ef}" +
        "main{height:438px}section{width:610px}small,label{font:580 20px m;color:#6ef1cf;text-transform:uppercase;letter-spacing:.06em}" +
        "h1{font-size:78px;letter-spacing:-.061em;line-height:1.02;font-weight:635;margin:22px 0 26px}p{color:#c8d8e4;font-size:27px;line-height:1.35;width:555px;margin:0}" +
        "aside{width:442px;background:#ffffff08;border:1px solid #9ed4db59;border-radius:23px;padding:35px;box-shadow:0 12px 36px #07151d26}" +
        "label{display:block;font-size:18px;letter-spacing:.05em;padding-bottom:22px;border-bottom:1px solid #a5ced252}" +
        ".big{font-size:76px;font-weight:580;letter-spacing:-.056em;color:#96ffe1;margin:8px 0 -4px}b{font-size:25px;font-weight:500}" +
        ".bars{margin:24px 0 4px}.bars i{display:block;background:#9bbac4;height:13px;margin:10px 0;border-radius:3px}.bars i+i{background:#00d9b0}" +
        ".pair{margin-top:20px;color:#cee3e8;font-size:21px}.pair strong{display:block;color:#89ffdf;font-size:38px;letter-spacing:-.04em;font-weight:615}.pair .loss{color:#ffd098}" +
        ".line{justify-content:flex-start;font-size:27px;gap:21px;margin-top:20px}.line i{font:540 20px m;color:#8cf7d8}.line em{font:550 34px m;color:#8cf7d8}" +
        '</style><header><img width="214" src="' +
        asset("brand/lockup-dark.svg", "image/svg+xml") +
        '">aptllm.com</header>' +
        "<main><section><small>" +
        card.topic +
        "</small><h1>" +
        card.title.join("<br>") +
        "</h1><p>" +
        card.sub +
        "</p></section>" +
        "<aside><label>" +
        card.label +
        "</label>" +
        panels[id] +
        "</aside></main></html>";
      await page.setContent(text);
      assert(
        await page.evaluate(async () => {
          await document.fonts.ready;
          return (
            document.fonts.check("580 20px m") &&
            document.fonts.check("635 78px g") &&
            document.images[0].naturalWidth > 0 &&
            document.querySelector("h1").offsetHeight < 170 &&
            document.querySelector("p").offsetHeight < 85 &&
            document.querySelector("aside").getBoundingClientRect().bottom <
              596 &&
            document.documentElement.scrollWidth === 1200
          );
        }),
        id,
      );
      await page.screenshot({ path: "share/" + id + ".png" });
    }
    assert.deepEqual(requests, []);
  } finally {
    await browser.close();
  }
}
if (require.main === module)
  draw().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
