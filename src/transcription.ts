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
      throw new Error("Set Zoo Code Speech: Whisper Model to a downloaded GGML model in Settings.");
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
