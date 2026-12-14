import { writeFile } from "fs/promises";
import * as portAudio from "naudiodon";
import { Readable } from "stream";

const SAMPLE_RATE = 16000;
const CHANNELS = 1;
const BITS_PER_SAMPLE = 16;
const BYTES_PER_SAMPLE = BITS_PER_SAMPLE / 8;
// The RMS threshold that separates speech from background noise, on 16-bit samples.
const ACTIVITY_RMS_THRESHOLD = 500;
// Levels map -50 dBFS (quiet room noise) to -15 dBFS (loud speech) onto 0..1.
const QUIET_DBFS = -50;
const LOUD_DBFS = -15;
const SUPPORTED_PLATFORMS = new Set(["win32", "darwin", "linux"]);

type RecorderStream = Readable & {
  start(): void;
  quit(callback?: () => void): void;
  abort(callback?: () => void): void;
};

export class Recorder {
  private io?: RecorderStream;
  private readonly chunks: Buffer[] = [];
  private bytesRecorded = 0;
  private audioPath?: string;
  private started = false;
  private stopping = false;
  private disposed = false;
  private activityDetected = false;
  private autoStopSent = false;
  private lastActivityAt = 0;

  constructor(
    private readonly onUnexpectedExit: (detail: string) => void,
    private readonly onSilence: () => void,
    private readonly onLevel: (level: number) => void = () => {},
    private readonly silenceTimeoutSeconds: number = 5,
  ) {}

  async start(audioPath: string): Promise<void> {
    if (!SUPPORTED_PLATFORMS.has(process.platform)) {
      throw new Error(`Audio recording is not supported on ${process.platform}.`);
    }
    this.audioPath = audioPath;

    const io = portAudio.AudioIO({
      inOptions: {
        channelCount: CHANNELS,
        sampleFormat: portAudio.SampleFormat16Bit,
        sampleRate: SAMPLE_RATE,
        closeOnError: true,
      },
    }) as RecorderStream;
    this.io = io;

    io.on("data", (chunk: Buffer) => this.onData(chunk));
    io.on("error", (error: unknown) => this.onError(error));
    io.on("end", () => this.onEnd());

    await new Promise<void>((resolve, reject) => {
      io.once("data", () => {
        this.started = true;
        resolve();
      });
      io.once("error", reject);
      io.once("end", () => reject(new Error("The microphone stream ended before recording started.")));
      try {
        io.start();
      } catch (error) {
        reject(error);
      }
    });
  }

  async stop(): Promise<void> {
    if (!this.io || !this.started) {
      throw new Error("The audio recorder is not running.");
    }
    this.stopping = true;
    await this.finish();
  }

  dispose(): void {
    this.disposed = true;
    this.stopping = true;
    const io = this.io;
    this.io = undefined;
    if (io) {
      try {
        io.abort();
      } catch {
        // The stream may already be closed; disposal must not throw.
      }
    }
  }

  private onData(chunk: Buffer): void {
    if (this.disposed) {
      return;
    }
    this.chunks.push(chunk);
    this.bytesRecorded += chunk.length;
    if (this.stopping || !this.started) {
      return;
    }
    const rms = rmsOf(chunk);
    this.onLevel(levelFromRms(rms));
    this.detectSilence(rms);
  }

  private onError(error: unknown): void {
    if (this.started && !this.stopping && !this.disposed) {
      this.onUnexpectedExit(describeAudioError(error));
    }
  }

  private onEnd(): void {
    if (this.started && !this.stopping && !this.disposed) {
      this.onUnexpectedExit("The microphone stream ended unexpectedly.");
    }
  }

  private detectSilence(rms: number): void {
    const now = Date.now();
    if (rms >= ACTIVITY_RMS_THRESHOLD) {
      this.activityDetected = true;
      this.lastActivityAt = now;
      return;
    }
    if (
      this.silenceTimeoutSeconds > 0 &&
      this.activityDetected &&
      !this.autoStopSent &&
      now - this.lastActivityAt >= this.silenceTimeoutSeconds * 1000
    ) {
      this.autoStopSent = true;
      this.onSilence();
    }
  }

  private async finish(): Promise<void> {
    const io = this.io;
    this.io = undefined;
    if (!io) {
      return;
    }
    await new Promise<void>((resolve) => {
      io.once("end", () => resolve());
      io.once("close", () => resolve());
      try {
        io.quit();
      } catch {
        resolve();
      }
    });
    await this.writeWav();
  }

  private async writeWav(): Promise<void> {
    if (!this.audioPath) {
      return;
    }
    const data = this.chunks.length > 0 ? Buffer.concat(this.chunks) : Buffer.alloc(0);
    const header = Buffer.alloc(44);
    header.write("RIFF", 0, "ascii");
    header.writeUInt32LE(36 + data.length, 4);
    header.write("WAVE", 8, "ascii");
    header.write("fmt ", 12, "ascii");
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20);
    header.writeUInt16LE(CHANNELS, 22);
    header.writeUInt32LE(SAMPLE_RATE, 24);
    header.writeUInt32LE(SAMPLE_RATE * CHANNELS * BYTES_PER_SAMPLE, 28);
    header.writeUInt16LE(CHANNELS * BYTES_PER_SAMPLE, 32);
    header.writeUInt16LE(BITS_PER_SAMPLE, 34);
    header.write("data", 36, "ascii");
    header.writeUInt32LE(data.length, 40);
    await writeFile(this.audioPath, Buffer.concat([header, data]));
  }
}

function rmsOf(chunk: Buffer): number {
  const samples = chunk.length / BYTES_PER_SAMPLE;
  if (samples === 0) {
    return 0;
  }
  let sum = 0;
  for (let i = 0; i < samples; i++) {
    const sample = chunk.readInt16LE(i * BYTES_PER_SAMPLE);
    sum += sample * sample;
  }
  return Math.sqrt(sum / samples);
}

function levelFromRms(rms: number): number {
  const decibels = 20 * Math.log10(Math.max(rms, 1) / 32768);
  return Math.max(0, Math.min(1, (decibels - QUIET_DBFS) / (LOUD_DBFS - QUIET_DBFS)));
}

function describeAudioError(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return String(error);
}
