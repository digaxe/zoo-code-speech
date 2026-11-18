import { execFile } from "child_process";
import { promisify } from "util";
import * as vscode from "vscode";

const execFileAsync = promisify(execFile);

const INSERT_TEXT = "What day is it today?";
const ZOO_FOCUS_INPUT = "zoo-code.focusInput";
const LISTEN_LABEL = "$(mic) Zoo Listen";
const RECORD_LABEL = "$(mic) Zoo Record";

let insertInProgress = false;
let isRecording = false;

export function activate(context: vscode.ExtensionContext): void {
  const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBarItem.name = "Zoo Code Speech";
  updateStatusBarItem(statusBarItem);
  statusBarItem.command = "zooCodeSpeech.open";
  statusBarItem.show();

  const openCommand = vscode.commands.registerCommand("zooCodeSpeech.open", async () => {
    if (!isRecording) {
      isRecording = true;
      updateStatusBarItem(statusBarItem);
      return;
    }

    if (await insertIntoZooCodeInput()) {
      isRecording = false;
      updateStatusBarItem(statusBarItem);
    }
  });

  context.subscriptions.push(statusBarItem, openCommand);
}

function updateStatusBarItem(statusBarItem: vscode.StatusBarItem): void {
  statusBarItem.text = isRecording ? RECORD_LABEL : LISTEN_LABEL;
  statusBarItem.tooltip = isRecording
    ? "Click to insert the text into Zoo Code"
    : "Click to switch to Zoo Record";
}

async function insertIntoZooCodeInput(): Promise<boolean> {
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
    await vscode.env.clipboard.writeText(INSERT_TEXT);

    try {
      await vscode.commands.executeCommand(ZOO_FOCUS_INPUT);
      await sleep(350);
      await sendPasteShortcut();
      await sleep(400);
    } finally {
      const currentClipboard = await vscode.env.clipboard.readText();
      if (currentClipboard === INSERT_TEXT) {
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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

