# Zoo Code Speech — Requirements

## Šta plugin radi (samo bitno)

1. **Snimanje zvuka je ugrađeno.** Skineš plugin, odmah snima. Bez ikakvog podešavanja.
2. **Isto na svim platformama.** Windows, macOS, Linux — isti princip rada.
3. **Snimak se šalje provideru** koji ga pretvara u tekst. Provider je zamjenjiv i nevažan detalj.
4. **Korisnik bira providera u postavkama:**
   - **Groq** — primarni (API ključ, jednom).
   - **Lokalni whisper** — audio ostaje na računaru.
   - **Treći** — mjesto za dodati kasnije, bez diranja ostatka.
5. **Komanda "Download whisper" mora postojati.** Skida model i engine za lokalni provider i sama popuni postavke.
6. **Tekst ide u Zoo Code chat.** Stop = ubaci. Strelica = ubaci i pošalji.
7. **Status bar:** dugme Zoo, stop, send, nivo mikrofona.
8. **Auto-stop nakon tišine** (opcionalno, isključeno po defaultu).
9. **Whisper engine se builda jednom** i preuzima iz release-a. Ne builda se svaki put.
10. **Nema CHANGELOG-a, verzija i "urađeno je ovo/ono"** dok nije spremno za objavu.

## Stanje

| Stavka | Stanje |
|---|---|
| 1, 2, 6, 7, 8 | OK |
| 3, 4 Groq | OK |
| 4 Lokalni whisper + izbor providera | **Obrisano greškom — vratiti** |
| 4 Treći provider (mjesto) | OK ([`src/providers.ts`](../src/providers.ts)) |
| 5 Download whisper | **Obrisano greškom — vratiti** |
| 9 Build workflow | **Obrisano greškom — vratiti** |
| 10 CHANGELOG prazan | OK |

## Šta vratiti

- [`src/setup.ts`](../src/setup.ts) (Download whisper)
- [`.github/workflows/build-whisper.yml`](../.github/workflows/build-whisper.yml)
- U [`package.json`](../package.json): komanda `downloadWhisper` i postavke `provider`, `groqModel`, `whisperExecutable`, `whisperModel`
- Lokalni provider u [`src/transcription.ts`](../src/transcription.ts) i [`src/providers.ts`](../src/providers.ts)
- Izbor providera i registraciju Download komande u [`src/extension.ts`](../src/extension.ts)
- Kratku sekciju o lokalnom whisperu u [`README.md`](../README.md) (bez savjeta o modelima)
