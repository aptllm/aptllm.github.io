const assert = require("node:assert/strict");
const fs = require("node:fs");
const { JSDOM } = require("jsdom");
const { createHash } = require("node:crypto");
module.exports = function verifyLinks(read) {
  for (const route of ["", "teams", "agents", "review"]) {
    const folder = route ? route + "/" : "";
    const { window } = new JSDOM(read(folder + "index.html"));
    try {
      const { document: d } = window;
      const one = (s) => {
        const all = d.head.querySelectorAll(s);
        assert.equal(all.length, 1, folder + " needs one " + s);
        return all[0];
      };
      const meta = (k) =>
        one(
          k.startsWith("og:")
            ? 'meta[property="' + k + '"]'
            : 'meta[name="' + k + '"]',
        ).content;
      const url = "https://aptllm.com/" + folder;
      assert.equal(one("link[rel=canonical]").getAttribute("href"), url);
      assert.equal(meta("og:url"), url);
      assert.equal(meta("og:type"), "website");
      assert.equal(meta("og:site_name"), "AptLLM");
      const file = "share/" + (route || "home") + ".png";
      const png = fs.readFileSync(file);
      assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
      assert.equal(png.readUInt32BE(16), 1200);
      assert.equal(png.readUInt32BE(20), 630);
      assert(png.length < 300000);
      const hash = createHash("sha256").update(png).digest("hex").slice(0, 12);
      assert.equal(
        meta("og:image"),
        "https://aptllm.com/" + file + "?v=" + hash,
      );
      assert.equal(meta("og:image:width"), "1200");
      assert.equal(meta("og:image:height"), "630");
      assert.equal(meta("og:image:type"), "image/png");
      assert.equal(meta("og:title"), d.title);
      assert.equal(meta("og:description"), meta("description"));
      assert.equal(meta("twitter:card"), "summary_large_image");
      for (const kind of ["title", "description", "image", "image:alt"]) {
        assert.equal(meta("twitter:" + kind), meta("og:" + kind));
      }
      const alt = meta("og:image:alt");
      assert(alt.length > 24 && alt.length <= 220);
      if (!route) assert.match(alt, /39\.56%.*heap bytes requested/);
      if (route === "review") assert.match(alt, /2\.74%.*0\.51%/);
      for (const tag of d.head.querySelectorAll(
        "meta[property],meta[name^=twitter]",
      )) {
        assert(!/app\.aptllm|github\.com|[a-f0-9]{40}|#/.test(tag.content));
      }
    } finally {
      window.close();
    }
  }
  console.log(
    "Verified all four canonical URLs, share descriptions, PNG dimensions and image versions.",
  );
};
