# Local search and two-user load trial

Start the development database, then run python load_trial.py from backend with the locked environment. Two disposable PostgreSQL databases receive two synthetic revisions each. The in-process gateway routes two concurrent clients to separate Uvicorn processes over loopback. The trial checks independent history, denial of foreign analysis IDs, expected search content and quota enforcement. It stops only the workers it launched and removes the temporary databases and roles.

Each round issues ten hybrid searches per user and excludes the first per user from timings. The second half reverses the order. Measurements include API and database time, and exclude model generation. The local trial measured the following milliseconds.

| Cache | Warm requests | Median | Maximum |
| --- | ---: | ---: | ---: |
| Off | 18 | 35.24 | 44.09 |
| On | 18 | 26.42 | 31.53 |
| On | 18 | 26.88 | 32.65 |
| Off | 18 | 53.75 | 87.67 |

The worker keeps up to 64 query vectors in memory under its existing search lock. Keys include analysis ID, embedding model and a digest of the exact question. The oldest unused entry is evicted. Results, permissions and source lines are still read from the current database. Vectors and digests can be sensitive and stay in process memory until eviction or restart. Set DEVLENS_QUERY_CACHE=off to bypass this optimization.

This is a repeated-query microbenchmark with two simultaneous users and tiny repositories. Distinct questions, large repositories and cloud traffic may behave differently. See [access setup](44-accounts.md) and [accuracy limits](44-evaluation.md).
