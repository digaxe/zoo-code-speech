param([Parameter(Mandatory = $true)][string]$AudioPath)

$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;

public static class AudioMci {
    [DllImport("winmm.dll", CharSet = CharSet.Unicode)]
    private static extern int mciSendString(string command, StringBuilder result, int length, IntPtr callback);
    [DllImport("winmm.dll", CharSet = CharSet.Unicode)]
    private static extern bool mciGetErrorString(int error, StringBuilder message, int length);

    public static void Send(string command) {
        int error = mciSendString(command, null, 0, IntPtr.Zero);
        if (error != 0) {
            var message = new StringBuilder(512);
            mciGetErrorString(error, message, message.Capacity);
            throw new InvalidOperationException(message.ToString() + " (MCI error " + error + ")");
        }
    }
}
'@

$opened = $false
try {
    [AudioMci]::Send('open new type waveaudio alias zooSpeech')
    $opened = $true
    [AudioMci]::Send('set zooSpeech format tag pcm channels 1 samplespersec 16000 bitspersample 16 alignment 2 bytespersec 32000')
    [AudioMci]::Send('record zooSpeech')
    [Console]::Out.WriteLine('READY')
    [Console]::Out.Flush()
    if ([Console]::In.ReadLine() -ne 'stop') {
        throw 'Recording was interrupted before it could be saved.'
    }
    [AudioMci]::Send('stop zooSpeech wait')
    [AudioMci]::Send(('save zooSpeech "{0}" wait' -f $AudioPath))
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 1
} finally {
    if ($opened) {
        try {
            [AudioMci]::Send('close zooSpeech')
        } catch {
            [Console]::Error.WriteLine($_.Exception.Message)
            exit 1
        }
    }
}
