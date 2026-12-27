# DevLens 1.0 roadmap

22 milestones tracked · v1.0 scope covers static previews and browser delivery. Framework builds and public server execution are deferred.

Help developers experience, understand, explore, run and evaluate unfamiliar software. Keep the existing repository analysis useful even when a project cannot launch.

## Completed

| Milestone | Delivered |
| --- | --- |
| 01 | Development environment and project structure |
| 02 | GitHub repository ingestion |
| 03 | Python static analysis |
| 04 | PostgreSQL snapshots |
| 05 | Dependency graph |
| 06 | Code-aware chunking |
| 07 | Embeddings and vector search |
| 08 | Retrieval-augmented repository answers |
| 09 | Retrieval evaluation and repository intelligence |
| 10 | Generation reliability and repository assistant |
| 11 | Dashboard and responsive workspace |
| 12 | Snapshot comparison, evolution and quality indicators |
| 13 | Automated review and explainable recommendations |
| 14 | [Repository health analytics and technical debt intelligence](learning-notes/14-health.md) |
| 15 | [Architecture visualization and repository reading order](learning-notes/15-architecture.md) |
| 16 | [Technology detection and automated setup diagnosis](learning-notes/16-setup.md) |
| 17 | [Local WebAssembly execution for JavaScript modules](learning-notes/17-isolation.md) · Full builds disabled |

See [the learning notes](learning-notes/) for the implementation and tests behind each milestone.

## Browser release

| Milestone | Shipped scope |
| --- | --- |
| 18 | [Static live preview](PREVIEW.md), logs, stop, expiry, diagnostics and responsive width |
| 19 | Click a supported element to inspect its HTML source range |
| 20 | [Isolation, timing, resource bounds and mapping checks](PREVIEW-TESTS.md) |
| 21 | [Public static deployment and CI](HOSTING.md). Rollback procedure documented. No separate hosted staging service or production rollback drill. |
| 22 | [Report, support matrix, viva and demo](REPORT.md) and [presentation](presentation.html) |

## Product boundaries

The original React/Vite startup goal is limited to supported static exports under the decision to keep builds off. Dynamic JSX mapping, backend startup and arbitrary installs are excluded. The public site provides analysis without exposing the local API or models. Before expanding execution, validate isolation, resource usage and rollback in staging.

## Approved application structure

Keep these 13 sidebar entries in the order shown for v1.0. Architecture replaces Dependencies. Indented items are sections or tabs within their parent screen.

~~~text
WORKSPACE
  Dashboard
  Import Repository
  History

REPOSITORY
  Overview
    Repository Summary
    Health Analytics
    Reading Order
  Live Preview
    Preview
    Inspect
    Setup
    Logs
  Code Explorer
  Architecture
    Dependency Graph
    Module Relationships
    Execution Flow
  Compare

INTELLIGENCE
  Code Review
  Search
  AI Assistant
  Evaluation

PREFERENCES
  Settings
~~~
