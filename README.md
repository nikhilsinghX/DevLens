# DevLens

**Find the file behind a feature.** DevLens turns a public GitHub repository into a reading guide. Start with an entry point, follow an import, or select an element in a static preview to see the HTML that produced it.

[Try DevLens](https://devlens-nikhilsinghx.onrender.com/) · [Open the sample repository](https://devlens-nikhilsinghx.onrender.com/#project?repo=demo&rev=example) · [Technical guide](docs/TECHNICAL.md) · [Local setup](docs/WORKSPACE.md#run-locally-in-windows-powershell) · [Security and privacy](SECURITY.md)

![DevLens homepage with the repository input and an interactive example of an import chain](docs/screens/home.png)

## Trace a feature in one minute

1. Choose **Try example**. The bundled *Weekend walks* project has five files and needs no GitHub account.
2. Open **Live preview** and select **Start preview**. Expand **River trail**.
3. Select **Open in Code explorer**. DevLens highlights the corresponding line in `index.html`. Follow the guided links to see how the Python generator assembled the page and where its styles came from.

| Start with the repository | Inspect the rendered element | Read the source |
| --- | --- | --- |
| [![Summary with entry point, languages and compatibility](docs/screens/overview.png)](docs/screens/overview.png) | [![Expanded River trail in the static preview](docs/screens/preview.png)](docs/screens/preview.png) | [![Source explorer highlighting the matching HTML line](docs/screens/source.png)](docs/screens/source.png) |

## Choose an edition

| | Public browser edition | Local workspace |
| --- | --- | --- |
| Import | Up to 40 files, 2 MB total | Up to 200 files, 5 MB total |
| Explore | Reading order, source, import trails, compatibility and static preview | Python structure, dependency graph, setup, review and snapshot comparison |
| Ask questions | Recorded examples with inspectable evidence | Live local retrieval and Qwen answers with source references |
| Persistence | Browser reading library | PostgreSQL snapshots plus browser preferences and saved conversations |
| Run | Open the link | Windows, Python 3.13, PostgreSQL 18, Node 24 and uv |

Preview reconstructs selected HTML and CSS. Repository scripts, dependency installation and server startup are disabled in the browser. React applications that need JavaScript to render require a static export. [Preview boundaries](docs/PREVIEW.md)

## Run the browser edition locally

From a fresh checkout with Node 24 and npm installed, run these commands in PowerShell.

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run build:web
npx.cmd --no-install vite preview web --host 127.0.0.1
```

Open the printed loopback URL. For the AI workspace, follow the [fresh checkout instructions](docs/WORKSPACE.md#recreate-dependencies-on-a-fresh-checkout) before starting the API and Next.js. Keep the single-user API on localhost.

## How answers are checked

DevLens splits source around definitions, embeds passages with MiniLM and combines semantic similarity with text and symbol matches. The local assistant checks references against stored source. It can extract explicit Python values directly or decline a question when evidence is insufficient.

On the [original 12-question benchmark](docs/learning-notes/38-evaluation.md), hybrid retrieval placed the expected passage first 9 times, compared with 7 for semantic search alone. On a [separate six-question test across three upstream packages](docs/learning-notes/44-evaluation.md), three answers passed the literal and citation checks. These are small tests. Inspect the cited lines before relying on an answer.

## Explore the project

- [Architecture and implementation lessons](docs/learning-notes/) · [Academic report](docs/REPORT.md) · [Development checklist](docs/MASTER-CHECKLIST.md)
- [Local workspace guide and earlier screenshots](docs/WORKSPACE.md) · [Two-user load trial](docs/learning-notes/44-load.md)
- [Browser checks](.github/workflows/browser.yml) · [Linux packaging checks](.github/workflows/linux.yml) · [Acceptance audit](docs/learning-notes/43-acceptance.md)

The public demo is live. The full AI workspace runs locally. Cloud release remains pending.
