# Fitness Manager

Privater MCP-Server für Gym-Training mit PostgreSQL/Neon. Der Quellcode darf öffentlich sein; persönliche Exporte und DATABASE_URL gehören nicht in Git.

## Start

Node.js 22 oder neuer. `npm ci` nach vorhandenem package-lock.json, sonst `npm install`. DATABASE_URL serverseitig setzen. `npm start` startet den lokalen MCP-Server über stdio. Es wird kein öffentlicher Port geöffnet. Der Prozess wird vom MCP-Client gestartet; in dessen Konfiguration command=`node`, args=[absoluter Pfad zu src/server.mjs] und die geheime Umgebungsvariable DATABASE_URL hinterlegen. Die tatsächliche Einrichtung im jeweiligen Client ist ein eigener Schritt; dieses Repository behauptet keine bereits installierte Verbindung.

## Import

`npm run import -- /pfad/fitness_manager.json` legt das eigene Schema `fitness` an und importiert Nachrichten, Sessions, Übungen, Beobachtungen, Fragen, Kontext und Bildtranskriptionen. Originalbilder bleiben im Download-Paket. Kein Zugriff auf Recipe-Manager-Tabellen. Wiederholte IDs werden nicht dupliziert; anschliessend wird jede importierte Zeile inhaltlich verglichen. Bei bestehendem abweichendem Inhalt wird ein Konflikt gemeldet, keine stille Überschreibung. Vorhandene DB-Einträge ausserhalb der Import-IDs bleiben erhalten.

Die Migration ist für Schema-Version 1. Spätere Schemaänderungen brauchen explizite Migrationen. Bei einem Importkonflikt keine neue ID erfinden: Ursache prüfen und eine protokollierte Korrektur anwenden. Ein fehlgeschlagener Vergleich kann bedeuten, dass konfliktfreie neue Zeilen bereits importiert wurden; der Wiederholungsimport ist idempotent.

## Datenmodell

`messages` erhält Originaltext und Zeitstempel; `sessions` enthält Datum samt Herkunft; `exercises` trennt Varianten und Synonyme; `observations` enthält Satz-/Aktivitätswerte mit Fremdschlüsseln, Lastbasis, Seite, Status, Rohtext und Unsicherheit. `questions` dokumentiert Rückfragen, `context` Ziele und Originalkontext, `assets` die Bildtranskriptionen. `audit` erhält vor jeder Satzkorrektur die vorige Fassung. Unbekannt bleibt NULL. Ein Abschnitt ist nicht zwingend ein einzelner Trainingstag.

CSV: UTF-8 mit BOM, Komma als Trennzeichen, Punkt als Dezimalzeichen. Leerfelder bedeuten fehlende Werte; JSON ist für verlustfreien Import massgeblich. CSV als Daten importieren, nicht als Formeln ausführen. Keine pauschale Addition von Lasten verschiedener Geräte oder je-Hand-/Gesamtangaben.

## Werkzeuge

Lesen: get_workouts, get_workout, get_exercise_history, search_exercises, get_open_questions, get_context.
Schreiben: start_workout, save_exercise, log_observation, correct_observation, resolve_question.
Eingaben werden validiert und SQL-Werte parametrisiert. Kein Werkzeug akzeptiert beliebiges SQL. Lokaler stdio-Zugriff setzt einen vertrauenswürdigen Client und eine geschützte Prozessumgebung voraus. Für Hosting und einen entfernten ChatGPT-Connector sind ein eigener authentifizierter HTTPS-Transport, Hosting-Ziel und Zugangskonfiguration nötig; das ist hier nicht als öffentlich erreichbarer Dienst aktiviert.

## Vergleich mit Recipe Manager

Der verbundene Recipe-Manager bietet fachliche Tools für Rezepte, Plan und tatsächliche Mahlzeiten sowie idempotente Ereignisse. Fitness Manager übernimmt die Trennung von Plan und Ist, stabile Ereignis-IDs und unbekannte Werte. Kochbestätigung wird nicht pauschal auf jede explizite Trainingsmeldung übertragen: gemeldete absolvierte Sätze können direkt gespeichert werden. Ein vorgeschlagenes Training bleibt geplant.

Das am 07.12.2026 gelesene recipe-manager-README beschreibt dagegen noch ein Node/TypeScript-Startgerüst mit Health-Endpunkten und pg.Pool; das ist nicht als Beweis für die Implementierung aller verbundenen Plugin-Tools zu verstehen. Fitness Manager verwendet Neon HTTP und MCP stdio mit der unterstützten SDK-v1-Linie. Die Unterschiede sind bewusst dokumentiert.

Quellen: [Recipe Manager](https://github.com/Elias-Martinelli/recipe-manager), [Neon-Treiber](https://neon.com/docs/serverless/serverless-driver), [MCP SDK v1](https://github.com/modelcontextprotocol/typescript-sdk/tree/v1.x).

## Prüfung

`npm test` prüft Eingabeinvarianten. Zusätzlich sind Import/Retry, Fremdschlüssel, JSON-/SQLite-Gleichheit und ein MCP-Client-Rundlauf am konkreten Datenstand zu prüfen. Der Export enthält den tatsächlichen Prüfbericht; Quellcode allein ist kein Nachweis eines erfolgreichen Neon-Imports.
