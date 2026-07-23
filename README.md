# 🦎 Mecha Chameleon

**Ein 3D-Multiplayer-Versteckspiel** im Browser — eine Mischung aus *Prop Hunt*,
*Hide & Seek* und *Splatoon*-Tarnung. Du steuerst ein futuristisches
Chamäleon-Roboterwesen, das seine Außenhaut einfärben und sich perfekt in der
Umgebung tarnen kann. Wer gefunden wird, wird selbst zum Sucher — bis das letzte
Chamäleon übrig bleibt.

Gebaut mit **Three.js** (vendored, kein Build-Schritt nötig), reinem
JavaScript (ES-Module) und der Web-Audio-API. Läuft komplett offline im Browser,
optimiert für **PC und Mobile**.

![Gameplay](docs/screenshot-hud.png)

---

## ▶️ Starten

Weil das Spiel ES-Module lädt, muss es über einen lokalen Webserver laufen
(nicht per Doppelklick / `file://`):

```bash
# Variante 1 (Node)
npx serve .

# Variante 2 (Python)
python3 -m http.server 8080
```

Dann im Browser öffnen: `http://localhost:8080`

> Für ein öffentliches Deployment reicht statisches Hosting (z. B. GitHub Pages,
> Netlify, Vercel) — es gibt keinen Build-Prozess. Three.js liegt lokal unter
> `vendor/three.module.js`.

---

## 🎮 Steuerung

| Taste | Aktion |
|-------|--------|
| `W A S D` | Bewegen |
| Maus | Umsehen (Third-Person-Kamera) |
| `Leertaste` | Springen |
| `Shift` | Als Verstecker schneller (dafür leichter zu entdecken) |
| `Q` | Umgebung scannen (Farbe aufnehmen) |
| `Linke Maustaste` / `F` | Außenhaut einfärben (tarnen) |
| `1` – `5` | Sucher-Fähigkeiten |
| `Esc` / `P` | Pause |

Auf Mobilgeräten erscheinen ein Joystick, Blick-Steuerung und Touch-Buttons.

---

## 🕹️ Spielprinzip

- Eine Runde startet mit einer **Versteck-Phase** — die Sucher sind eingefroren,
  die Verstecker suchen sich einen Platz und tarnen sich.
- Danach beginnt die **Jagd**. Wird ein Verstecker gefunden, verwandelt er sich
  (je nach Modus) selbst in einen Sucher — die Sucherzahl wächst stetig.
- **Tarnung schlägt Tempo:** Je besser deine Farbe zur Umgebung passt und je
  ruhiger du stehst, desto näher können Sucher kommen, ohne dich zu sehen.
  Bewegung macht dich sichtbar.

### Spielmodi
- **Classic Hide & Seek** — 1 Sucher zu Beginn, gefundene werden Sucher, der
  letzte Überlebende gewinnt.
- **Team-Modus** — Team Verstecker gegen Team Sucher.
- **Infection** — beginnt mit einem Sucher, nach und nach wird jeder infiziert.

### Verstecker
- Umgebung mit `Q` scannen → Chamäleon nimmt die dominante Farbe der Umgebung auf.
- Mit dem Farb-Pinsel (`LMB`/`F`) die Außenhaut einfärben, Farben mischen.
- Der **Tarn-Balken** zeigt live, wie gut du mit der Umgebung verschmilzt.
- Beispiele: rote Wand → rot färben · Metallboden → metallische Tarnung ·
  Pflanzen → grüne Tarnung.

### Sucher — Fähigkeiten (mit Cooldowns)
| Taste | Fähigkeit | Effekt |
|-------|-----------|--------|
| `1` | Scan | enthüllt kurz nahe Verstecker |
| `2` | Wärmebild | alle Verstecker leuchten durch |
| `3` | Markieren | markiert das anvisierte Ziel dauerhaft |
| `4` | Boost | kurzer Geschwindigkeitsschub |
| `5` | Radar-Ping | zeigt Verstecker kurz auf der Minimap |

---

## 🗺️ Maps

Drei große, handgebaute 3D-Maps mit vielen Verstecken und Tarn-Oberflächen:

- **🌆 Futuristische Stadt** — Neon-Wolkenkratzer, Hover-Fahrzeuge, Baustellen, Regen.
- **🏭 Roboter-Fabrik** — Maschinen mit Glühkernen, Förderbänder, Metallwände, Funken.
- **🌿 Dschungel-Labor** — Bäume, Büsche, Wasserbecken, Forschungsstation, Pollen.

---

## 📈 Fortschritt

XP nach jedem Match → Level-Ups schalten frei: **Skins, Farben, Pinsel**.
Seltenheiten von *Common* bis *Legendary*, u. a. **Plasma-Chamäleon**,
**Gold-Roboter**, **Tarn-Ninja** und **Cyber-Chamäleon**. Fortschritt, Statistiken
und Einstellungen werden lokal (`localStorage`) gespeichert.

---

## 🌐 Multiplayer

Die Lobby unterstützt **private Räume** (Code), **öffentliche Matches** und eine
**lokale Lobby**. Sind nicht genug echte Spieler da, füllen **taktische KI-Bots**
das Match auf — sie verstecken, tarnen, suchen und jagen eigenständig.

> Die aktuelle Version läuft vollständig clientseitig. Für echte Online-Verbindungen
> ist die Transport-Schnittstelle (`src/core/NetworkManager.js`) bereits vorbereitet
> (WebRTC für P2P/LAN & privat, WebSocket-Relay für öffentliches Matchmaking) — die
> Spiel-Logik behandelt Remote-Spieler wie zusätzliche Entities neben den Bots.

---

## 🏗️ Architektur

```
index.html                 – Einstieg, Import-Map (vendored three)
styles/main.css            – Menüs, HUD, responsives Layout, Light/Dark
vendor/three.module.js     – Three.js (lokal, offline-fähig)
src/
  main.js                  – App-Bootstrap, Match-Lebenszyklus, Pause
  config.js                – alle Tuning-Werte, Modi, Schwierigkeiten
  core/
    Engine.js              – Renderer, Szene, Kamera, Licht, Schatten, Loop
    Input.js               – Tastatur + Maus (Pointer-Lock) + Touch
    AudioManager.js        – prozedurale SFX & Ambient-Musik (Web Audio)
    NetworkManager.js      – Multiplayer-Transport-Schnittstelle (Stub)
  game/
    Game.js                – Match-Orchestrierung, Rollen, Phasen, Tagging, Ergebnis
    Player.js              – lokaler Spieler, Third-Person-Kamera, Physik, Pinsel
    Bot.js                 – KI (Verstecken- & Suchen-State-Machine)
    Chameleon.js           – prozedurales Mecha-Chamäleon-Mesh + Animationen
    Camouflage.js          – Tarn-Bewertung, Umgebungs-Farbanalyse
    Abilities.js           – Fähigkeiten & Cooldowns
    Physics.js             – Gravitation + Kollision (Kapsel vs. AABB), Line-of-Sight
    Particles.js           – Wetter & Effekte (Scan-Ringe, Treffer, Splash)
  maps/
    MapBuilder.js          – Helfer: Geometrie + Collider + Tarn-Oberflächen
    maps.js                – die drei Maps
  ui/
    Menu.js                – Menüs, Custom-Lobby, Charakterauswahl, Ergebnis
    HUD.js                 – Timer, Rollen, Tarn-Balken, Fähigkeiten, Minimap
  data/
    skins.js               – Skins, Pinsel, Farben (Seltenheiten)
    Progression.js         – XP, Level, Unlocks, Statistiken (localStorage)
```

### Technische Merkmale
- Third-Person-Kamera mit Kollisions-Abstand.
- Kapsel-vs-AABB-Physik mit Gravitation, Sprüngen & Line-of-Sight-Prüfung.
- Prozedural gebautes, animiertes Chamäleon (unabhängige Augen-Türme, Laufzyklus,
  gekringelter Schwanz, glühende Mech-Panele) inkl. Farbwechsel für die Tarnung.
- Weiche Schatten (PCF), HDR-Tonemapping, Fog, Wetter-Partikel.
- Automatische Qualitätsreduktion auf Mobilgeräten.
- Prozedurale Sounds & Musik ohne externe Audiodateien.

---

## 🔧 Anpassen

Fast alle Spielwerte liegen zentral in `src/config.js` — Bewegungstempo,
Kamera, Tarn-Parameter, Fähigkeiten-Cooldowns, Rundenzeiten, Bot-Schwierigkeit.
Neue Skins/Farben/Pinsel: `src/data/skins.js`. Neue Map: eine `build`-Funktion
in `src/maps/maps.js` ergänzen und in `MAPS` registrieren.

---

## Lizenz
MIT. Three.js © Three.js-Authors (MIT).
