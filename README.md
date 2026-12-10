# Zoo Code Speech

Snimi glas i tekst završi u Zoo Code chatu. Radi na Windows, macOS i Linux.

## Postavljanje (jednom)

1. Instaliraj ekstenziju.
2. Izaberi provider u postavkama:
   - **Groq** (default) — pokreni **Zoo Code Speech: Set Groq API Key** i unesi ključ.
     Ključ se čuva u VS Code secret storage, ne u postavkama.
   - **Lokalni whisper** — pokreni **Zoo Code Speech: Download whisper**.
     Skine model i engine i sam popuni postavke. Snimak ne izlazi s računara.

## Korištenje

- Klikni **Zoo** u status baru, pričaj, pa klikni stop da se tekst ubaci,
  ili strelicu gore da se odmah i pošalje.
- Jezik: postavka **Language**, default `auto` sam prepoznaje.
- Auto-stop: postavka **Auto Stop Enabled** (default isključeno) sama
  zaustavi snimanje nakon tišine (dužina u **Silence Timeout Seconds**).

## Privatnost

S lokalnim whisperom snimak ostaje na računaru. S Groqom se šalje Groq-u
da se pretvori u tekst i briše se poslije.

## Napomene po platformama

| Problem | Rješenje |
|---|---|
| Linux: tekst se ne ubaci i javi se `xdotool` | Instaliraj ga: `sudo apt install xdotool`. Radi na X11. |
| macOS: tekst se ne ubaci | Dozvoli VS Code u System Settings → Privacy & Security → Accessibility, i Microphone. |
| ARM mašine (Windows/Linux) | Lokalni whisper nema gotov engine za njih — svjesno prihvaćen kompromis, za sada se ne rješava. |

## Lokalni build

1. `npm install`
2. `npm run compile`
3. `npx --yes @vscode/vsce package` pa instaliraj `.vsix` fajl.
