param(
    [Parameter(Mandatory = $true)][string]$AudioPath,
    [Parameter(Mandatory = $false)][int]$SilenceSeconds = 5
)

$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

public static class AudioCapture {
    private const uint WaveMapper = 0xffffffff;
    private const uint CallbackFunction = 0x00030000;
    private const uint WaveFormatPcm = 1;
    private const uint WaveDataMessage = 0x3c0;
    private const int MmsysErrBadDeviceId = 2;
    private const int MmsysErrAllocated = 4;
    private const int MmsysErrNoDriver = 6;
    private const int BufferBytes = 3200;
    private const int BufferCount = 3;
    private const double ActivityRmsThreshold = 500;
    private static readonly double SilenceSeconds = $SilenceSeconds;

    [StructLayout(LayoutKind.Sequential)]
    private struct WaveFormat {
        public ushort FormatTag;
        public ushort Channels;
        public uint SamplesPerSecond;
        public uint AverageBytesPerSecond;
        public ushort BlockAlign;
        public ushort BitsPerSample;
        public ushort ExtraSize;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct WaveHeader {
        public IntPtr Data;
        public uint BufferLength;
        public uint BytesRecorded;
        public IntPtr User;
        public uint Flags;
        public uint Loops;
        public IntPtr Next;
        public IntPtr Reserved;
    }

    private delegate void WaveInCallback(IntPtr device, uint message, IntPtr instance, IntPtr parameter1, IntPtr parameter2);

    [DllImport("winmm.dll")]
    private static extern int waveInOpen(out IntPtr device, uint deviceId, ref WaveFormat format, WaveInCallback callback, IntPtr instance, uint flags);
    [DllImport("winmm.dll")]
    private static extern int waveInPrepareHeader(IntPtr device, IntPtr header, uint size);
    [DllImport("winmm.dll")]
    private static extern int waveInUnprepareHeader(IntPtr device, IntPtr header, uint size);
    [DllImport("winmm.dll")]
    private static extern int waveInAddBuffer(IntPtr device, IntPtr header, uint size);
    [DllImport("winmm.dll")]
    private static extern int waveInStart(IntPtr device);
    [DllImport("winmm.dll")]
    private static extern int waveInStop(IntPtr device);
    [DllImport("winmm.dll")]
    private static extern int waveInReset(IntPtr device);
    [DllImport("winmm.dll")]
    private static extern int waveInClose(IntPtr device);

    private static readonly object Gate = new object();
    private static readonly object OutputGate = new object();
    private static readonly MemoryStream Pcm = new MemoryStream();
    private static readonly WaveInCallback Callback = OnWaveData;
    private static readonly IntPtr[] Headers = new IntPtr[BufferCount];
    private static IntPtr device;
    private static bool stopping;
    private static bool activityDetected;
    private static bool autoStopSent;
    private static DateTime lastActivity;
    private static string callbackError;

    public static void Start() {
        var format = new WaveFormat {
            FormatTag = (ushort)WaveFormatPcm,
            Channels = 1,
            SamplesPerSecond = 16000,
            AverageBytesPerSecond = 32000,
            BlockAlign = 2,
            BitsPerSample = 16,
            ExtraSize = 0
        };
        int openResult = waveInOpen(out device, WaveMapper, ref format, Callback, IntPtr.Zero, CallbackFunction);
        if (openResult == MmsysErrBadDeviceId || openResult == MmsysErrNoDriver) {
            throw new InvalidOperationException("No microphone was found. Connect a microphone, make sure it is enabled in Windows sound settings, and try again.");
        }
        if (openResult == MmsysErrAllocated) {
            throw new InvalidOperationException("The microphone is in use by another application. Close that application and try again.");
        }
        Check(openResult, "open microphone");
        try {
            uint headerSize = (uint)Marshal.SizeOf(typeof(WaveHeader));
            for (int i = 0; i < Headers.Length; i++) {
                IntPtr data = Marshal.AllocHGlobal(BufferBytes);
                var header = new WaveHeader { Data = data, BufferLength = BufferBytes };
                Headers[i] = Marshal.AllocHGlobal((int)headerSize);
                Marshal.StructureToPtr(header, Headers[i], false);
                Check(waveInPrepareHeader(device, Headers[i], headerSize), "prepare microphone buffer");
                Check(waveInAddBuffer(device, Headers[i], headerSize), "queue microphone buffer");
            }
            Check(waveInStart(device), "start microphone");
        } catch {
            Dispose();
            throw;
        }
    }

    private static void OnWaveData(IntPtr handle, uint message, IntPtr instance, IntPtr parameter1, IntPtr parameter2) {
        if (message != WaveDataMessage || parameter1 == IntPtr.Zero) {
            return;
        }
        lock (Gate) {
            try {
                var header = (WaveHeader)Marshal.PtrToStructure(parameter1, typeof(WaveHeader));
                int length = (int)header.BytesRecorded;
                if (length > 0) {
                    var data = new byte[length];
                    Marshal.Copy(header.Data, data, 0, length);
                    Pcm.Write(data, 0, length);
                    double rms = GetRms(data);
                    lock (OutputGate) {
                        if (!stopping) {
                            Console.Out.WriteLine("LEVEL " + GetLevel(rms).ToString("0.000", CultureInfo.InvariantCulture));
                            Console.Out.Flush();
                        }
                    }
                    if (rms >= ActivityRmsThreshold) {
                        activityDetected = true;
                        lastActivity = DateTime.UtcNow;
                    } else if (SilenceSeconds > 0 && activityDetected && !autoStopSent &&
                               (DateTime.UtcNow - lastActivity).TotalSeconds >= SilenceSeconds) {
                        autoStopSent = true;
                        lock (OutputGate) {
                            Console.Out.WriteLine("AUTO_STOP");
                            Console.Out.Flush();
                        }
                    }
                }
                if (!stopping) {
                    Check(waveInAddBuffer(handle, parameter1, (uint)Marshal.SizeOf(typeof(WaveHeader))), "queue microphone buffer");
                }
            } catch (Exception error) {
                callbackError = error.Message;
                stopping = true;
            }
        }
    }

    private static double GetRms(byte[] data) {
        int samples = data.Length / 2;
        if (samples == 0) {
            return 0;
        }
        double sum = 0;
        for (int i = 0; i < samples; i++) {
            int sample = (short)(data[i * 2] | (data[i * 2 + 1] << 8));
            sum += (double)sample * sample;
        }
        return Math.Sqrt(sum / samples);
    }

    private static double GetLevel(double rms) {
        // Maps -50 dBFS..-15 dBFS to 0..1 so quiet room noise stays low and speech fills the meter.
        double decibels = 20 * Math.Log10(Math.Max(rms, 1) / 32768.0);
        return Math.Max(0, Math.Min(1, (decibels + 50) / 35));
    }

    public static void Save(string path) {
        if (device == IntPtr.Zero) {
            throw new InvalidOperationException("The microphone is not open.");
        }
        stopping = true;
        Check(waveInStop(device), "stop microphone");
        Check(waveInReset(device), "finish microphone buffers");
        lock (Gate) {
            uint headerSize = (uint)Marshal.SizeOf(typeof(WaveHeader));
            for (int i = 0; i < Headers.Length; i++) {
                if (Headers[i] != IntPtr.Zero) {
                    Check(waveInUnprepareHeader(device, Headers[i], headerSize), "release microphone buffer");
                }
            }
            Check(waveInClose(device), "close microphone");
            device = IntPtr.Zero;
            if (!String.IsNullOrEmpty(callbackError)) {
                throw new InvalidOperationException(callbackError);
            }
            WriteWaveFile(path);
            FreeBuffers();
        }
    }

    private static void WriteWaveFile(string path) {
        Pcm.Position = 0;
        using (var stream = new FileStream(path, FileMode.Create, FileAccess.Write, FileShare.None))
        using (var writer = new BinaryWriter(stream, Encoding.ASCII)) {
            writer.Write(Encoding.ASCII.GetBytes("RIFF"));
            writer.Write((uint)(Pcm.Length + 36));
            writer.Write(Encoding.ASCII.GetBytes("WAVE"));
            writer.Write(Encoding.ASCII.GetBytes("fmt "));
            writer.Write((uint)16);
            writer.Write((ushort)1);
            writer.Write((ushort)1);
            writer.Write((uint)16000);
            writer.Write((uint)32000);
            writer.Write((ushort)2);
            writer.Write((ushort)16);
            writer.Write(Encoding.ASCII.GetBytes("data"));
            writer.Write((uint)Pcm.Length);
            Pcm.WriteTo(stream);
        }
    }

    private static void Check(int result, string operation) {
        if (result != 0) {
            throw new InvalidOperationException("Could not " + operation + " (waveIn error " + result + ").");
        }
    }

    private static void FreeBuffers() {
        for (int i = 0; i < Headers.Length; i++) {
            if (Headers[i] != IntPtr.Zero) {
                var header = (WaveHeader)Marshal.PtrToStructure(Headers[i], typeof(WaveHeader));
                Marshal.FreeHGlobal(header.Data);
                Marshal.FreeHGlobal(Headers[i]);
                Headers[i] = IntPtr.Zero;
            }
        }
    }

    public static void Dispose() {
        if (device != IntPtr.Zero) {
            stopping = true;
            waveInReset(device);
            lock (Gate) {
                uint headerSize = (uint)Marshal.SizeOf(typeof(WaveHeader));
                for (int i = 0; i < Headers.Length; i++) {
                    if (Headers[i] != IntPtr.Zero) {
                        waveInUnprepareHeader(device, Headers[i], headerSize);
                    }
                }
                waveInClose(device);
                device = IntPtr.Zero;
            }
        }
        FreeBuffers();
    }
}
"@

try {
    [AudioCapture]::Start()
    [Console]::Out.WriteLine('READY')
    [Console]::Out.Flush()
    if ([Console]::In.ReadLine() -ne 'stop') {
        throw 'Recording was interrupted before it could be saved.'
    }
    [AudioCapture]::Save($AudioPath)
} catch {
    $failure = $_.Exception
    while ($failure.InnerException) {
        $failure = $failure.InnerException
    }
    [Console]::Error.WriteLine($failure.Message)
    exit 1
} finally {
    [AudioCapture]::Dispose()
}
