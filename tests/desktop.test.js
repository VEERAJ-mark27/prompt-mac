const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");

test("desktop shell exposes required application surfaces", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  for (const id of ["desktopContextMenu", "launchpad", "controlCenter", "notificationCenter"]) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  for (const app of ["Notes", "Terminal", "NEXUS AI", "System Settings", "Finder"]) {
    assert.match(html, new RegExp(`data-app="${app}"`));
  }
});

test("application logic includes persistence and safe terminal commands", () => {
  const js = fs.readFileSync(path.join(root, "app.js"), "utf8");
  assert.match(js, /localStorage/);
  assert.match(js, /nexus\.files/);
  assert.match(js, /nexus\.notes/);
  assert.match(js, /nexus\.assistant/);
  assert.match(js, /command === "clear"/);
  for (const command of ["help", "date", "time", "ls", "whoami", "echo", "neofetch"]) {
    assert.match(js, new RegExp(`case "${command}"`));
  }
});

test("window manager provides core window controls", () => {
  const js = fs.readFileSync(path.join(root, "app.js"), "utf8");
  for (const behavior of ["createWindow", "startDrag", "startResize", "minimized", "maximized", "focusWindow"]) {
    assert.match(js, new RegExp(behavior));
  }
});

test("JARVIS assistant exposes voice and island controls", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const js = fs.readFileSync(path.join(root, "app.js"), "utf8");
  assert.match(html, /id="dynamicIsland"/);
  assert.match(html, /id="islandMic"/);
  assert.match(js, /SpeechRecognition/);
  assert.match(js, /speechSynthesis/);
  assert.match(js, /nexusTools/);
  assert.match(js, /executeToolRequest/);
  assert.match(js, /id="aiApiKey"/);
  assert.match(js, /nexus\.apiKey/);
  assert.match(js, /api\.openai\.com\/v1\/responses/);
  assert.match(js, /generativelanguage\.googleapis\.com/);
  assert.match(js, /Gemini API/);
  assert.match(js, /isSending/);
  assert.match(js, /x-goog-api-key/);
  assert.match(js, /GitHub Pages cannot securely run \/api\/chat/);
  assert.match(js, /const typedKey = body\.querySelector\("#aiApiKey"\)\.value\.trim\(\)/);
  assert.match(js, /const persisted = sessionStorageSafe\.set\("nexus\.apiKey", key\)/);
  assert.match(js, /Saved for this tab — test connection/);
  assert.match(js, /const AI_MODELS = Object\.freeze/);
  assert.match(js, /if \(models\.includes\(savedModel\)\) return savedModel/);
  assert.match(js, /const defaultModel = models\[0\]/);
  assert.match(js, /getAIModel\(provider\)/);
});
