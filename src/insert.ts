import { execFile } from "child_process";
import { promisify } from "util";
import * as vscode from "vscode";

const execFileAsync = promisify(execFile);

const ZOO_FOCUS_INPUT = "zoo-code.focusInput";
// Zoo Code has no public command that inserts text into the chat input, so the text is
// put on the clipboard and a real paste shortcut is sent. The waits below give the webview
// time to take focus and to receive the paste before Enter is sent.
const FOCUS_SETTLE_MS = 250;
const PASTE_SETTLE_MS = 200;

let insertInProgress = false;

export interface ZooCodeTask {
  taskAsk?: { ask?: string; ts?: number };
  taskStatus?: string;
}

export interface ZooCodeApi {
  sendMessage?(text: string, images?: unknown[]): Promise<void>;
  approveCurrentAsk?(): Promise<void> | void;
  isReady?(): boolean;
  waitForWebviewLaunch?(timeoutMs: number): Promise<boolean>;
  on?(event: string, listener: (...args: unknown[]) => void): unknown;
  sidebarProvider?: {
    postMessageToWebview?(message: unknown): Promise<void>;
    getCurrentTask?(): ZooCodeTask | undefined;
  };
}

export async function zooCodeApi(): Promise<ZooCodeApi | undefined> {
  const extension = vscode.extensions.getExtension("zoocodeorganization.zoo-code");
  if (!extension) {
    return undefined;
  }
  const api = (await extension.activate()) as ZooCodeApi;
  return api && typeof api.sendMessage === "function" ? api : undefined;
}

export async function insertIntoZooCodeInput(text: string, send: boolean): Promise<boolean> {
  if (insertInProgress) {
    return false;
  }

  insertInProgress = true;

  try {
    const api = await zooCodeApi();
    if (api) {
      if (send && typeof api.sendMessage === "function") {
        await api.sendMessage(text);
        return true;
      }
      const provider = api.sidebarProvider;
      if (provider && typeof provider.postMessageToWebview === "function") {
        if (typeof api.waitForWebviewLaunch === "function") {
          await api.waitForWebviewLaunch(15000);
        }
        await provider.postMessageToWebview({
          type: "invoke",
          invoke: "setChatBoxMessage",
          text,
          segments: [{ text, source: "user" }],
        });
        await provider.postMessageToWebview({ type: "action", action: "focusInput" });
        return true;
      }
    }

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
      await sleep(FOCUS_SETTLE_MS);
      await sendPasteShortcut();
      if (send) {
        await sleep(PASTE_SETTLE_MS);
        await sendEnterShortcut();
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
