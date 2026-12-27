# Preview evaluation

Run node preview.test.mjs in frontend after npm ci. The local harness uses headless Edge with a simulated HTTPS origin. CI uses Chromium. No external repository or credentials are needed.

|Input|First visible element (ms)|Checked locations|
|---|---:|---|
|Weekend walks example|394|heading 5, summary 6|
|Linked CSS|149|paragraph 3|
|Script, refresh, iframe and CSS URL fixture|127|button 2|

One Windows run, including parsing, frame creation and Playwright waits. Three of three supported fixtures loaded. Four of four tag and start-line checks matched. No outgoing requests reached interception. Largest generated document was 1,017 bytes, which measures payload only. No CPU or memory isolation guarantee. The renderer rejected a JS-only shell, oversized input, deep nesting and excessive nodes. The next valid document rendered successfully. This small regression set does not estimate accuracy or speed on arbitrary sites.

The local workspace smoke suite separately covers desktop and mobile navigation, stopping and restarting. Remaining risks include expensive CSS, incomplete styling, GitHub request limits and incorrect inference from generated files. The public edition must never expose the local execution API.
