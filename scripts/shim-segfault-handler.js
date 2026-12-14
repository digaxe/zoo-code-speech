// Replaces the segfault-handler entry point with a no-op.
//
// naudiodon requires segfault-handler to register a crash handler. The real
// segfault-handler is a NAN addon that is ABI-bound to the Node version it was
// built against, so it would fail to load inside the VS Code (Electron)
// extension host. The extension host does not need a crash handler, so this
// shim keeps naudiodon loadable everywhere.
const fs = require("fs");
const path = require("path");

const target = path.join(__dirname, "..", "node_modules", "segfault-handler", "index.js");
const shim = [
  "// Auto-generated shim. See scripts/shim-segfault-handler.js.",
  "module.exports = { registerHandler: function () {} };",
  "",
].join("\n");

try {
  fs.writeFileSync(target, shim);
  console.log("Shimmed segfault-handler for the VS Code extension host.");
} catch (error) {
  console.error("Could not shim segfault-handler:", error.message);
  process.exitCode = 1;
}
