import { execFile } from "child_process";
import { mkdtemp, rm } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import { promisify } from "util";
import * as vscode from "vscode";
import { WindowsRecorder } from "./recorder";
import { TranscriptionProvider, WhisperCppProvider } from "./transcription";

const execFileAsync = promisify(execFile);

const ZOO_FOCUS_INPUT = "zoo-code.focusInput";
const ZOO_ACCEPT_INPUT = "zoo-code.acceptInput";
const START_RECORDING = "zooCodeSpeech.startRecording";
const STOP_RECORDING = "zooCodeSpeech.stopRecording";
const AUTO_SEND_SUFFIX = /\s+please[.!?,;:]*\s+send[.!?,;:]*(?:\s+\[[^\]\r\n]*\])*$/i;
const disabledColor = new vscode.ThemeColor("disabledForeground");

let insertInProgress = false;

export function activate(context: vscode.ExtensionContext): void {
  type State = "idle" | "starting" | "recording" | "processing" | "retry";
  let state: State = "idle";
  let recorder: WindowsRecorder | undefined;
  let directory: string | undefined;
  let transcript: string | undefined;
  let disposed = false;
  const alignment = vscode.StatusBarAlignment.Right;
  // VS Code keeps same-priority items from this extension in the order they are shown.
  const priority = 100;
  const leftSeparator = vscode.window.createStatusBarItem("zooCodeSpeech.leftSeparator", alignment, priority);
  const recordButton = vscode.window.createStatusBarItem("zooCodeSpeech.record", alignment, priority);
  const stopButton = vscode.window.createStatusBarItem("zooCodeSpeech.stop", alignment, priority);
  const rightSeparator = vscode.window.createStatusBarItem("zooCodeSpeech.rightSeparator", alignment, priority);
  leftSeparator.name = "Zoo: Left Separator";
  rightSeparator.name = "Zoo: Right Separator";
  for (const separator of [leftSeparator, rightSeparator]) {
    separator.text = "|";
    separator.color = disabledColor;
    separator.accessibilityInformation = { label: "Zoo controls separator", role: "separator" };
  }
  recordButton.name = "Zoo: Start Recording";
  recordButton.text = "Zoo $(mic)";
  stopButton.name = "Zoo: Stop Recording";
  stopButton.text = "$(debug-stop)";

  function updateButtons(): void {
    recordButton.command = state === "idle" ? START_RECORDING : undefined;
    recordButton.color = state === "idle" ? undefined : disabledColor;
    recordButton.tooltip = state === "idle" ? "Start recording" : `Zoo Code Speech: ${state}`;
    stopButton.command = state === "recording" || state === "retry" ? STOP_RECORDING : undefined;
    stopButton.color = stopButton.command ? undefined : disabledColor;
    stopButton.tooltip = state === "recording" ? "Stop and transcribe" :
      state === "retry" ? "Retry transcription or insertion" : "Start recording first";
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

  function createProvider(): TranscriptionProvider {
    const config = vscode.workspace.getConfiguration("zooCodeSpeech");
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
      await createProvider().validate();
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
      );
      await recorder.start(join(directory, "recording.wav"));
      if (disposed) {
        await cleanup();
        return;
      }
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
        const provider = createProvider();
        await provider.validate();
        transcript = await provider.transcribe(join(directory, "recording.wav"), directory);
      }
      const prepared = prepareTranscript(transcript);
      if (!prepared.text) {
        throw new Error("The transcript is empty.");
      }
      if (!await insertIntoZooCodeInput(prepared.text)) {
        throw new Error("The transcript was not inserted. Click stop to retry, or run Zoo Code Speech: Discard Recording.");
      }
      if (prepared.shouldSend) {
        await sendZooCodeInput();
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

  const items = [leftSeparator, recordButton, stopButton, rightSeparator];
  context.subscriptions.push(
    ...items,
    { dispose: () => { disposed = true; recorder?.dispose(); void cleanup().catch(reportError); } },
    vscode.commands.registerCommand(START_RECORDING, startRecording),
    vscode.commands.registerCommand(STOP_RECORDING, stopRecording),
    vscode.commands.registerCommand("zooCodeSpeech.discardRecording", discardRecording),
    vscode.commands.registerCommand("zooCodeSpeech.open", () =>
      state === "idle" ? startRecording() : stopRecording(),
    ),
  );
  updateButtons();
  for (const item of items) {
    item.show();
  }
}

function prepareTranscript(transcript: string): { text: string; shouldSend: boolean } {
  const text = transcript.trim();
  const suffix = AUTO_SEND_SUFFIX.exec(text);
  if (!suffix) {
    return { text, shouldSend: false };
  }

  const message = text.slice(0, suffix.index).trimEnd();
  return message ? { text: message, shouldSend: true } : { text, shouldSend: false };
}

async function insertIntoZooCodeInput(text: string): Promise<boolean> {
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

async function sendZooCodeInput(): Promise<void> {
  try {
    const commands = await vscode.commands.getCommands(true);
    if (!commands.includes(ZOO_ACCEPT_INPUT)) {
      void vscode.window.showWarningMessage(
        "The text was inserted, but Zoo Code's send command is unavailable. Send it manually.",
      );
      return;
    }

    await vscode.commands.executeCommand(ZOO_ACCEPT_INPUT);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    void vscode.window.showWarningMessage(
      `The text was inserted, but could not be sent automatically. Send it manually. ${detail}`,
    );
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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

