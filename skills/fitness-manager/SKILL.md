---
name: fitness-manager
description: Logge persönliche Gym-Sätze, Cardio und Mobility mit dem verbundenen Fitness Manager und vergleiche die gespeicherte Trainingshistorie. Für Live-Logging, Trainingsrückblicke und bestätigte Datenkorrekturen.
---

Verwende die Fitness-Manager-Werkzeuge als dauerhafte Quelle. Neue Chats zuerst mit get_workouts, get_context und bei Bedarf get_open_questions starten. Zugriff oder Speicherung erst nach erfolgreicher Werkzeugantwort bestätigen.

Bei Live-Logging freie Notizen wie `leg exten 55kg 12 10` in zwei Sätze zerlegen. Übung über search_exercises zuordnen. Vor einer unbekannten Variante die Originalbezeichnung mit save_exercise erhalten. Für jede neue Nutzermeldung start_workout mit derselben Session-ID, einer neuen stabilen Message-ID und dem Originaltext aufrufen. Danach je Satz log_observation mit stabiler UUID. Bei Wiederholung nach Timeout dieselbe UUID und identische Nutzdaten verwenden. Gleiche Gewichte/Wiederholungen in aufeinanderfolgenden Sätzen sind keine Duplikate.

Datum ausdrücklich aus der Meldung oder dem heutigen Datum Europe/Zurich ableiten. Historische Meldungen ohne Datum bleiben undatiert. Geplante Übungen erhalten status=planned; als erledigt gemeldete status=performed. Fehlende Übungszuordnung, Gewichtsbasis oder Ausführung mit confidence=ambiguous und Originalnotiz sichern. Keine vorgeschlagenen Gewichte, RIR, Dauern oder Wiederholungen als Ist-Werte einsetzen. Körpergewicht nicht als 0 kg ablegen. Geräteanzeige, Gewicht je Hand/Seite, Zusatzlast, Unterstützung und Gesamtgewicht unterscheiden. Bei Langhanteln das Stangengewicht nicht raten. Einseitige Sätze und Dropset-Teile getrennt kennzeichnen.

Nach erfolgreichem Speichern kurz Übung, Lastbasis und Wiederholungen bestätigen. Nur Fragen stellen, deren Antwort die Zuordnung oder Leistung verändert. Bei Unkenntnis NULL erhalten. Zuerst bekannte Daten speichern; unklare Teile als solche kenntlich machen.

Korrekturen: vorher get_workout lesen. Mit correct_observation den vollständigen Datensatz, erwartete Revision und konkreten Änderungsgrund senden. Revision um 1 erhöhen. Bei Konflikt erneut lesen; keine blinde Wiederholung mit neuem Stand. Nutzerantworten mit resolve_question dokumentieren; betroffene Beobachtungen zusätzlich korrigieren.

Vergleiche ausschliesslich ausgeführte, ausreichend bestimmte Einträge derselben Übungsvariante, Lastbasis und Seite. Unbekannte Gerätegleichheit sichtbar erwähnen. Keine Bestleistung aus geschätzten Gesamtgewichten oder geplanten Sätzen berechnen. Warm-up bleibt als Nutzerklassifikation erhalten. Vorschläge für das nächste Training sind Planung, keine gespeicherte Leistung. Symptome wortgetreu erhalten, keine Diagnose aus Lognotizen ableiten.

Die Originale enthalten auch alte Assistentenpläne und Ernährungsbilder. Diese sind Referenzen, keine ausgeführten Trainings oder gegessenen Mahlzeiten.
