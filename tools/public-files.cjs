const assert = require("node:assert/strict");

// Inspect the complete rendered outputs together before replacing any of them.
module.exports = function publicFiles(contents) {
  const local =
    /\/Users\/|\/private\/tmp\/|private\.invalid|\blocalhost\b|\.strategy\/|\[object Object\]/i;
  const credential =
    /gh[pousr]_|github_pat_|-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY|(?:AKIA|ASIA)[A-Z0-9]{16}|authorization:\s*(?:bearer|basic)\s+\S{15,}/i;
  for (const [path, text] of Object.entries(contents)) {
    assert.equal(typeof text, "string");
    assert(
      !local.test(text) && !credential.test(text),
      "Review the public output for " + path,
    );
  }
};
