"""Manage a private development cluster using installed PostgreSQL binaries."""

import argparse
import json
import os
import secrets
import subprocess
from pathlib import Path

import psycopg
from psycopg import sql

HOME = Path(__file__).resolve().parents[1] / ".local"
DATA = HOME / "postgres"
CREDS = HOME / "roles.json"
BIN = Path(os.getenv("PG_BIN", r"C:\Program Files\PostgreSQL\18\bin"))
PORT = 55432


def pg(program, *args, **options):
    return subprocess.run(
        [str(BIN / program), "-D", str(DATA), *args], check=True, **options
    )


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["setup", "start", "stop", "status"])
    action = parser.parse_args().action
    if action in ("stop", "status"):
        pg("pg_ctl", action)
        return
    if action == "setup":
        HOME.mkdir(exist_ok=True, mode=0o700)
        if not CREDS.exists():
            if DATA.exists():
                raise SystemExit(
                    "Existing cluster without credentials. Restore roles.json."
                )
            with CREDS.open("x") as f:
                json.dump(
                    {
                        name: secrets.token_hex(32)
                        for name in ("dl_admin", "dl_owner", "dl_app")
                    },
                    f,
                )
        roles = json.loads(CREDS.read_text())
        if not DATA.exists():
            password_file = HOME / "init-password"
            with password_file.open("x") as f:
                f.write(roles["dl_admin"])
            try:
                pg(
                    "initdb",
                    "-U",
                    "dl_admin",
                    "--pwfile",
                    str(password_file),
                    "-A",
                    "scram-sha-256",
                    "-E",
                    "UTF8",
                    "--locale=C",
                )
            finally:
                password_file.unlink()
            with (DATA / "postgresql.conf").open("a") as f:
                f.write(f"\nlisten_addresses = '127.0.0.1'\nport = {PORT}\n")
    if not (DATA / "PG_VERSION").exists():
        raise SystemExit("Run local_db.py setup first.")
    if not (DATA / "postmaster.pid").exists():
        pg(
            "pg_ctl",
            "start",
            "-w",
            "-l",
            str(HOME / "postgres.log"),
            "-o",
            f"-h 127.0.0.1 -p {PORT}",
        )
    if action == "start":
        return
    with psycopg.connect(
        host="127.0.0.1",
        port=PORT,
        user="dl_admin",
        password=roles["dl_admin"],
        dbname="postgres",
        autocommit=True,
    ) as conn:
        if (
            Path(conn.execute("SHOW data_directory").fetchone()[0]).resolve()
            != DATA.resolve()
        ):
            raise SystemExit("Unexpected cluster.")
        for name in ("dl_owner", "dl_app"):
            if not conn.execute(
                "SELECT 1 FROM pg_roles WHERE rolname=%s", (name,)
            ).fetchone():
                conn.execute(
                    sql.SQL("CREATE ROLE {} LOGIN PASSWORD {}").format(
                        sql.Identifier(name), sql.Literal(roles[name])
                    )
                )
        for name in ("devlens", "devlens_test"):
            db = sql.Identifier(name)
            if not conn.execute(
                "SELECT 1 FROM pg_database WHERE datname=%s", (name,)
            ).fetchone():
                conn.execute(sql.SQL("CREATE DATABASE {} OWNER dl_owner").format(db))
            conn.execute(sql.SQL("REVOKE ALL ON DATABASE {} FROM PUBLIC").format(db))
            conn.execute(sql.SQL("GRANT CONNECT ON DATABASE {} TO dl_app").format(db))
    print("Local databases ready. Run migrations before using the API.")


if __name__ == "__main__":
    main()
