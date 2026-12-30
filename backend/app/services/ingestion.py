"""Bounded, read-only GitHub ingestion. Repository paths never become local paths."""

import asyncio
import os
import re
from urllib.parse import quote

import httpx
from pydantic import BaseModel, Field, field_validator

from app.services.analysis import analyze_snapshot

MAX_FILES, MAX_FILE, MAX_TOTAL = 200, 250_000, 5_000_000
IGNORE = {
    ".git",
    ".venv",
    "venv",
    "node_modules",
    "__pycache__",
    "dist",
    "build",
    ".next",
    ".env",
}
SECRET = re.compile(
    r"-----BEGIN [\w ]*PRIVATE KEY-----|(?:gh[pousr]_|github_pat_|sk-)[\w-]{20,}|(?:password|api_key|secret|token)\s*[:=]\s*['\"][^'\"]{8,}",
    re.IGNORECASE,
)


class Submission(BaseModel):
    url: str = Field(max_length=256)

    @field_validator("url")
    @classmethod
    def normalize(cls, value: str) -> str:
        url = value.strip().removesuffix("/").removesuffix(".git")
        if not re.fullmatch(
            r"https://github\.com/[a-zA-Z0-9][a-zA-Z0-9-]{0,38}/[a-zA-Z0-9_.-]{1,100}",
            url,
        ) or url.split("/")[-1] in (".", ".."):
            raise ValueError("Use https://github.com/owner/repository")
        return url


class ImportFailure(Exception):
    pass


def skip_reason(item: dict) -> str:
    path = item["path"].lower()
    parts = path.split("/")
    if item.get("mode") not in ("100644", "100755") or item["type"] != "blob":
        return "Link or submodule"
    if (
        any(p in IGNORE or p in ("", ".", "..") or p.startswith(".env.") for p in parts)
        or "\\" in path
    ):
        return "Excluded path"
    if parts[-1] not in {
        "package.json",
        ".nvmrc",
        ".python-version",
    } and not path.endswith(
        (
            ".py",
            ".md",
            ".txt",
            ".toml",
            ".html",
            ".css",
            ".js",
            ".jsx",
            ".ts",
            ".tsx",
            ".mjs",
            ".cjs",
        )
    ):
        return "Unsupported format"
    if not 0 <= item["size"] <= MAX_FILE:
        return "File size limit"
    return ""


async def read(client, path, raw=False):
    accept = "application/vnd.github.raw+json" if raw else "application/vnd.github+json"
    async with client.stream("GET", path, headers={"Accept": accept}) as response:
        status = response.status_code
        if status == 429 or (
            status == 403
            and (
                response.headers.get("x-ratelimit-remaining") == "0"
                or "retry-after" in response.headers
            )
        ):
            raise ImportFailure(
                "GitHub rate limit reached. Retry later or configure GITHUB_TOKEN."
            )
        if status in (404, 409):
            raise ImportFailure(
                "Repository or revision unavailable. Check visibility and ensure it has commits."
            )
        if status == 401:
            raise ImportFailure("Check the server's GITHUB_TOKEN.")
        if status != 200:
            raise ImportFailure(
                f"GitHub returned HTTP {status}. Check the canonical URL or retry later."
            )
        data = bytearray()
        async for chunk in response.aiter_bytes():
            if len(data) + len(chunk) > (MAX_FILE if raw else 8_000_000):
                raise ImportFailure("GitHub response exceeds the size limit.")
            data.extend(chunk)
        if raw:
            return bytes(data)
        import json

        return json.loads(data)


async def ingest(run, sources, transport=None):
    headers = {"User-Agent": "DevLens/0.2"}
    token = os.getenv("GITHUB_TOKEN") if transport is None else None
    if token:
        headers["Authorization"] = f"Bearer {token}"
    base = "https://api.github.com/repos/" + run["repository"] + "/"
    async with httpx.AsyncClient(
        base_url=base,
        transport=transport,
        headers=headers,
        timeout=15,
        follow_redirects=False,
    ) as client:
        run["status"] = "resolving"
        meta = await read(client, base.rstrip("/"))
        if meta["private"] or meta.get("visibility", "public") != "public":
            raise ImportFailure("Only public repositories are supported.")
        branch = meta["default_branch"]
        run.update(branch=branch, language=meta.get("language"))
        head = (await read(client, "branches/" + quote(branch, safe="")))["commit"]
        run.update(commit=head["sha"], status="listing")
        tree = await read(
            client, "git/trees/" + head["commit"]["tree"]["sha"] + "?recursive=1"
        )
        if tree["truncated"] or len(tree["tree"]) > 10000:
            raise ImportFailure(
                "Tree incomplete or over 10,000 entries. Choose a smaller repository."
            )
        entries = [i for i in tree["tree"] if i["type"] != "tree"]
        run.update(total=len(entries), status="downloading")
        reserved = 0
        selected = []
        for item in entries:
            reason = skip_reason(item)
            if not reason and (
                len(selected) >= MAX_FILES or reserved + item["size"] > MAX_TOTAL
            ):
                reason = "Snapshot limit"
            if reason:
                run["skipped"].append({"path": item["path"], "reason": reason})
            else:
                selected.append(item)
                reserved += item["size"]
        run["selected"] = len(selected)
        for item in selected:
            data = await read(client, "git/blobs/" + item["sha"], True)
            if len(data) != item["size"]:
                raise ImportFailure("Blob size mismatch. Retry the import.")
            try:
                text = data.decode("utf-8-sig")
                reason = (
                    "Binary content"
                    if "\x00" in text
                    else "Possible credential"
                    if SECRET.search(text)
                    else ""
                )
            except UnicodeDecodeError:
                reason = "Invalid UTF-8"
            path = item["path"]
            if reason:
                run["skipped"].append({"path": path, "reason": reason})
            else:
                sources.append(text)
                run["files"].append(
                    {
                        "id": len(sources) - 1,
                        "path": path,
                        "bytes": len(data),
                        "lines": len(text.splitlines()),
                        "sha": item["sha"],
                    }
                )
            run["processed"] += 1
        await analyze_snapshot(run, sources)
        run["status"] = "ready"


async def execute(run, sources, transport=None):
    try:
        async with asyncio.timeout(300):
            await ingest(run, sources, transport)
        return
    except asyncio.CancelledError:
        # Never expose a half-downloaded snapshot, even when the task is cancelled.
        run.pop("_reports", None)
        sources.clear()
        run.update(status="failed", error="Import cancelled.", files=[])
        raise
    except ImportFailure as exc:
        message = str(exc)
    except (httpx.TimeoutException, TimeoutError):
        message = "Import timed out. Retry with a smaller repository."
    except httpx.RequestError:
        message = "GitHub connection failed. Check network access."
    except Exception:  # noqa: BLE001 - finalize the job without exposing response data
        message = "Unexpected import failure. Check the repository and retry."
    run.pop("_reports", None)
    sources.clear()
    run.update(status="failed", error=message, files=[])
