# M23 · Trustworthy browser imports

The goal is to explain the evidence before interpreting it. A missing manifest in a limited sample tells us little about the entire repository.

## Trace a request

1. In frontend/web/main.tsx, load starts one cancellable request. Keep the current snapshot visible during retries. Only a successful replacement clears filters, line selection and the preview session.
2. In frontend/web/github.ts, analyze validates a public GitHub URL and resolves HEAD to a commit. Tree lookup and raw reads use this immutable identifier. An empty repository receives a dedicated explanation.
3. If GitHub rate-limits discovery, check 24 likely root and nested paths. Keep the commit if it was already resolved. Otherwise display an unpinned warning. These guesses can miss custom layouts. A denied request alone does not prove throttling.
4. Filter the tree before selection. Group eligible files by their containing directory. Rank manifests first, entry files second, static assets third and other files last. Within a tier the directory index favors breadth. This heuristic cannot guarantee every project fits.
5. Five workers share a cursor and text byte budget. Each worker streams a file, checks limits and decodes UTF-8. Cancelled requests stop the import. Unreadable files count separately. The budget applies to source payloads, not GitHub metadata or transport overhead.
6. Compare loaded + skipped + failed with eligible entries. Excluded blobs are outside that denominator. A truncated tree limits the denominator to the part GitHub returned. In fallback mode the denominator counts guesses, never total repository files.

## Verification

Run npm run check, npm run build:web and node public.test.mjs from frontend. Edge tests cover 390 and 1440 px. The controlled intake flow checks an empty repository, a README-only rate limit, access denial during retry, a tree limit after commit resolution, and a truncated nested project with 50 competing HTML files. Four key files survive the 40-file cap.

Real browser import at 2908ca8a1 loaded 40 of 110 eligible files in DevLens. It reported 70 skipped, 46 excluded and zero unreadable entries. Setup clues included frontend/package.json, runner/package.json and backend/pyproject.toml. Results change with revisions and API availability.

This change applies to the public importer. The local FastAPI importer and the static preview engine are separate. M24 owns import syntax and preview identity.
