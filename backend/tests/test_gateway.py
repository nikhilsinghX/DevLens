from hashlib import sha256

import httpx
import pytest
from fastapi.testclient import TestClient

from app.gateway import create_app


def config():
    return [
        {
            "digest": sha256((letter * 43).encode()).hexdigest(),
            "port": port,
            "invite": letter.upper() * 43,
        }
        for letter, port in [("a", 8201), ("b", 8202)]
    ]


@pytest.mark.parametrize("field", ["digest", "invite", "port"])
def test_duplicate(field):
    accounts = config()
    accounts[1][field] = accounts[0][field]
    with pytest.raises(ValueError):
        create_app(accounts)


def test_private_routing():
    def upstream(r):
        assert r.url.host == "127.0.0.1"
        assert "cookie" not in r.headers and "x-user" not in r.headers
        assert (
            r.headers["Authorization"]
            == "Bearer " + ("A" if r.url.port == 8201 else "B") * 43
        )
        if r.url.path.endswith("/runtime"):
            raise httpx.ConnectError("private")
        return httpx.Response(
            200,
            json=[r.url.port, r.url.query.decode()],
            headers={"set-cookie": "id=secret"},
        )

    with TestClient(create_app(config(), transport=httpx.MockTransport(upstream))) as c:
        path = "/api/v1/repositories?limit=5"
        for key in ("", "A" * 43, "z" * 43):
            assert (
                c.get(path, headers={"Authorization": "Bearer " + key}).status_code
                == 401
            )
        for key, port in [("a", 8201), ("b", 8202)]:
            c.headers.update(
                {
                    "Authorization": "Bearer " + key * 43,
                    "X-User": "other",
                    "Cookie": "x=y",
                }
            )
            r = c.get(path)
            assert r.json() == [port, "limit=5"]
            assert (
                "set-cookie" not in r.headers
                and r.headers["cache-control"] == "no-store"
            )
            assert c.post(path, content=b"x" * 16385).status_code == 413
            assert c.get("/api/v1/runtime").status_code == 503
            assert c.get("/admin").status_code == 404
