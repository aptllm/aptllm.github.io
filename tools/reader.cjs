const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");

// Keep the downloadable file self-contained. Author the HTML in place and
// regenerate the content policy after editing its single script or style.
module.exports = function sealReader(html) {
  const end = html.indexOf("</head>");
  const policy =
    /<meta\s+http-equiv="Content-Security-Policy"\s+content="[^"]*"\s*\/?>/;
  assert(end > 0 && policy.test(html.slice(0, end)));
  const hash = (tag) => {
    const blocks = Array.from(
      html.matchAll(new RegExp("<" + tag + ">([\\s\\S]*?)</" + tag + ">", "g")),
    );
    assert.equal(blocks.length, 1);
    assert(blocks[0].index > html.search(policy));
    return (
      "'sha256-" +
      createHash("sha256")
        .update(blocks[0][1].replace(/\r\n?/g, "\n"))
        .digest("base64") +
      "'"
    );
  };
  const rules = [
    "default-src 'none'",
    "connect-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "object-src 'none'",
    "worker-src 'none'",
    "style-src " + hash("style"),
    "script-src " + hash("script"),
  ];
  return html.replace(
    policy,
    '<meta http-equiv="Content-Security-Policy" content="' +
      rules.join("; ") +
      '">',
  );
};
