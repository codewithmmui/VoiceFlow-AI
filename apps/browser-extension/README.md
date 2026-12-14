# VoiceFlow AI Companion

Load this directory as an unpacked extension in Chrome or Edge using its Extensions page and Developer mode. No publishing or store account is needed to load the source.

Set the workspace origin in the popup. Open the Dictation Studio, record and review a transcript, and copy it. Return to the destination tab, click an editable field, open the extension, and paste the reviewed text into the popup. Select **Insert into focused field** to insert it. The default shortcut opens the popup and can be edited on the browser's extension-shortcuts page.

The extension requests temporary access to the active tab and performs insertion after a second explicit action. It stores the workspace address. It blocks known sensitive controls and declines fields that change before insertion. Some rich editors, embedded frames, and restricted pages require manual paste. The browser microphone stays in the workspace origin.

Store packaging and real browser insertion still require verification.
