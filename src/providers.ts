import * as vscode from "vscode";
import { GroqProvider, TranscriptionProvider, WhisperCppProvider } from "./transcription";

const GROQ_API_KEY_SECRET = "zooCodeSpeech.groqApiKey";

export interface ProviderRegistration {
  readonly id: string;
  readonly label: string;
  create(context: vscode.ExtensionContext): TranscriptionProvider | Promise<TranscriptionProvider>;
}

export const PROVIDERS: readonly ProviderRegistration[] = [
  {
    id: "whisperCpp",
    label: "Whisper.cpp (local)",
    create: () => {
      const config = vscode.workspace.getConfiguration("zooCodeSpeech");
      return new WhisperCppProvider(
        config.get("whisperExecutable", "whisper-cli.exe"),
        config.get("whisperModel", ""),
        config.get("language", "auto"),
      );
    },
  },
  {
    id: "groq",
    label: "Groq (cloud)",
    create: async (context) => {
      const config = vscode.workspace.getConfiguration("zooCodeSpeech");
      return new GroqProvider(
        (await context.secrets.get(GROQ_API_KEY_SECRET)) ?? "",
        config.get("groqModel", "whisper-large-v3-turbo"),
        config.get("language", "auto"),
      );
    },
  },
];

export function providerIds(): string[] {
  return PROVIDERS.map((provider) => provider.id);
}

export function providerLabel(config: vscode.WorkspaceConfiguration): string {
  const selected = config.get("provider", "whisperCpp");
  return PROVIDERS.find((provider) => provider.id === selected)?.label ?? selected;
}

export async function createProvider(context: vscode.ExtensionContext): Promise<TranscriptionProvider> {
  const config = vscode.workspace.getConfiguration("zooCodeSpeech");
  const selected = config.get("provider", "whisperCpp");
  const registration = PROVIDERS.find((provider) => provider.id === selected);
  if (!registration) {
    throw new Error(`Unknown provider "${selected}". Supported providers: ${providerIds().join(", ")}.`);
  }
  return await registration.create(context);
}
