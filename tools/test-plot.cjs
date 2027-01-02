const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");
const { scorePlot } = require("./plot.cjs");

// A renderer shouldn't need a particular SVG implementation in the export.
const document = new JSDOM("").window.document;
const series = {
  id: "fit", title: "Score over attempts", metric: "matches", direction: "max",
  outcome: "Regressed", baseline: 5,
  points: [
    { score: 5, best: 5, label: "Baseline" },
    { score: 9, best: 9, label: "Better" },
    { score: 3, best: 9, label: "Worse" },
  ],
};
const plot = scorePlot(document, series);
const links = [...plot.querySelectorAll("a")];
assert.equal(links.length, 3);
assert.deepEqual(links.map(a => a.getAttribute("href")), ["#chart/fit/0","#chart/fit/1","#chart/fit/2"]);
assert.deepEqual(links.map(a => a.querySelector("circle").getAttribute("cx")), ["0%","50%","100%"]);
assert.equal(links[1].querySelector("circle").getAttribute("cy"), "0%");
assert.equal(links[2].querySelector("circle").getAttribute("cy"), "100%");
assert.equal(links[2].getAttribute("aria-label"), "Worse · 3 · Best 9");
assert(plot.querySelector("svg[aria-hidden] .attemptSeries"));
for (const link of links) {
  const dot = link.querySelector("circle");
  const target = link.querySelector("rect");
  for (const k of ["x","y"]) assert.equal(target.getAttribute(k), dot.getAttribute("c"+k));
  assert.equal(link.dataset.label, link.querySelector("title").textContent);
}

const tiny = scorePlot(document, { ...series, baseline: 1, direction: "min", points: [
  {score:1,best:1},{score:1-Number.EPSILON,best:1-Number.EPSILON},
] });
assert.doesNotMatch(tiny.outerHTML, /NaN|Infinity|undefined/);
const values = [...tiny.querySelectorAll("g text")].map(t => t.textContent);
assert(values.length > 1 && new Set(values).size === values.length);
assert.notEqual(tiny.querySelectorAll("a")[0].dataset.label, tiny.querySelectorAll("a")[1].dataset.label);
for (const length of [1, 2, 7]) {
  const equal = scorePlot(document, { ...series, points: Array(length).fill({score:5,best:5}) });
  assert.doesNotMatch(equal.outerHTML, /NaN|Infinity/);
  assert.equal(equal.querySelectorAll("circle[cy='50%']").length, length);
  if (length === 1) assert.equal(equal.querySelector("circle").getAttribute("cx"), "50%");
}
for (const invalid of [{score:7,best:10},{score:"8",best:8},{score:Infinity,best:Infinity}]) {
  assert.throws(() => scorePlot(document, { ...series, points: [...series.points, invalid] }));
}
assert.throws(() => scorePlot(document, { ...series,id:"../other" }));
assert.throws(() => scorePlot(document, { ...series,points:[] }));
assert.throws(() => scorePlot(document, { ...series,direction:"sideways" }));
console.log("Verified replay geometry, point links and exact score labels from data.");
