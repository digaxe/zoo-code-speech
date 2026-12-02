import { execFile } from "child_process";
import { mkdtemp, rm } from "fs/promises";
import { tmpdir } from "os";
import { basename, join } from "path";
import { promisify } from "util";
import * as vscode from "vscode";
import { WindowsRecorder } from "./recorder";
import { GroqProvider, TranscriptionProvider, WhisperCppProvider } from "./transcription";

const execFileAsync = promisify(execFile);

const ZOO_FOCUS_INPUT = "zoo-code.focusInput";
const START_RECORDING = "zooCodeSpeech.startRecording";
const STOP_RECORDING = "zooCodeSpeech.stopRecording";
const SEND_RECORDING = "zooCodeSpeech.sendRecording";
const DISCARD_RECORDING = "zooCodeSpeech.discardRecording";
const OPEN_SETTINGS = "zooCodeSpeech.openSettings";
const SET_GROQ_API_KEY = "zooCodeSpeech.setGroqApiKey";
const RESTORE_LAST_TRANSCRIPT = "zooCodeSpeech.restoreLastTranscript";
const GROQ_API_KEY_SECRET = "zooCodeSpeech.groqApiKey";
const disabledColor = new vscode.ThemeColor("disabledForeground");
// Smoothed levels below QUIET_LEVEL show the plain mic icon. Levels from QUIET_LEVEL to FULL_LEVEL
// brighten the icon step by step, and anything above FULL_LEVEL is fully bright.
const QUIET_LEVEL = 0.2;
const FULL_LEVEL = 0.8;
// Envelope follower time constants: rise fast so speech shows at once, fall slowly so the icon does not blink between words.
const LEVEL_ATTACK_MS = 60;
const LEVEL_RELEASE_MS = 350;

type State = "idle" | "starting" | "recording" | "processing" | "retry";

// RGB endpoints for the icon, dim to bright. Light themes need darker endpoints to stay readable.
const DARK_THEME_MIC_RANGE: [number[], number[]] = [[0x6b, 0x6b, 0x6b], [0xff, 0xff, 0xff]];
const LIGHT_THEME_MIC_RANGE: [number[], number[]] = [[0xa6, 0xa6, 0xa6], [0x1e, 0x1e, 0x1e]];

const STATE_STATUS: Record<State, string> = {
  idle: "$(check) Ready",
  starting: "$(loading~spin) Starting microphone",
  recording: "$(record) Recording",
  processing: "$(loading~spin) Transcribing",
  retry: "$(warning) Transcription or insertion failed",
};

let insertInProgress = false;

export function activate(context: vscode.ExtensionContext): void {
  let state: State = "idle";
  let recorder: WindowsRecorder | undefined;
  let directory: string | undefined;
  let transcript: string | undefined;
  let lastValidTranscript: string | undefined;
  let disposed = false;
  let micLevelValue = 0;
  let micLevelAt = 0;
  const alignment = vscode.StatusBarAlignment.Right;
  // VS Code keeps same-priority items from this extension in the order they are shown.
  const priority = 100;
  const leftSeparator = vscode.window.createStatusBarItem("zooCodeSpeech.leftSeparator", alignment, priority);
  const micItem = vscode.window.createStatusBarItem("zooCodeSpeech.micLevel", alignment, priority);
  const recordButton = vscode.window.createStatusBarItem("zooCodeSpeech.record", alignment, priority);
  const stopButton = vscode.window.createStatusBarItem("zooCodeSpeech.stop", alignment, priority);
  const sendButton = vscode.window.createStatusBarItem("zooCodeSpeech.send", alignment, priority);
  const rightSeparator = vscode.window.createStatusBarItem("zooCodeSpeech.rightSeparator", alignment, priority);
  leftSeparator.name = "Zoo: Left Separator";
  rightSeparator.name = "Zoo: Right Separator";
  for (const separator of [leftSeparator, rightSeparator]) {
    separator.text = "|";
    separator.color = disabledColor;
    separator.accessibilityInformation = { label: "Zoo controls separator", role: "separator" };
  }
  micItem.name = "Zoo: Microphone Level";
  micItem.accessibilityInformation = { label: "Microphone input level" };
  recordButton.name = "Zoo: Start Recording";
  recordButton.text = "Zoo";
  stopButton.name = "Zoo: Stop Recording";
  stopButton.text = "$(debug-stop)";
  sendButton.name = "Zoo: Send Recording";
  sendButton.text = "$(arrow-up)";

  function updateButtons(): void {
    recordButton.command = state === "idle" ? START_RECORDING : undefined;
    updateMicIndicator();
    recordButton.tooltip = buildPanel(state, lastValidTranscript);
    stopButton.command = state === "recording" || state === "retry" ? STOP_RECORDING : undefined;
    stopButton.color = stopButton.command ? undefined : disabledColor;
    stopButton.tooltip = state === "recording" ? "Stop and transcribe" :
      state === "retry" ? "Retry transcription or insertion" : "Start recording first";
    sendButton.command = state === "recording" || state === "retry" ? SEND_RECORDING : undefined;
    sendButton.color = sendButton.command ? undefined : disabledColor;
    sendButton.tooltip = state === "recording" ? "Transcribe and send" :
      state === "retry" ? "Retry transcription or insertion and send" : "Start recording first";
  }

  function updateMicIndicator(): void {
    if (state === "recording" && levelMeterEnabled()) {
      micItem.text = micLevelValue < QUIET_LEVEL ? "$(mic)" : "$(mic-filled)";
      micItem.color = micLevelColor(micLevelValue);
    } else {
      micItem.text = "$(mic)";
      micItem.color = state === "idle" ? undefined : disabledColor;
    }
  }

  function updateMicLevel(level: number): void {
    const now = Date.now();
    const elapsed = now - micLevelAt;
    micLevelAt = now;
    const timeConstant = level > micLevelValue ? LEVEL_ATTACK_MS : LEVEL_RELEASE_MS;
    micLevelValue += (level - micLevelValue) * (1 - Math.exp(-elapsed / timeConstant));
    updateMicIndicator();
  }

  async function cleanup(): Promise<void> {
    recorder?.dispose();
    recorder = undefined;
    const path = directory;
    directory = undefined;
    transcript = undefined;
    if (path) {
      try {
        await rm(path, { recursive: true, force: true });
      } catch (error) {
        throw new Error(`Could not remove temporary recording at ${path}: ${String(error)}`);
      }
    }
  }

  function reportError(error: unknown): void {
    const detail = error instanceof Error ? error.message : String(error);
    void vscode.window.showErrorMessage(`Zoo Code Speech: ${detail}`);
  }

  async function createProvider(): Promise<TranscriptionProvider> {
    const config = vscode.workspace.getConfiguration("zooCodeSpeech");
    if (config.get<string>("provider", "whisperCpp") === "groq") {
      return new GroqProvider(
        (await context.secrets.get(GROQ_API_KEY_SECRET)) ?? "",
        config.get<string>("groqModel", "whisper-large-v3-turbo"),
        config.get<string>("language", "auto"),
      );
    }
    return new WhisperCppProvider(
      config.get<string>("whisperExecutable", "whisper-cli.exe"),
      config.get<string>("whisperModel", ""),
      config.get<string>("language", "auto"),
    );
  }

  async function startRecording(): Promise<void> {
    if (state !== "idle") {
      return;
    }
    state = "starting";
    updateButtons();
    try {
      await (await createProvider()).validate();
      directory = await mkdtemp(join(tmpdir(), "zoo-code-speech-"));
      recorder = new WindowsRecorder(
        context.extensionPath,
        (detail) => {
          if (state === "recording") {
            state = "processing";
            updateButtons();
            void cleanup().catch(reportError).finally(() => {
              state = "idle";
              updateButtons();
              reportError(`Recording stopped unexpectedly: ${detail}`);
            });
          }
        },
        () => {
          if (state === "recording") {
            void stopRecording();
          }
        },
        (level) => {
          if (state === "recording" && levelMeterEnabled()) {
            updateMicLevel(level);
          }
        },
        silenceTimeoutSeconds(),
      );
      await recorder.start(join(directory, "recording.wav"));
      if (disposed) {
        await cleanup();
        return;
      }
      micLevelValue = 0;
      micLevelAt = 0;
      state = "recording";
    } catch (error) {
      try {
        await cleanup();
      } catch (cleanupError) {
        reportError(cleanupError);
      }
      state = "idle";
      reportError(error);
    }
    updateButtons();
  }

  async function stopRecording(): Promise<void> {
    await finishRecording(false);
  }

  async function sendRecording(): Promise<void> {
    await finishRecording(true);
  }

  async function finishRecording(send: boolean): Promise<void> {
    if (state !== "recording" && state !== "retry") {
      return;
    }
    const wasRecording = state === "recording";
    state = "processing";
    updateButtons();
    try {
      if (wasRecording) {
        await recorder!.stop();
        recorder = undefined;
      }
      if (!directory) {
        throw new Error("Recording session is unavailable.");
      }
      if (!transcript) {
        const provider = await createProvider();
        await provider.validate();
        transcript = await provider.transcribe(join(directory, "recording.wav"), directory);
        lastValidTranscript = transcript;
      }
      const text = transcript.trim();
      if (!text) {
        throw new Error("The transcript is empty.");
      }
      if (!await insertIntoZooCodeInput(text, send)) {
        throw new Error("The transcript was not inserted. Click stop or send to retry, or run Zoo Code Speech: Discard Recording.");
      }
      state = "idle";
      try {
        await cleanup();
      } catch (error) {
        reportError(error);
      }
    } catch (error) {
      if (wasRecording && recorder) {
        try {
          await cleanup();
        } catch (cleanupError) {
          reportError(cleanupError);
        }
        state = "idle";
      } else {
        state = "retry";
      }
      reportError(error);
    } finally {
      updateButtons();
    }
  }

  async function discardRecording(): Promise<void> {
    if (state !== "retry") {
      return;
    }
    state = "processing";
    updateButtons();
    try {
      await cleanup();
      state = "idle";
    } catch (error) {
      state = "retry";
      reportError(error);
    }
    updateButtons();
  }

  async function restoreLastTranscript(): Promise<void> {
    if (state !== "idle" || !lastValidTranscript) {
      return;
    }
    await insertIntoZooCodeInput(lastValidTranscript, false);
  }

  const items = [leftSeparator, micItem, recordButton, stopButton, sendButton, rightSeparator];
  context.subscriptions.push(
    ...items,
    { dispose: () => { disposed = true; recorder?.dispose(); void cleanup().catch(reportError); } },
    vscode.commands.registerCommand(START_RECORDING, startRecording),
    vscode.commands.registerCommand(STOP_RECORDING, stopRecording),
    vscode.commands.registerCommand(SEND_RECORDING, sendRecording),
    vscode.commands.registerCommand(DISCARD_RECORDING, discardRecording),
    vscode.commands.registerCommand(RESTORE_LAST_TRANSCRIPT, restoreLastTranscript),
    vscode.commands.registerCommand(OPEN_SETTINGS, () =>
      vscode.commands.executeCommand("workbench.action.openSettings", "zooCodeSpeech"),
    ),
    vscode.commands.registerCommand(SET_GROQ_API_KEY, async () => {
      const key = await vscode.window.showInputBox({
        prompt: "Groq API key (stored in VS Code secret storage)",
        password: true,
        ignoreFocusOut: true,
      });
      if (key?.trim()) {
        await context.secrets.store(GROQ_API_KEY_SECRET, key.trim());
        void vscode.window.showInformationMessage("Zoo Code Speech: Groq API key saved.");
      }
    }),
    vscode.commands.registerCommand("zooCodeSpeech.open", () =>
      state === "idle" ? startRecording() : stopRecording(),
    ),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration("zooCodeSpeech")) {
        updateButtons();
      }
    }),
  );
  updateButtons();
  for (const item of items) {
    item.show();
  }
}

function levelMeterEnabled(): boolean {
  return vscode.workspace.getConfiguration("zooCodeSpeech").get<boolean>("showLevelMeter", true);
}

function silenceTimeoutSeconds(): number {
  const config = vscode.workspace.getConfiguration("zooCodeSpeech");
  if (!config.get<boolean>("autoStopEnabled", false)) {
    return 0;
  }
  const value = config.get<number>("silenceTimeoutSeconds", 5);
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 5;
  }
  return Math.max(1, Math.min(600, Math.trunc(value)));
}

function micLevelColor(level: number): string {
  const kind = vscode.window.activeColorTheme.kind;
  const isLight = kind === vscode.ColorThemeKind.Light || kind === vscode.ColorThemeKind.HighContrastLight;
  const [dim, bright] = isLight ? LIGHT_THEME_MIC_RANGE : DARK_THEME_MIC_RANGE;
  const t = Math.min(1, Math.max(0, (level - QUIET_LEVEL) / (FULL_LEVEL - QUIET_LEVEL)));
  const channels = dim.map((from, i) => Math.round(from + (bright[i] - from) * t));
  return `#${channels.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

function buildPanel(state: State, lastValidTranscript: string | undefined): vscode.MarkdownString {
  const config = vscode.workspace.getConfiguration("zooCodeSpeech");
  const usesGroq = config.get<string>("provider", "whisperCpp") === "groq";
  const executable = config.get<string>("whisperExecutable", "whisper-cli.exe").trim();
  const model = usesGroq
    ? config.get<string>("groqModel", "whisper-large-v3-turbo").trim()
    : config.get<string>("whisperModel", "").trim();
  const language = config.get<string>("language", "auto").trim() || "auto";

  const actions: string[] = [];
  if (state === "idle") {
    actions.push(`[$(mic) Start recording](command:${START_RECORDING})`);
    if (lastValidTranscript) {
      actions.push(`[$(history) Restore last transcript](command:${RESTORE_LAST_TRANSCRIPT})`);
    }
  } else if (state === "recording") {
    actions.push(`[$(debug-stop) Finish and insert](command:${STOP_RECORDING})`);
    actions.push(`[$(arrow-up) Finish and send](command:${SEND_RECORDING})`);
  } else if (state === "retry") {
    actions.push(`[$(refresh) Retry](command:${STOP_RECORDING})`);
    actions.push(`[$(arrow-up) Retry and send](command:${SEND_RECORDING})`);
    actions.push(`[$(trash) Discard recording](command:${DISCARD_RECORDING})`);
  }
  actions.push(`[$(gear) Open settings](command:${OPEN_SETTINGS})`);

  const panel = new vscode.MarkdownString("", true);
  panel.isTrusted = { enabledCommands: [START_RECORDING, STOP_RECORDING, SEND_RECORDING, DISCARD_RECORDING, OPEN_SETTINGS, RESTORE_LAST_TRANSCRIPT] };
  panel.supportThemeIcons = true;
  panel.appendMarkdown(`### $(mic) Zoo Code Speech\n\n`);
  panel.appendMarkdown(`**Status:** ${STATE_STATUS[state]}\n\n`);
  panel.appendMarkdown(`---\n\n`);
  panel.appendMarkdown(`**Provider:** ${usesGroq ? "Groq (cloud)" : "Whisper.cpp (local)"}\n\n`);
  if (usesGroq) {
    panel.appendMarkdown(`**Model:** ${model ? `\`${model}\`` : "_not set_"}\n\n`);
  } else {
    panel.appendMarkdown(`**Model:** ${model ? `\`${basename(model)}\`` : "_not set_"}\n\n`);
    panel.appendMarkdown(`**Executable:** \`${executable ? basename(executable) : "_not set_"}\`\n\n`);
  }
  panel.appendMarkdown(`**Language:** \`${language}\`\n\n`);
  panel.appendMarkdown(`---\n\n`);
  panel.appendMarkdown(actions.map((action) => `- ${action}`).join("\n"));
  return panel;
}

async function insertIntoZooCodeInput(text: string, send: boolean): Promise<boolean> {
  if (insertInProgress) {
    return false;
  }

  insertInProgress = true;

  try {
    const commands = await vscode.commands.getCommands(true);
    if (!commands.includes(ZOO_FOCUS_INPUT)) {
      void vscode.window.showErrorMessage(
        "Zoo Code is unavailable. Install and open Zoo Code, then focus the chat input.",
      );
      return false;
    }

    const previousClipboard = await vscode.env.clipboard.readText();
    await vscode.env.clipboard.writeText(text);

    try {
      await vscode.commands.executeCommand(ZOO_FOCUS_INPUT);
      await sleep(350);
      await sendPasteShortcut();
      await sleep(400);
      if (send) {
        await sendEnterShortcut();
        await sleep(400);
      }
    } finally {
      const currentClipboard = await vscode.env.clipboard.readText();
      if (currentClipboard === text) {
        await vscode.env.clipboard.writeText(previousClipboard);
      }
    }
    return true;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    void vscode.window.showErrorMessage(`Could not insert text into the Zoo Code input. ${detail}`);
    return false;
  } finally {
    insertInProgress = false;
  }
}

async function sendPasteShortcut(): Promise<void> {
  if (process.platform === "win32") {
    await execFileAsync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-STA",
        "-Command",
        "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('^v')",
      ],
      { windowsHide: true },
    );
    return;
  }

  if (process.platform === "darwin") {
    await execFileAsync("osascript", [
      "-e",
      'tell application "System Events" to keystroke "v" using command down',
    ]);
    return;
  }

  await execFileAsync("xdotool", ["key", "--clearmodifiers", "ctrl+v"]);
}

async function sendEnterShortcut(): Promise<void> {
  if (process.platform === "win32") {
    await execFileAsync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-STA",
        "-Command",
        "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')",
      ],
      { windowsHide: true },
    );
    return;
  }

  if (process.platform === "darwin") {
    await execFileAsync("osascript", [
      "-e",
      'tell application "System Events" to keystroke return',
    ]);
    return;
  }

  await execFileAsync("xdotool", ["key", "--clearmodifiers", "Return"]);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

