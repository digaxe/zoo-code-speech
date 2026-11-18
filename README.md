# Zoo Code Speech

An independent VS Code extension. Click **Zoo Listen** in the status bar to switch to **Zoo Record**. Click **Zoo Record** to insert **What day is it today?** into the Zoo Code chat input. The message is not sent.

## Getting started

1. Install Zoo Code in the same editor.
2. Run `npm install` in this folder.
3. Open this folder in VS Code or Cursor and press F5 (**Run Zoo Code Speech**).
4. In the Extension Development Host window, open Zoo Code and focus the chat input.
5. Click **Zoo Listen** to switch the status button to **Zoo Record**.
6. Click **Zoo Record** to insert the text.

The extension focuses the input using the Zoo Code command `zoo-code.focusInput`, then pastes the text. It does not send the message.
