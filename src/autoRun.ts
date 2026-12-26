import * as vscode from "vscode";
import { ZooCodeApi, zooCodeApi } from "./insert";

let autoRunCount = 0;
let lastHandledAskTs: number | undefined;
let approving = false;
let listenerAttached = false;
let changeListener: (() => void) | undefined;

// Auto Run lives in memory only, so it starts at 0 after every restart.
export function autoRunEnabled(): boolean {
  return vscode.workspace.getConfiguration("zooCodeSpeech").get<boolean>("autoRunEnabled", false);
}

export function getAutoRunCount(): number {
  return autoRunCount;
}

export function incrementAutoRunCount(): void {
  autoRunCount += 1;
  notifyChange();
}

export function clearAutoRunCount(): void {
  autoRunCount = 0;
  notifyChange();
}

export function onAutoRunChanged(listener: () => void): void {
  changeListener = listener;
}

export async function startAutoRun(): Promise<void> {
  const api = await zooCodeApi();
  if (!api?.on || listenerAttached) {
    return;
  }
  listenerAttached = true;
  api.on("taskInteractive", () => {
    void handleInteractive(api);
  });
}

async function handleInteractive(api: ZooCodeApi): Promise<void> {
  if (approving || !autoRunEnabled() || autoRunCount <= 0) {
    return;
  }
  const pending = api.sidebarProvider?.getCurrentTask?.()?.taskAsk;
  if (pending?.ask !== "command") {
    return;
  }
  if (pending.ts !== undefined && pending.ts === lastHandledAskTs) {
    return;
  }
  lastHandledAskTs = pending.ts;
  approving = true;
  // Spend one credit before approving so a second event for the same prompt cannot use another.
  autoRunCount -= 1;
  notifyChange();
  try {
    await api.approveCurrentAsk?.();
  } catch (error) {
    autoRunCount += 1;
    notifyChange();
    const detail = error instanceof Error ? error.message : String(error);
    void vscode.window.showErrorMessage(`Zoo Code Speech: auto run failed. ${detail}`);
  } finally {
    approving = false;
  }
}

function notifyChange(): void {
  changeListener?.();
}
