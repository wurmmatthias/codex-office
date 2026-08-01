# Codex Office

Codex Office visualisiert lokale Codex-Sessions als animierte Personen in einem kleinen Three.js-Büro. In V1 stehen zwei Arbeitsplätze auf einer grauen Fläche zur Verfügung. Öffnet Codex eine Session, erscheint eine Person im Idle-Zustand. Während eines Tasks läuft sie zum Arbeitsplatz; Freigaben, Abschluss und Fehler werden als eigene Zustände dargestellt.

Die Anwendung läuft vollständig lokal. Es werden keine Daten an einen externen Dienst gesendet.

## Enthaltene Funktionen

- Angular 21 und Three.js
- zwei animierte GLB-Charaktere
- zwei Instanzen des bereitgestellten Standing-Desk-Modells
- Zustände für Idle, Arbeit, Freigabe, Abschluss und Fehler
- Laufzeitanzeige direkt über der Person
- anklickbare Personen mit Task, aktueller Aktivität und Arbeitsprotokoll
- lokale Codex-Lifecycle-Anbindung über Projekt-Hooks
- Demo-Modus ohne laufende Codex-Session
- responsive Oberfläche für kleinere Fenster

## Voraussetzungen

- Node.js 22 oder neuer
- npm
- optional: Codex CLI oder Codex Desktop für die Live-Anbindung

## Installation

Im Projektverzeichnis:

```powershell
npm install
```

## Entwicklung starten

```powershell
npm run dev
```

Danach im Browser öffnen:

```text
http://localhost:4200
```

Der Entwicklungsmodus startet gleichzeitig die Angular-Oberfläche und die lokale Codex-Bridge. Änderungen an der Oberfläche werden automatisch übernommen.

## Produktionsmodus lokal starten

```powershell
npm start
```

Dieser Befehl erstellt zuerst den optimierten Angular-Build und startet anschließend den lokalen Server unter:

```text
http://127.0.0.1:4600
```

Ein bereits erstellter Build kann ohne erneuten Build gestartet werden:

```powershell
npm run serve
```

## Demo verwenden

1. Anwendung starten.
2. Oben rechts **Demo starten** auswählen.
3. Die zwei Personen wechseln automatisch zwischen Idle, Arbeit, Freigabe und Abschluss.
4. Eine Person oder ihre Karte anklicken, um Task und Arbeitsprotokoll zu sehen.
5. Mit **Demo beenden** werden die Demo-Personen wieder entfernt.

## Mit Codex verbinden

Die Datei `.codex/hooks.json` enthält lokale Lifecycle-Hooks für dieses Projekt. Sie übermitteln Ereignisse ausschließlich an `127.0.0.1:4600`.

1. Codex Office mit `npm run dev` oder `npm start` starten.
2. Eine neue Codex-Session im Stammverzeichnis dieses Repositories öffnen.
3. In der Codex CLI `/hooks` aufrufen.
4. Die Hooks aus `.codex/hooks.json` prüfen und als vertrauenswürdig bestätigen.
5. Falls Codex dazu auffordert, die Session neu öffnen.
6. Einen Task an Codex senden.

Folgende Ereignisse werden dargestellt:

| Codex-Ereignis | Darstellung |
| --- | --- |
| `SessionStart` | Person erscheint und ist idle |
| `UserPromptSubmit` | Person läuft zum Arbeitsplatz |
| `PreToolUse` / `PostToolUse` | aktuelle Aktivität und Arbeitsprotokoll werden aktualisiert |
| `PermissionRequest` | gelber Wartezustand |
| `Stop` | grüner Abschluss- oder roter Fehlerzustand, danach Rückkehr zu idle |
| `SessionEnd` | Person verlässt das Office |

Die Hook-Bridge ist absichtlich fehlertolerant: Ist Codex Office nicht geöffnet, läuft Codex ohne Unterbrechung weiter.

## Bedienung der 3D-Szene

- linke Maustaste ziehen: Kamera drehen
- Mausrad: zoomen
- Person oder Statuskarte anklicken: Details öffnen
- Details mit `×` schließen

## Datenschutz und Umfang von V1

Die Detailansicht zeigt den Nutzerauftrag, Werkzeugaktivitäten und kurze lokale Ereigniszusammenfassungen. Sie zeigt keinen privaten oder vollständigen internen Gedankengang des Modells. Häufige Token-, Passwort- und API-Key-Muster werden vor der Darstellung maskiert.

V1 beobachtet Sessions, die mit den Projekt-Hooks gestartet wurden. Eine bereits vor Aktivierung der Hooks laufende Session erscheint erst nach einem neuen Lifecycle-Ereignis oder einem Neustart der Session.

## Assets

Die bereitgestellten Dateien werden direkt aus dem Ordner `assets` in den Build übernommen:

```text
assets/characters/man.glb
assets/characters/woman.glb
assets/props/standingdesk.glb
```

Die Modelle werden beim Laden automatisch auf einen gemeinsamen Maßstab gesetzt. Verwendete Animationen werden anhand ihrer Namen ausgewählt, darunter Idle, Walk/Walking, Standing und Clapping.

## Weitere Befehle

```powershell
npm run build
npm test
```

## Fehlerbehebung

### Oberfläche meldet „Bridge offline“

Prüfen, ob der lokale Server läuft. Im Entwicklungsmodus muss `npm run dev` verwendet werden, nicht nur `ng serve`.

### Die Personen erscheinen nicht bei einer Codex-Session

- Codex muss im Stammverzeichnis dieses Repositories gestartet worden sein.
- Die Projekt-Hooks müssen über `/hooks` als vertrauenswürdig bestätigt sein.
- Nach der ersten Bestätigung kann ein Neustart der Codex-Session erforderlich sein.

### Port 4600 ist bereits belegt

Ein anderer Port kann über `CODEX_OFFICE_PORT` gesetzt werden. Derselbe Wert muss für Office-Server und Codex-Prozess gelten. Im Entwicklungsmodus muss zusätzlich das Ziel in `proxy.conf.json` angepasst werden.
