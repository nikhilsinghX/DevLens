# DevLens security and privacy review

Scope covers the browser edition, the single-user desktop API, local staging and the optional gateway. This is a code and configuration review with regression tests. It does not certify the application for internet-facing multi-user use.

## Findings and changes

| Observation | Action | Verification |
| --- | --- | --- |
| Default validation errors can repeat invalid fields, including pasted content. | Desktop and staging return a generic 422 message. | [Privacy tests](backend/tests/test_privacy.py) submit synthetic invalid repository and question inputs and check that the marker stays out of the response. |
| Cache directives varied by route. | [Shared policy](backend/app/privacy.py) requests no-store, no-referrer and nosniff for normal and handled error responses, including staging denials. | Tests check response headers across both profiles. Browser storage is separate. |
| Personal files could be accidentally staged. | Reviewed tracked filenames and ignore rules. Added exclusions for database archives, model weights and local keys. | Only the placeholder environment file was tracked among the checked environment, role and weight paths. This was not a historical secret scan. |

## Where data goes

| Surface | Data and lifetime | Controls and remaining exposure |
| --- | --- | --- |
| Public site | The host serves assets. GitHub receives requests for repository paths, revisions and selected files from the visitor. | [Browser importer](frontend/web/github.ts) omits credentials and referrer on its GitHub fetches. Treat repository links, URL fragments, browser history and screen shares as potentially identifying. |
| Browser storage | Reading history, saved ranges and lesson state persist by origin. The local assistant can save questions, answers and cited source snippets in browser storage. | Use the reading library and assistant clear controls. Clear site data for each origin on shared devices. Clearing site data does not delete PostgreSQL snapshots. |
| Desktop API | Public repositories are fetched by the local process. Source, reports, chunks, vectors and failed run records persist in PostgreSQL without automatic expiry. | Keep the API and database on loopback. Anyone able to access the single-user API can read its history. Protect local files and backups. Use disposable trials for sensitive demonstrations. |
| Models and inference | Installation downloads model assets. Inference runs locally. Bounded query vectors and digests remain in worker memory until eviction or restart. | Checksums validate pinned model assets. Generated claims still require human review. Do not submit credentials or confidential source. |
| Optional gateway | User tokens map to separate worker credentials. Each worker needs a distinct database and role. | [Setup and limits](docs/learning-notes/44-accounts.md). Routing does not verify database uniqueness. Revoke credentials by updating private configuration and restarting. |

## Trust boundaries

- Treat all imported text as untrusted. File selection and secret heuristics can miss sensitive material. Use public repositories you are entitled to inspect. Keep optional GitHub credentials server-side. Never put secrets in frontend environment variables.
- [Static preview](docs/PREVIEW.md) reconstructs selected HTML and CSS in an isolated frame. Repository scripts and arbitrary builds remain disabled. The optional desktop [runner](backend/app/services/isolated.py) is a separate explicit operation with a restricted environment and timeout.
- [Gateway tests](backend/tests/test_gateway.py) cover account mapping, invalid invites, request limits and header isolation. [Staging tests](backend/tests/test_staging.py) cover quota expiration and readiness. Per-process quotas reset on restart. API clients and proxies can keep logs independently of response headers.
- Before public release, verify TLS, identity revocation, storage isolation, deletion and backup retention, shared quotas, dependency updates and operational monitoring. Retest using separate real accounts. Keep the desktop service private.

## Reporting

Use a private GitHub security report if enabled, or contact the maintainer privately. Include the affected revision, component and redacted observations. Do not post credentials, repository contents or database archives in public issues. Revoke exposed credentials at their issuer before sharing any diagnostic material.
