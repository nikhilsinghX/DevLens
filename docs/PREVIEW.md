# Static preview

Choose Try example on the public homepage to explore Weekend walks. For an imported project, only HTML from that snapshot is selectable. [Milestone 24](learning-notes/24-imports-and-preview.md) explains unavailable previews and source matching. Start preview, expand River trail, switch width, restart and stop. A five-minute timer disposes of the frame. Logs count parsed nodes and flag missing styles. New snapshots include CSS.

parse5 reads markup as data. DevLens rebuilds selected text and layout tags in a sandboxed frame with an opaque origin. Only inline styles and up to four snapshot stylesheets are considered. Scripts from the repository, external resources, navigation, images, forms, package installation and server processes are excluded. CSS can still alter the appearance and rendering cost inside the frame. Do not enter credentials. A client-rendered React shell needs a static export.

Tested the production Next build at 1440 and 390 pixels with Edge, including the example interaction, restart and stop. Ruff and 168 backend tests passed.

## Inspect

Each allowed element receives an index into parse5 source locations. Only a DevLens click listener receives the fresh CSP nonce. The parent verifies the frame, opaque origin and session before looking up a source range. It shows up to ten lines and links real files to Code explorer. The desktop and mobile smoke checks select a heading and a summary. Implicit nodes and dynamic framework components have no guaranteed mapping.
