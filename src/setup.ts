import { createWriteStream } from "fs";
import { mkdir, rename, stat } from "fs/promises";
import { join } from "path";
import * as vscode from "vscode";

const WHISPER_MODEL_URL = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin";
const WHISPER_MODEL_NAME = "ggml-small.bin";

export function whisperModelDirectory(context: vscode.ExtensionContext): string {
  return join(context.globalStorageUri.fsPath, "whisper");
}

export function defaultWhisperModelPath(context: vscode.ExtensionContext): string {
  return join(whisperModelDirectory(context), WHISPER_MODEL_NAME);
}

export async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

export async function downloadWhisperModel(
  context: vscode.ExtensionContext,
  progress: vscode.Progress<{ message?: string; increment?: number }>,
  token: vscode.CancellationToken,
): Promise<string> {
  const target = defaultWhisperModelPath(context);
  if (await isFile(target)) {
    return target;
  }
  await mkdir(whisperModelDirectory(context), { recursive: true });

  const response = await fetch(WHISPER_MODEL_URL, { redirect: "follow" });
  if (!response.ok) {
    throw new Error(`Whisper model download failed (HTTP ${response.status}).`);
  }
  const body = response.body;
  if (!body) {
    throw new Error("The whisper model download stream is empty.");
  }
  const total = Number(response.headers.get("content-length") ?? 0);

  const partial = `${target}.part`;
  const file = createWriteStream(partial);
  let received = 0;
  try {
    for await (const value of body) {
      if (token.isCancellationRequested) {
        throw new vscode.CancellationError();
      }
      const chunk = Buffer.from(value);
      received += chunk.length;
      if (total > 0) {
        const percent = Math.round((received / total) * 100);
        progress.report({ message: `${percent}% (${formatMegabytes(received)} of ${formatMegabytes(total)})` });
      } else {
        progress.report({ message: `${formatMegabytes(received)} downloaded` });
      }
      if (!file.write(chunk)) {
        await new Promise<void>((resolve) => file.once("drain", () => resolve()));
      }
    }
    await new Promise<void>((resolve, reject) => {
      file.once("error", reject);
      file.end(() => resolve());
    });
    await rename(partial, target);
    return target;
  } catch (error) {
    file.destroy();
    throw error;
  }
}

export function registerWhisperSetup(context: vscode.ExtensionContext): vscode.Disposable {
  return vscode.commands.registerCommand("zooCodeSpeech.downloadWhisperModel", async () => {
    try {
      const path = await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: "Zoo Code Speech: downloading whisper model",
          cancellable: true,
        },
        (progress, token) => downloadWhisperModel(context, progress, token),
      );
      await vscode.workspace
        .getConfiguration("zooCodeSpeech")
        .update("whisperModel", path, vscode.ConfigurationTarget.Global);
      void vscode.window.showInformationMessage(`Zoo Code Speech: whisper model saved to ${path}`);
    } catch (error) {
      if (error instanceof vscode.CancellationError) {
        return;
      }
      void vscode.window.showErrorMessage(`Zoo Code Speech: ${error instanceof Error ? error.message : String(error)}`);
    }
  });
}

function formatMegabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
