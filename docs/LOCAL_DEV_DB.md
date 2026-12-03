# Local development database (this machine)

PostgreSQL 17 was installed locally via winget (no Docker on this machine).

| Item | Value |
|---|---|
| Binaries | `C:\Program Files\PostgreSQL\17\bin` |
| Service | `postgresql-x64-17` (Running) |
| Host / port | `localhost:5432` |
| Superuser | `postgres` / `postgres` |
| App role | `ledgerly` / `change_me_in_dev` (has CREATEDB for test databases) |
| Database | `ledgerly` (owner: `ledgerly`) |
| Env file | root `.env` (gitignored) mirrors `.env.example` |

Notes:

- The current shell is **not elevated** — do not attempt to edit `pg_hba.conf` or restart the service.
- Test databases can be created/dropped by the `ledgerly` role (`CREATE DATABASE` granted), so pytest fixtures may create per-run databases.
- Connection string for the app: `postgresql+psycopg://ledgerly:change_me_in_dev@localhost:5432/ledgerly`
- Connection string for tests: same, typically to a `ledgerly_test` database created by the fixture.

This setup is development-only. Staging/production use environment-based secrets (see `.env.example` and `docs/ARCHITECTURE.md` §6).
