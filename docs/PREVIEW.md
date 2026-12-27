# Static preview

Import a public repository and open Live Preview. Pick an HTML entry or the built-in example. Start preview, expand River trail, switch width, restart and stop. A five-minute timer disposes of the frame. Logs count parsed nodes and flag missing styles. New snapshots include CSS.

parse5 reads markup as data. DevLens rebuilds selected text and layout tags in a sandboxed frame with an opaque origin. Only inline styles and up to four snapshot stylesheets are considered. Scripts from the repository, external resources, navigation, images, forms, package installation and server processes are excluded. CSS can still alter the appearance and rendering cost inside the frame. Do not enter credentials. A client-rendered React shell needs a static export.

Tested the production Next build at 1440 and 390 pixels with Edge, including the example interaction, restart and stop. Ruff and 168 backend tests passed.
