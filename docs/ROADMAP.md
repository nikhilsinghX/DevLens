# DevLens 1.0 roadmap

13 complete · 9 remaining · 22 total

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

See [the learning notes](learning-notes/) for the implementation and tests behind each milestone.

## Approved work

| Milestone | Deliverable | How to verify completion |
| --- | --- | --- |
| 14 | Repository health analytics in Overview | Trace each indicator to measured evidence, explain thresholds and show unavailable data explicitly. Test sparse snapshots and compare changes over time. |
| 15 | Architecture visualization and reading order | Extend Dependencies with entry points, module relationships and a suggested reading sequence. Link to files and distinguish observed links from inferences. |
| 16 | Stack detection and setup diagnosis | Identify supported runtimes, package managers, start commands and missing configuration without executing code. Test ambiguous and unsupported projects. |
| 17 | Isolated execution engine | Verify isolation from host files, credentials and private services, restricted networking, resource caps, timeouts and cleanup before enabling untrusted builds. |
| 18 | Live Preview and startup diagnostics | Launch supported static and React/Vite projects on a separate preview origin. Test interaction, stop, expiry and actionable errors with sanitized logs. |
| 19 | UI-to-Code Explorer | Select an element in a supported preview and open the corresponding component and source range. Measure mapping accuracy on known examples and show uncertain or unavailable matches. |
| 20 | Security, reliability, performance and evaluation | Document launch success, latency, isolation tests, mapping accuracy, failure recovery and resource usage across a declared test set. |
| 21 | Production deployment and CI/CD | Automate checks and deploy a staging build. Verify rollback and preview isolation before enabling public execution. |
| 22 | Academic and portfolio release | Publish the tested support matrix, setup guide, architecture diagrams, evaluation results, report, presentation and demo for v1.0. |

## Product boundaries

Live Preview is the only new top-level screen planned. Preview, Inspect, Setup and Logs share that screen. Health belongs in Overview and architecture extends the graph. Setup instructions must remain available when execution is unsupported.

Start with static sites and selected React/Vite configurations. Full-stack execution depends on separate validation of service isolation, database provisioning and cost. Never supply platform credentials to imported code. Track completion by verified deliverables. Milestone counts do not estimate effort.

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
