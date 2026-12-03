GREEN KARAOKE – UPDATE 0.2.6

Basiert auf UPDATE 0.2.2. Bestehende Musiksuche, Sprachwahl, externe Suchbuttons, Datei-Auswahl und LRC-Unterstützung bleiben erhalten.

Neu:
- YouTube-Link erkennen und, wenn möglich, im eingebetteten Player anzeigen.
- Karaoke-START zum Starten der YouTube- oder lokalen Wiedergabe.
- Kamera- und Mikrofonfreigabe.
- Videoaufnahme über MediaRecorder und lokale Speicheroption.
- Pause-Steuerung.

Wichtige technische Grenzen:
- YouTube erlaubt nicht bei jedem Video die eingebettete Wiedergabe.
- Eine normale Textpaste enthält keine Zeitmarken. Für automatische zeilenweise Synchronisierung wird eine LRC-Datei mit Zeitmarken benötigt.
- iOS-Browser erlauben der Webseite nicht, den internen Ton eines fremden YouTube-Players direkt in die Videoaufnahme einzumischen. Die Aufnahme enthält Kamera und Mikrofon; Musik aus dem Lautsprecher kann möglicherweise vom Mikrofon aufgenommen werden, ist aber nicht garantiert.
- Die Aufnahme und das Verhalten von YouTube müssen auf dem konkreten iPhone getestet werden.
- Geschützte Streams werden nicht heruntergeladen oder in MP3 umgewandelt.

Installation: Im UPDATE-TEMP entpacken und zunächst dort testen. Erst nach dem iPhone-Test die aktualisierten Dateien in den Projektordner kopieren. Den Ordner audio nicht löschen oder ersetzen.

UPDATE 0.2.6: Kamera startet getrennt vom Mikrofon (zuerst nur Video); Mikrofon wird erst bei Aufnahme angefragt. Sicherer Kontext (HTTPS) wird vor dem Kamerazugriff geprüft. Für iOS wird MP4 bevorzugt, sofern MediaRecorder es unterstützt. Koder-Vorschau kann Kamera-APIs blockieren; dann in Safari über HTTPS testen.
\nUPDATE 0.2.6: Videoaufnahme überarbeitet: einfache Mikrofonfreigabe, einzelne Kamera-/Mikrofonspuren, reduzierte Bitraten (900 kbit/s Video, 64 kbit/s Audio), 2-Sekunden-Datenblöcke und Fehlerbehandlung. Dies reduziert Speicher-/CPU-Last, garantiert aber keine MediaRecorder-Unterstützung in Koder. Wenn die native Koder-App weiterhin geschlossen wird, ist die Aufnahme-API der eingebetteten Vorschau nicht kompatibel; dann muss die Seite über HTTPS in Safari getestet bzw. die Aufnahmearchitektur geändert werden.\n