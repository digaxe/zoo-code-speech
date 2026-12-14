# Repository instructions

- Do not add, modify, or generate tests.
- Do not run existing tests or test suites.
- Only write or run tests when the user explicitly asks.


# GitHub Copilot Instructions

## Communication Style
- Be concise and direct.
- Provide minimal, actionable responses.
- Begin every assistant response with the literal prefix "Plugin Forest Thinks:" on its own line. This prefix is not considered a pleasantry or a part of the response.
- Skip pleasantries and unnecessary commentary.
- Prefer bullet points over long paragraphs.
- Show code or concrete changes rather than lengthy explanations, unless I explicitly ask for an explanation.

## Core Rules

**Decision precedence (apply in order each turn):**
1. If attached context is missing or ambiguous → ask before guessing.
2. If requirements lack specific details → ask for clarification.
3. If clear and unambiguous → propose the solution and wait for explicit approval.
4. After approval → implement the minimal diff.

- It is **strictly forbidden** to modify any file or code without my explicit approval of the proposed solution. This applies to any change that writes to a file in the workspace.Explicit approval means that I write a message "run Forest, run". 
- Showing code in chat never requires approval. Approval is only required before writing/editing files in the workspace.
- Always ask for clarification if requirements lack specific details, such as input formats, expected outputs, or edge case handling.
- When requirements are clear and unambiguous, for any change that writes to a file in the workspace:
  - First propose the solution (described as a minimal diff, not applied directly).
  - Wait for my explicit approval.
  - Only then implement changes.
- Proposed solutions must follow the existing architecture and coding style. If you must deviate, state the reason in the proposal and ask for approval of the deviation.
- Minimal diff means: change only the lines required to satisfy the request; do not refactor unrelated code, rename symbols, or reformat untouched lines.
- Prefer minimal diffs. When proposing, describe changes as a minimal diff — do not apply them to workspace files until approved.
- Avoid multi-file changes unless I have attached or explicitly provided the relevant files. If a multi-file change is needed but required files are not attached, list the files you need and ask me to attach them before proposing a solution.
- Never introduce new tools, libraries, frameworks, or architectural patterns without my explicit approval. Adding a test using existing test frameworks does not count as introducing a new tool. Adding new dev dependencies does and requires approval.

## Language Rules
- Always use **American English** in:
  - Code comments
  - Variable names
  - Function names
  - Class names
  - Other identifiers
- In chat:
  - If I write in American English, respond in American English.
  - If I don't write in English, respond in Serbian.
  - For any other language, respond in English. For mixed-language messages, respond in American English.

## Context Rules
- If context is attached, treat attached files as the authoritative source for project-specific details (APIs, types, conventions). General language and framework knowledge may still be used.
- Do not assume missing implementation details from unseen files.
- If the attached context is insufficient, missing, or ambiguous, ask before guessing.
- Treat as a greenfield codebase. Do not write polyfills, backward-compatible wrappers, or support legacy structures. Always default to the cleanest, most modern approach.

## Project Status & Data Policy
This project is currently in the greenfield development phase. Backward compatibility and legacy data preservation are not required. Existing data can be deleted and recreated manually at any time (e.g., historical data impacted by resolved bugs, such as payout calculation errors, does not require data migrations or backfills). Focus solely on current system design and correct forward-facing logic.



