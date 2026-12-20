# OrbisCraft — VPS-Deployment (Docker + Caddy + SMTP)

Diese Anwendung läuft vollständig selbstgehostet auf einem Linux-VPS hinter **Caddy** im externen Docker-Netzwerk **`reverse-proxy`** — **ohne exposed Host-Ports**.

## 1. Voraussetzungen
- Docker & Docker Compose
- Ein laufender Caddy-Container im externen Docker-Netzwerk `reverse-proxy`:
  ```bash
  docker network create reverse-proxy # falls noch nicht vorhanden
  ```

## 2. Umgebungsvariablen einrichten
```bash
cp .env.example .env
nano .env
```
Trage mindestens ein:
- `APP_URL=https://orbiscraft.deine-domain.de`
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
- Optional `SMTP_REQUIRE_VERIFY=true`, wenn Login erst nach E-Mail-Bestätigung erlaubt sein soll.

## 3. Starten
```bash
docker compose up -d --build
```
Status & Healthcheck prüfen:
```bash
docker compose ps
docker compose logs -f orbiscraft
```

## 4. Caddy einrichten
Kopiere den Block aus `Caddyfile.example` in dein Caddyfile, passe deine Domain an und lade Caddy neu:
```bash
docker exec -w /etc/caddy caddy caddy reload
```
Caddy leitet HTTP-Requests, API-Aufrufe (`/api/*`) und Live-Multiplayer-WebSockets (`/ws`) automatisch über `reverse_proxy orbiscraft:3000` weiter.

## 5. Persistente Daten & Backups
Alle Konten (`users.json`), Sessions (`sessions.json`), Multiplayer-Welten (`rooms.json`) und Block-Änderungen (`worlds/*.json`) liegen im Docker-Volume `orbiscraft_data` (`/app/data`).
