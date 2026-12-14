import { createWriteStream } from "fs";
import { chmod, mkdir, rename, stat } from "fs/promises";
import { join } from "path";
import * as vscode from "vscode";

const WHISPER_MODEL_URL = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin";
const WHISPER_MODEL_NAME = "ggml-small.bin";
// GitHub repo that hosts the prebuilt whisper binaries produced by
// .github/workflows/build-whisper.yml. The repo must be public so the
// extension can download the binaries. WHISPER_RELEASE_TAG must be the tag
// whose release contains every binary named in whisperBinaryName().
const WHISPER_RELEASE_REPO = "digaxe/zoo-code-speech";
const WHISPER_RELEASE_TAG = "whisper-v0.0.4";

export function whisperModelDirectory(context: vscode.ExtensionContext): string {
  return join(context.globalStorageUri.fsPath, "whisper");
}

export function whisperBinaryDirectory(context: vscode.ExtensionContext): string {
  return join(whisperModelDirectory(context), "bin");
}

export function defaultWhisperModelPath(context: vscode.ExtensionContext): string {
  return join(whisperModelDirectory(context), WHISPER_MODEL_NAME);
}

export function defaultWhisperBinaryPath(context: vscode.ExtensionContext): string {
  return join(whisperBinaryDirectory(context), whisperBinaryName() ?? "whisper-cli");
}

export function whisperBinaryName(): string | undefined {
  if (process.platform === "darwin") {
    return process.arch === "arm64" ? "whisper-cli-darwin-arm64" : "whisper-cli-darwin-x64";
  }
  if (process.platform === "win32" && process.arch === "x64") {
    return "whisper-cli-win32-x64.exe";
  }
  if (process.platform === "linux" && process.arch === "x64") {
    return "whisper-cli-linux-x64";
  }
  return undefined;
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
  await downloadToFile(WHISPER_MODEL_URL, target, "model", progress, token);
  return target;
}

export async function downloadWhisperBinary(
  context: vscode.ExtensionContext,
  progress: vscode.Progress<{ message?: string; increment?: number }>,
  token: vscode.CancellationToken,
): Promise<string | undefined> {
  const name = whisperBinaryName();
  if (!name) {
    return undefined;
  }
  const target = defaultWhisperBinaryPath(context);
  if (await isFile(target)) {
    // A binary downloaded by an older version may exist without the execute
    // bit; repair it instead of skipping.
    await chmod(target, 0o755);
    return target;
  }
  await mkdir(whisperBinaryDirectory(context), { recursive: true });
  const url = `https://github.com/${WHISPER_RELEASE_REPO}/releases/download/${WHISPER_RELEASE_TAG}/${name}`;
  await downloadToFile(url, target, "engine", progress, token);
  await chmod(target, 0o755);
  return target;
}

export function registerWhisperSetup(context: vscode.ExtensionContext): vscode.Disposable {
  return vscode.commands.registerCommand("zooCodeSpeech.downloadWhisper", async () => {
    try {
      const result = await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: "Zoo Code Speech: downloading whisper",
          cancellable: true,
        },
        async (progress, token) => {
          const model = await downloadWhisperModel(context, progress, token);
          const binary = await downloadWhisperBinary(context, progress, token);
          return { model, binary };
        },
      );
      const config = vscode.workspace.getConfiguration("zooCodeSpeech");
      await config.update("whisperModel", result.model, vscode.ConfigurationTarget.Global);
      if (result.binary) {
        await config.update("whisperExecutable", result.binary, vscode.ConfigurationTarget.Global);
      }
      const parts = result.binary ? "model and engine" : "model";
      void vscode.window.showInformationMessage(`Zoo Code Speech: whisper ${parts} saved.`);
    } catch (error) {
      if (error instanceof vscode.CancellationError) {
        return;
      }
      void vscode.window.showErrorMessage(`Zoo Code Speech: ${error instanceof Error ? error.message : String(error)}`);
    }
  });
}

async function downloadToFile(
  url: string,
  target: string,
  label: string,
  progress: vscode.Progress<{ message?: string; increment?: number }>,
  token: vscode.CancellationToken,
): Promise<void> {
  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok) {
    if (response.status === 404) {
      throw new Error(
        `Whisper ${label} download not found (HTTP 404). Make sure the repository is public and the build has run.`,
      );
    }
    throw new Error(`Whisper ${label} download failed (HTTP ${response.status}).`);
  }
  const body = response.body;
  if (!body) {
    throw new Error(`The whisper ${label} download stream is empty.`);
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
        progress.report({ message: `${label} ${percent}% (${formatMegabytes(received)} of ${formatMegabytes(total)})` });
      } else {
        progress.report({ message: `${label} ${formatMegabytes(received)} downloaded` });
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
  } catch (error) {
    file.destroy();
    throw error;
  }
}

function formatMegabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
