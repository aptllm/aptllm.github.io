// Draw an ordered local replay directly from the reviewed scores. Geometry,
// reading order, point links and hit targets all use the same projection.
const assert = require("node:assert/strict");

function resultColor(outcome) {
  return outcome === "Improved" ? "#66edc0"
    : outcome === "Inconclusive" ? "#b0c9ed" : "#ffb477";
}

function scorePlot(document, item) {
  const { points, id, outcome, direction, baseline } = item;
  assert.match(id, /^[a-z0-9-]+$/);
  assert(direction === "min" || direction === "max");
  assert(Array.isArray(points) && points.length);
  const better = direction === "min" ? Math.min : Math.max;
  let best = baseline ?? points[0].score;
  assert(Number.isFinite(best));
  const values = new Set([best]);
  for (const point of points) {
    assert(Number.isFinite(point.score));
    best = better(best, point.score);
    assert.equal(point.best, best, "Inconsistent score history for " + id);
    values.add(point.score);
  }

  // Scale in the finite domain even when subtracting the endpoints overflows.
  const low = Math.min(...values), high = Math.max(...values);
  const range = high - low;
  const y = v => range === 0 ? 50 : 100 * (Number.isFinite(range)
    ? (high - v) / range
    : (high / 2 - v / 2) / (high / 2 - low / 2));
  const x = i => points.length === 1 ? 50 : 100 * i / (points.length - 1);
  const ticks = new Set([low, high]);
  for (let i = 1; i < 4 && range; i++) {
    const t = i / 4;
    ticks.add(Number.isFinite(range) ? low + range * t : low * (1 - t) + high * t);
  }
  const grid = [...ticks].sort((a,b) => a - b);
  // Avoid rounding different observations to the same accessible label.
  const compact = v => Number.isSafeInteger(v)
    ? v.toLocaleString("en-US") : String(Number(v.toPrecision(5)));
  const exact = new Set([...values].map(compact)).size !== values.size;
  const format = exact ? String : compact;
  let digits = 4;
  const tick = v => Number.isSafeInteger(v) && Math.abs(v) < 1e8
    ? String(v) : String(Number(v.toPrecision(digits)));
  while (digits < 17 && new Set(grid.map(tick)).size < grid.length) digits++;
  const accent = resultColor(outcome);
  const el = (name, attrs, text) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [k,v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const svg = el("svg", {
    class: "plot", role: "group",
    "aria-label": [item.title, points.length + (points.length === 1 ? " score" : " scores"),
      "best " + format(best) + " " + item.metric].join(" · "),
  });
  svg.style.setProperty("--step", 100 / Math.max(1, points.length - 1) + "%");

  // Let the lines stretch with the layout. Labels, circles and tap targets
  // keep their CSS sizes, including on narrow screens.
  const lines = el("svg", { viewBox:"0 0 100 100", preserveAspectRatio:"none", "aria-hidden":"true" });
  const defs = el("defs", {});
  const gradient = el("linearGradient", { id:"full-"+id, x1:0, x2:0, y1:0, y2:1 });
  gradient.append(
    el("stop", { "stop-color":accent, "stop-opacity":".34" }),
    el("stop", { offset:"100%", "stop-color":accent, "stop-opacity":".025" }),
  );
  defs.append(gradient);
  svg.append(lines, defs);
  for (const v of grid) {
    const g = el("g", {});
    const height = y(v);
    lines.append(el("path", { d:"M0 "+height+"H100", stroke:"#364953", "stroke-dasharray":"3 5" }));
    g.append(el("text", { x:0, y:height+"%", "text-anchor":"end", dx:-14, dy:4 },tick(v)));
    svg.append(g);
  }
  const curve = "M0 " + y(points[0].best) +
    points.map((p,i) => " H" + x(i) + " V" + y(p.best)).join("");
  lines.append(
    el("path", { d:curve+" V100 H0 Z", fill:"url(#full-"+id+")" }),
    el("path", {
      class:"attemptSeries", d:points.map((p,i) => (i ? "L" : "M")+x(i)+" "+y(p.score)).join(" "),
      stroke:"#9cb6d5", opacity:".45", fill:"none", "stroke-width":1.4,
    }),
    el("path", { d:curve, stroke:accent, "stroke-width":3, "stroke-linejoin":"round", fill:"none" }),
  );
  const last = points.length - 1;
  const steps = new Set([0, Math.round(last/4), Math.round(last/2), Math.round(3*last/4), last]);
  for (const i of steps) svg.append(el("text", {
    x:x(i)+"%", y:"100%", "text-anchor":"middle", dy:32,
  }, i ? "#"+i : "Baseline"));

  for (const [i,p] of points.entries()) {
    const label = [p.label || (i ? "Attempt "+i : "Baseline"), format(p.score), "Best "+format(p.best)].join(" · ");
    const link = el("a", { href:"#chart/"+id+"/"+i, "aria-label":label, "data-label":label });
    const cx = x(i)+"%", cy = y(p.score)+"%";
    link.append(
      el("rect", { x:cx, y:cy, fill:"transparent" }),
      el("circle", { cx, cy, r:4, fill:p.score === p.best ? accent : "#ffb477", stroke:"#14222c", "stroke-width":1.4 }),
      el("title", {}, label),
    );
    svg.append(link);
  }
  return svg;
}

module.exports = { scorePlot, resultColor };
