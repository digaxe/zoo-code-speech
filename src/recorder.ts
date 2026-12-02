import { ChildProcessWithoutNullStreams, spawn } from "child_process";
import { join } from "path";

type RecorderResult = { code: number | null; detail: string };

export class WindowsRecorder {
  private process?: ChildProcessWithoutNullStreams;
  private completion?: Promise<RecorderResult>;
  private stopping = false;
  private disposed = false;

  constructor(
    private readonly extensionPath: string,
    private readonly onUnexpectedExit: (detail: string) => void,
    private readonly onSilence: () => void,
    private readonly onLevel: (level: number) => void = () => {},
    private readonly silenceTimeoutSeconds: number = 5,
  ) {}

  async start(audioPath: string): Promise<void> {
    if (process.platform !== "win32") {
      throw new Error("Audio recording is currently supported on Windows only.");
    }
    const child = spawn("powershell.exe", [
      "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass",
      "-File", join(this.extensionPath, "scripts", "record-audio.ps1"), audioPath,
      String(this.silenceTimeoutSeconds),
    ], { windowsHide: true });
    this.process = child;
    let stderr = "";
    let outputBuffer = "";
    let started = false;
    let resolveReady: () => void = () => {};
    const ready = new Promise<void>((resolve) => { resolveReady = resolve; });
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      outputBuffer += chunk;
      const lines = outputBuffer.split(/\r?\n/);
      outputBuffer = lines.pop() ?? "";
      for (const line of lines) {
        if (line === "READY" && !started) {
          started = true;
          resolveReady();
        } else if (line === "AUTO_STOP" && started && !this.stopping && !this.disposed) {
          this.onSilence();
        } else if (line.startsWith("LEVEL ") && started && !this.stopping && !this.disposed) {
          const level = Number(line.slice("LEVEL ".length));
          if (Number.isFinite(level)) {
            this.onLevel(Math.min(1, Math.max(0, level)));
          }
        }
      }
    });
    child.stderr.on("data", (chunk: string) => { stderr += chunk; });
    this.completion = new Promise((resolve) => {
      let processError = "";
      child.on("error", (error) => { processError = error.message; });
      child.on("close", (code) => {
        const detail = stderr.trim() || processError || `Recorder exited with code ${code}.`;
        resolve({ code, detail });
        if (started && !this.stopping && !this.disposed) {
          this.onUnexpectedExit(detail);
        }
      });
    });
    await Promise.race([
      ready,
      this.completion.then((result) => { throw new Error(result.detail); }),
    ]);
  }

  async stop(): Promise<void> {
    if (!this.process || !this.completion) {
      throw new Error("The audio recorder is not running.");
    }
    this.stopping = true;
    this.process.stdin.end("stop\n");
    const result = await this.completion;
    if (result.code !== 0) {
      throw new Error(result.detail);
    }
  }

  dispose(): void {
    this.disposed = true;
    if (this.process && this.process.exitCode === null) {
      this.process.kill();
    }
  }
}
