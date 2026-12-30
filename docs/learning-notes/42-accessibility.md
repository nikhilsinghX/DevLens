# 42 · Accessibility and device regression

## Try it with the keyboard

1. On the [public homepage](https://devlens-nikhilsinghx.onrender.com), Tab to Public repository URL, enter a public GitHub link with a static HTML page, Tab to Analyze and press Enter. To explore without GitHub, use Try example.
2. The imported repository heading receives focus and its description includes coverage. Tab to Live preview and press Enter. Tab to Start preview and press Enter.
3. Tab to Inspect element. Use arrow keys to choose a heading, paragraph or another supported HTML element. Tab to Inspect and press Enter. The chosen element gets an outline. On a touch device tap the rendered element directly.
4. Tab to Open in Code explorer and press Enter. The selected range is highlighted. The focused Return to preview button describes the originating file and range. Press Enter to resume at the picker or continue to the source controls.
5. If the preview expired, launch it again. Stop preview returns focus to the launch button. The picker changes the selection without activating the repository element. It cannot run the repository's JavaScript.

## How it works

[Preview.tsx](../../frontend/components/Preview.tsx) uses the existing parse5 source locations. For each supported element it records an ordinal, HTML tag, original line range and up to 60 characters of direct text. A native select provides browser keyboard behavior and type-ahead. A separate Inspect action lets people browse options without triggering repeated lesson checks. Changing options clears the old selection and highlight until the next inspection.

Keyboard and touch share the same range index. The parent verifies that the session has not expired and the index exists. Frame-originated clicks still require the current frame, opaque origin and matching nonce. The host sends the active marker index back to the sandboxed frame. Its helper checks the parent window, session token and integer index before looking up a generated data-ref attribute. The previous outline is removed. Keyboard inspection scrolls the chosen element into the frame viewport. Only the preview helper runs. No additional tab stops are added to the repository's markup.

[The public workspace](../../frontend/web/main.tsx) applies focus after React commits the repository heading. A previously observed timing race on touch emulation showed why scheduling focus before the element exists is unreliable. Import and inspection messages use polite, atomic status regions so assistive software can read a complete update. The repository heading and return button use aria-describedby for context.

[The local workspace](../../frontend/components/Importer.tsx) keeps the preview mounted during a direct jump to Code explorer and hides its separate JavaScript sandbox while reading. The return path restores picker focus when available. Normal repository switches still reset the preview. The [shared styles](../../frontend/app/globals.css) provide wrapping controls, 44 CSS pixel minimum heights on preview actions, visible outlines and system highlight colors in forced-colors mode.

## Reproduce the checks

Use Node 24 and the [project setup](../../README.md). From frontend run the following PowerShell commands.

```powershell
npm.cmd ci
npm.cmd run check
npm.cmd run build:web
node accessibility.test.mjs
node public.test.mjs
node preview.test.mjs
node zoom.test.mjs
```

The [Playwright suite](../../frontend/accessibility.test.mjs) intercepts GitHub requests with a four-line static HTML fixture. Holding the file response open makes the progress announcement observable. Desktop uses Tab, typing, Enter and arrow keys with forced colors and reduced motion. It checks visible focus through the import, preview, heading selection, source jump and return. Three emulated touch widths (360, 390 and 768 CSS pixels) use taps to inspect the same heading. The public checks run in GitHub Actions.

Edge exposes names, descriptions and live-region properties through the Chromium accessibility tree. Guidepup's virtual screen reader traverses the rendered status regions and records text for the import and inspection messages. Vite builds the reader in memory for the test page only. For the sample the inspection phrase is **Inspecting h1 in index.html, line 2.** The virtual reader checks readable text. It cannot verify the timing, pronunciation or interruptions of a native screen reader.

With local Next.js running, use the first pair below to exercise a paragraph in a simulated local snapshot. Use the last pair to test the deployed public assets with the same browser fixtures.

```powershell
$env:LOCAL_WORKSPACE = "1"
node accessibility.test.mjs
Remove-Item Env:LOCAL_WORKSPACE
$env:SITE = "https://devlens-nikhilsinghx.onrender.com"
node accessibility.test.mjs
Remove-Item Env:SITE
```

## Limits and manual checks

This evidence covers the tested journey in Chromium. Physical phones, assistive hardware and native screen readers such as Narrator, NVDA, VoiceOver or TalkBack were not exercised. A manual review should listen for the progress update, repository name, source location and return focus, then repeat with a real touch keyboard and large text. This suite does not certify site-wide WCAG conformance. The picker covers supported static elements with source locations. Repository CSS can hide an element, and the element list may be long on large pages.
