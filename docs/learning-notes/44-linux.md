# M44.1–44.2 · Free hosting feasibility and Linux packaging

## Decision

Keep the browser edition live while the full application runs locally. The Linux trial below creates no hosted resources. The proposed [Spaces CPU Basic](https://huggingface.co/docs/hub/spaces-overview) and [Neon Free](https://neon.com/pricing) combination needs a connectivity test before we choose it. A static frontend cannot keep a shared invite secret. Never insert a staging token in browser code.

## Trace the build

1. Use backend as the Docker build context. The ignore file excludes the local Python environment, test data and credentials. The Dockerfile explicitly copies application code and migration files. The Windows desktop keeps its original Python 3.13 wheel.
2. The first Linux wheel matched its published digest but required musl. Debian uses glibc. A checksum tells us that we received the intended bytes. Only the import test caught the binary incompatibility. On x86-64 Linux, uv now selects the pinned source archive and CMake builds a CPU library on Debian. GGML_NATIVE is disabled so the library does not assume the build machine's exact CPU.
3. The runtime stage copies the virtual environment at the same absolute path. Compilers stay in the builder. The API runs as a non-root user on port 7860 with one worker. The runtime target deliberately lacks model weights. Its import check loads native libraries before any visitor gets a response.
4. In GitHub Actions, the database and API share a temporary internal Docker network with no published ports. A disposable owner applies Alembic migrations. A separate application role reads history. The smoke test expects 401 without an invite and an empty history with one. These are synthetic CI secrets generated inside the runner.
5. The inference stage adds the chunk tokenizer, MiniLM and Qwen. Its optional manual workflow builds the larger image and checks model loading with outbound networking disabled. A regular push does not run this extra download. Neither step publishes the image.

## Reproduce on Linux with Docker

From the repository root, build the lightweight trial first.

```sh
docker build --target runtime -t devlens-trial backend
docker build --target inference -t devlens-inference backend
docker run --rm --network none devlens-inference python -c "from app.ai import embeddings, rag; assert embeddings.embed(['test']).shape == (1, 384); rag.model().close()"
```

See [the workflow](../../.github/workflows/linux.yml) for the database test and [the Windows rehearsal](44-rehearsal.md) for two separate trial profiles, restart checks and citation validation.

## What still blocks the free cloud release

- Provider access and cost controls. No authenticated Hugging Face or Neon project was available for this trial. Check allowance exhaustion behavior and reject paid upgrades or metered overages. Never use a keep-alive to defeat free-tier sleep.
- Connectivity. A PostgreSQL URL uses a database wire protocol. Spaces restricts outbound ports. An HTTPS data service needs an explicit adapter for the existing SQLAlchemy transactions. Merely changing the port to 443 will not translate the protocol. Another design is to put only the model service on Spaces and keep SQL on a separate API host with PostgreSQL access. Verify host quotas first.
- Identity. The trial uses one invite per process and database. A shared public service needs server-managed sessions and authorization for every snapshot, comparison, cache and background task.
- Operations. Measure CPU latency, memory, cold starts, storage growth and concurrent users on the actual provider. Verify retention, backup recovery, rollback and laptop-offline use before switching traffic.
