const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const Module = require("node:module");
const childProcess = require("node:child_process");

test("recording retries transcription and insertion without losing or retranscribing audio", async (t) => {
  const recorderModule = require("../out/recorder");
  const transcriptionModule = require("../out/transcription");
  const originalRecorder = recorderModule.WindowsRecorder;
  const originalProvider = transcriptionModule.WhisperCppProvider;
  const originalLoad = Module._load;
  const originalExecFile = childProcess.execFile;
  let audioPath;
  let transcriptions = 0;
  let zooAvailable = false;
  let clipboard = "original clipboard";
  const errors = [];
  const commands = new Map();
  const items = [];
  const vscode = {
    ThemeColor: class {},
    StatusBarAlignment: { Right: 1 },
    window: {
      createStatusBarItem: () => {
        const item = { show() {}, dispose() {} };
        items.push(item);
        return item;
      },
      showErrorMessage: (message) => { errors.push(message); },
    },
    workspace: { getConfiguration: () => ({ get: (_key, fallback) => fallback }) },
    commands: {
      registerCommand: (name, fn) => { commands.set(name, fn); return { dispose() {} }; },
      getCommands: async () => zooAvailable ? ["zoo-code.focusInput"] : [],
      executeCommand: async () => {},
    },
    env: { clipboard: {
      readText: async () => clipboard,
      writeText: async (value) => { clipboard = value; },
    } },
  };
  recorderModule.WindowsRecorder = class {
    async start(file) { audioPath = file; }
    async stop() { await fs.writeFile(audioPath, "audio"); }
    dispose() {}
  };
  transcriptionModule.WhisperCppProvider = class {
    async validate() {}
    async transcribe(file) {
      assert.equal(await fs.readFile(file, "utf8"), "audio");
      if (++transcriptions === 1) throw new Error("temporary Whisper failure");
      return "Prepoznati tekst";
    }
  };
  Module._load = function (request, ...args) {
    return request === "vscode" ? vscode : originalLoad.call(this, request, ...args);
  };
  childProcess.execFile = (_file, _args, _options, callback) => callback(null, "", "");
  t.after(() => {
    Module._load = originalLoad;
    childProcess.execFile = originalExecFile;
    recorderModule.WindowsRecorder = originalRecorder;
    transcriptionModule.WhisperCppProvider = originalProvider;
  });
  const extension = require("../out/extension");
  const context = { extensionPath: path.resolve("."), subscriptions: [] };
  extension.activate(context);
  await commands.get("zooCodeSpeech.startRecording")();
  assert.equal(items[2].tooltip, "Stop and transcribe");
  await commands.get("zooCodeSpeech.stopRecording")();
  assert.equal(items[2].tooltip, "Retry transcription or insertion");
  assert.match(errors.join("\n"), /temporary Whisper failure/);
  await commands.get("zooCodeSpeech.stopRecording")();
  assert.equal(transcriptions, 2);
  assert.match(errors.join("\n"), /Zoo Code is unavailable/);
  zooAvailable = true;
  await commands.get("zooCodeSpeech.stopRecording")();
  assert.equal(transcriptions, 2);
  assert.equal(clipboard, "original clipboard");
  assert.equal(items[0].text, "|");
  assert.equal(items[1].tooltip, "Start recording");
  await assert.rejects(fs.access(path.dirname(audioPath)), /ENOENT/);
});
