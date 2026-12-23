# DevLens milestone workflow

For every completed milestone in this repository, without waiting for a separate push request:

1. Review the working tree and separate unrelated changes. Keep secrets, machine-specific notes, generated files and private materials out of Git.
2. Run the applicable checks in README.md. Document what was tested and any remaining limitations.
3. Stage only reviewed milestone files. Inspect the staged diff and run git diff --cached --check.
4. Make meaningful commits for independent changes at their actual completion time. Never backdate, fabricate activity or include empty commits.
5. Push to the configured GitHub upstream when checks pass. Never force-push or overwrite remote work. If blocked, preserve the local commits and explain why.
6. Verify the remote branch tip against the local commit and report the commit link and test results.
