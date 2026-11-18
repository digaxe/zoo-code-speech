const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { WhisperCppProvider } = require("../out/transcription");

test("Whisper provider passes paths safely and reads the text output", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "zoo-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const model = path.join(dir, "model with spaces.bin");
  await fs.writeFile(model, "model");
  const audio = path.join(dir, "recording.wav");
  const calls = [];
  const provider = new WhisperCppProvider("whisper-cli.exe", model, "bs", async (file, args) => {
    calls.push({ file, args });
    await fs.writeFile(path.join(dir, "transcript.txt"), "  Zdravo svijete.  \n");
  });
  await provider.validate();
  assert.equal(await provider.transcribe(audio, dir), "Zdravo svijete.");
  assert.deepEqual(calls, [{
    file: "whisper-cli.exe",
    args: ["-m", model, "-f", audio, "-l", "bs", "-otxt", "-of", path.join(dir, "transcript")],
  }]);
});

test("Whisper rejects missing models, empty transcripts and stale output", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "zoo-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const model = path.join(dir, "model.bin");
  const provider = new WhisperCppProvider("whisper", model, "auto", async () => {});
  await assert.rejects(provider.validate(), /Cannot read the Whisper model/);
  await fs.writeFile(model, "model");
  await provider.validate();
  await fs.writeFile(path.join(dir, "transcript.txt"), "stale text");
  await assert.rejects(provider.transcribe("audio.wav", dir), /ENOENT/);
  const empty = new WhisperCppProvider("whisper", model, "auto", async () => {
    await fs.writeFile(path.join(dir, "transcript.txt"), " \n");
  });
  await assert.rejects(empty.transcribe("audio.wav", dir), /empty transcript/);
});
