# OrbisCraft — VPS-Deployment (Forgejo Actions + Docker + Caddy + SMTP)

Diese Anwendung läuft vollständig selbstgehostet auf einem Linux-VPS hinter **Caddy** im externen Docker-Netzwerk **`reverse-proxy`** — **ohne exposed Host-Ports**.

## 1. Automatischer Build per Forgejo Actions
Der Workflow `.forgejo/workflows/docker-publish.yml` baut bei jedem Push auf `main` (oder Tag `v*`) automatisch das Docker-Image und pusht es in deine Forgejo Container Registry:

- `git.nebendahl.eu/<benutzername>/<repo>:latest`
- `git.nebendahl.eu/<benutzername>/<repo>:sha-<commit>`

**Hinweis für private Repositories / Runner:**
- Aktiviere in Forgejo für das Repository **Actions** und **Packages (Container Registry)**.
- Falls das Standard-Token (`github.token`) keinen Schreibzugriff auf Packages hat, hinterlege in den Repo-Secrets ein Access-Token mit `write:package` unter dem Namen **`REGISTRY_TOKEN`**.
- Ist das Paket privat, melde dich auf dem VPS einmalig an:
  ```bash
  docker login git.nebendahl.eu
  ```

## 2. Voraussetzungen auf dem VPS
- Docker & Docker Compose
- Ein laufender Caddy-Container im externen Docker-Netzwerk `reverse-proxy`:
  ```bash
  docker network create reverse-proxy # falls noch nicht vorhanden
  ```

## 3. Umgebungsvariablen einrichten
```bash
cp .env.example .env
nano .env
```
Trage mindestens ein:
- `ORBISCRAFT_IMAGE=git.nebendahl.eu/<benutzername>/<repo>:latest`
- `APP_URL=https://orbiscraft.deine-domain.de`
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
- Optional `SMTP_REQUIRE_VERIFY=true`, wenn Login erst nach E-Mail-Bestätigung erlaubt sein soll.

## 4. Starten & Aktualisieren
```bash
docker compose up -d
```
Durch `pull_policy: always` zieht `docker compose up -d` automatisch das neueste von Forgejo Actions gebaute Image und startet den Container neu, falls ein Update vorliegt.

*(Optional lokal ohne Registry bauen: `docker compose -f docker-compose.build.yml up -d --build`.)*

Status & Healthcheck prüfen:
```bash
docker compose ps
docker compose logs -f orbiscraft
```

## 5. Caddy einrichten
Kopiere den Block aus `Caddyfile.example` in dein Caddyfile, passe deine Domain an und lade Caddy neu:
```bash
docker exec -w /etc/caddy caddy caddy reload
```
Caddy leitet HTTP-Requests, API-Aufrufe (`/api/*`) und Live-Multiplayer-WebSockets (`/ws`) automatisch über `reverse_proxy orbiscraft:3000` weiter.

## 6. Persistente Daten & Backups
Alle Konten (`users.json`), Sessions (`sessions.json`), Multiplayer-Welten (`rooms.json`) und Block-Änderungen (`worlds/*.json`) liegen im Docker-Volume `orbiscraft_data` (`/app/data`).
