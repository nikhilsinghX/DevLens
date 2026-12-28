import type { Snapshot } from "./github";
export const example = `<!doctype html>
<style>body{font:18px system-ui;background:#fffbec;color:#133d36;padding:8%}summary{cursor:pointer;border-top:1px solid;padding:20px 0}h1{font-size:clamp(30px,6vw,62px);letter-spacing:-.05em}</style>
<main>
<small>FIELD NOTES / 01</small>
<h1>Weekend walks</h1>
<details><summary>River trail · 4 km</summary>Start at the old bridge.</details>
<details><summary>Hill loop · 6 km</summary>Bring water for the climb.</details>
</main>`;

export const demo: Snapshot = {
  name: "Example / Weekend walks",
  sha: "example",
  total: 4,
  partial: false,
  files: [
    { id: 0, path: "index.html", text: example },
    {
      id: 3,
      path: "README.md",
      text: "# Weekend walks\n\nExplore two walking trails on a static page. The separate Python example shows how a script imports a route name.",
    },
    {
      id: 1,
      path: "main.py",
      text: "from routes import trail\nprint(trail())",
    },
    {
      id: 2,
      path: "routes.py",
      text: 'def trail():\n    return "River trail"',
    },
  ],
};
