# Milestone 31 · Responsive layouts and interaction polish

## Try it

At phone width, open the public example and press Tab to reach **Skip to active view**. Use Enter to move past the header. In Source, Tab into the line numbers, move with Up or Down, and press Enter to select. Home and End move to the first and last lines. To select multiple lines use Extend, navigate to another line and activate it. In the local workspace open the navigation menu, Tab through it, then press Escape. Focus should return to the menu button.

## What changed and why

1. **Measure the page.** At normal zoom the sampled layouts already fit the viewport, but many controls were under 40 CSS pixels tall. At 200% browser zoom the homepage was 70 CSS pixels too wide in a 360-pixel window and 55 too wide at 390. A fixed single row leaves too little space for the URL, icon and action. Measuring the document width catches horizontal page scrolling. Checking individual control widths also catches some clipping that a page-level check can miss.
2. **Reflow small screens.** globals.css uses CSS Grid, wrapping flex rows, flexible tracks and media queries. Below 600 pixels the public links form a three-plus-two grid. At 410 and below the Analyze button moves below the URL field. Below 340, extra wrapping and single-column content support zoomed layouts. The explorer stacks its file list above source for narrow or coarse-pointer devices. Its list height adapts to viewport height. Long code lines can still scroll within the source pane.
3. **Make actions easier to target.** At up to 980 pixels or with a coarse pointer, primary controls get a minimum height of 44 CSS pixels. Code gutter buttons use a denser 34-pixel minimum height and 44-pixel minimum width. Larger inputs and wrapping toolbars preserve space for labels. The selected public link gets an underline as well as a colour change.
4. **Keep drawer focus predictable.** Importer.tsx holds references to the trigger, drawer and main content. Opening the drawer makes the background inert, disables body scrolling and focuses Close navigation. The key handler wraps Tab and Shift+Tab at the ends of the button list. Escape dismisses it. A matchMedia listener closes the overlay when desktop navigation becomes available. Cleanup removes listeners, restores scrolling and returns focus to the opener or the new workspace. The backdrop remains clickable.
5. **Reduce keyboard travel.** Skip controls focus a programmatically focusable destination with tabIndex -1. The public destination has a name matching the visible panel. CodeReader.tsx gives one line button tabIndex 0 and other line buttons -1. Arrow keys focus a neighbouring line without changing the selected range. Activation uses the existing click handler, preserving M30 range selection and M28 browser history.
6. **Support visual preferences.** The focus outline uses dark green on the light homepage and amber on dark controls. Inset outlines remain visible in clipped panes. Forced-colour mode uses system highlighting. A reduced-motion media query disables CSS transitions and animations and uses immediate scrolling. No separate app setting or new package is needed.

## Verification

From frontend with dependencies installed, run npm.cmd run check, npm.cmd run build:web and node public.test.mjs. The public suite exercises 360, 390, 768 and 1440 pixels. It checks keyboard movement, skip navigation, reduced motion on the narrowest layout, control height and earlier workflows. The existing GitHub browser workflow runs this suite. For local testing, run npm.cmd run build and start the production workspace on port 3000 with the API, PostgreSQL and a ready Python snapshot. Run npm.cmd run smoke to check the same four widths and mobile drawer behaviour.

Run node zoom.test.mjs on a machine with Edge after the browser build. Set LOCAL_WORKSPACE=1 to include the local dashboard, drawer and explorer. Set SITE to the deployed public URL to test that host. The script starts a temporary Edge profile with Chromium zoom level log(2) / log(1.2), checks that innerWidth is half the requested width, and checks overflow and control widths. Its temporary test directory is removed after closing the browser. Your everyday profile is never used. This separate Edge test runs outside the Linux CI workflow.

| Window width | CSS viewport at 200% |
| --- | --- |
| 360 | 180 |
| 390 | 195 |
| 768 | 384 |
| 1440 | 720 |

The public zoom journey covers the homepage, Summary, Overview, Imports, Live preview and Source. The local zoom journey covers dashboard, navigation drawer and code explorer. In the tested layouts, the document had no unintended horizontal scrolling and the checked controls passed the width assertions. The measurement allows one pixel of document rounding and two pixels for control widths. It excludes intentionally scrollable code and comparison content.

A separate 360-pixel touch emulation check used computed browser colours and relative luminance. The Analyze button measured 8.75 to 1, the URL placeholder 6.00 to 1, active navigation 8.34 to 1 and disabled search arrows 6.27 to 1. These are spot checks. No full accessibility certification, physical-device test, screen-reader audit or cross-browser guarantee is implied.
