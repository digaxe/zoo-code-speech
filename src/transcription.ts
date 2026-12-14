import { execFile } from "child_process";
import { access, readFile, rm, stat } from "fs/promises";
import { constants } from "fs";
import { join } from "path";
import { promisify } from "util";

export interface TranscriptionProvider {
  validate(): Promise<void>;
  transcribe(audioPath: string, workingDirectory: string): Promise<string>;
}

type RunCommand = (file: string, args: string[]) => Promise<unknown>;

export class WhisperCppProvider implements TranscriptionProvider {
  constructor(
    private readonly executable: string,
    private readonly model: string,
    private readonly language: string,
    private readonly run: RunCommand = promisify(execFile),
  ) {}

  async validate(): Promise<void> {
    if (!this.executable.trim()) {
      throw new Error("Set Zoo Code Speech: Whisper Executable in Settings.");
    }
    if (!this.model.trim()) {
      throw new Error(
        "Set Zoo Code Speech: Whisper Model to a GGML model, or run Zoo Code Speech: Download whisper model.",
      );
    }
    if (looksLikePath(this.executable)) {
      try {
        await access(this.executable, constants.X_OK);
      } catch {
        throw new Error(
          `Cannot run the Whisper executable: ${this.executable} (the file must be executable)`,
        );
      }
    }
    try {
      await access(this.model, constants.R_OK);
      if (!(await stat(this.model)).isFile()) {
        throw new Error("Not a file");
      }
    } catch {
      throw new Error(`Cannot read the Whisper model: ${this.model}`);
    }
  }

  async transcribe(audioPath: string, workingDirectory: string): Promise<string> {
    const output = join(workingDirectory, "transcript");
    const args = ["-m", this.model, "-f", audioPath, "-l", this.language, "-otxt", "-of", output];
    await rm(`${output}.txt`, { force: true });
    await this.run(this.executable, args);
    const text = (await readFile(`${output}.txt`, "utf8")).trim();
    if (!text) {
      throw new Error("Whisper returned an empty transcript. Check the microphone and try again.");
    }
    return text;
  }
}

const GROQ_TRANSCRIPTION_URL = "https://api.groq.com/openai/v1/audio/transcriptions";
const GROQ_TIMEOUT_MS = 120_000;

export class GroqProvider implements TranscriptionProvider {
  constructor(
    private readonly apiKey: string,
    private readonly model: string,
    private readonly language: string,
  ) {}

  async validate(): Promise<void> {
    if (!this.apiKey.trim()) {
      throw new Error("Groq API key is not set. Enter it with Zoo Code Speech: Enter Groq API Key.");
    }
    if (!this.model.trim()) {
      throw new Error("Set Zoo Code Speech: Groq Model in Settings.");
    }
  }

  async transcribe(audioPath: string): Promise<string> {
    const form = new FormData();
    form.append("file", new Blob([await readFile(audioPath)], { type: "audio/wav" }), "recording.wav");
    form.append("model", this.model);
    form.append("response_format", "json");
    form.append("temperature", "0");
    const language = this.language.trim();
    if (language && language !== "auto") {
      form.append("language", language);
    }

    let response: Response;
    try {
      response = await fetch(GROQ_TRANSCRIPTION_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.apiKey.trim()}` },
        body: form,
        signal: AbortSignal.timeout(GROQ_TIMEOUT_MS),
      });
    } catch (error) {
      throw new Error(describeFetchError(error), { cause: error });
    }
    if (!response.ok) {
      throw new Error(await groqErrorMessage(response));
    }

    const body = (await response.json()) as { text?: unknown };
    const text = typeof body.text === "string" ? body.text.trim() : "";
    if (!text) {
      throw new Error("Groq returned an empty transcript. Check the microphone and try again.");
    }
    return text;
  }
}

async function groqErrorMessage(response: Response): Promise<string> {
  let detail = "";
  try {
    const body = (await response.json()) as { error?: { message?: unknown } };
    detail = typeof body.error?.message === "string" ? body.error.message : "";
  } catch {
    detail = "";
  }
  return `Groq transcription failed (HTTP ${response.status})${detail ? `: ${detail}` : "."}`;
}

function describeFetchError(error: unknown): string {
  const cause = fetchFailureCause(error);
  if (/timeout|timed out/i.test(cause)) {
    return `Groq transcription timed out after ${GROQ_TIMEOUT_MS / 1000} seconds. Check your internet connection, or try a shorter recording.`;
  }
  return `Could not reach the Groq API at ${GROQ_TRANSCRIPTION_URL}. Check your internet connection, firewall and proxy settings. Details: ${fetchFailureHint(cause)}`;
}

function fetchFailureCause(error: unknown): string {
  const cause = error instanceof Error ? (error as { cause?: unknown }).cause : undefined;
  if (cause instanceof Error) {
    return cause.message || cause.name;
  }
  if (typeof cause === "string" && cause) {
    return cause;
  }
  return error instanceof Error ? error.message || error.name : String(error);
}

function fetchFailureHint(cause: string): string {
  if (/ENOTFOUND|EAI_AGAIN|getaddrinfo/i.test(cause)) {
    return `${cause} — the hostname could not be resolved (DNS problem)`;
  }
  if (/ECONNREFUSED/i.test(cause)) {
    return `${cause} — the connection was refused, possibly by a firewall or proxy`;
  }
  if (/ECONNRESET/i.test(cause)) {
    return `${cause} — the connection was reset`;
  }
  if (/ETIMEDOUT|UND_ERR_CONNECT_TIMEOUT/i.test(cause)) {
    return `${cause} — the connection timed out`;
  }
  if (/CERT_|SELF_SIGNED|UNABLE_TO_VERIFY|DEPTH_ZERO|ERR_TLS/i.test(cause)) {
    return `${cause} — TLS certificate verification failed (a proxy or antivirus may be intercepting HTTPS)`;
  }
  if (/proxy/i.test(cause)) {
    return `${cause} — a proxy error occurred`;
  }
  return cause || "unknown network error";
}

function looksLikePath(value: string): boolean {
  return value.includes("/") || value.includes("\\");
}
