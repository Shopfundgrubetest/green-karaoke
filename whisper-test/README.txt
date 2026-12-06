GREEN KARAOKE – WHISPER iPHONE TEST

Diese Testseite ist separat vom Haupt-Karaoke-Frontend.

Funktionen:
- YouTube-Karaoke-Video über den offiziellen eingebetteten Player laden.
- Mikrofonaufnahme auf dem iPhone starten und beenden.
- Whisper.cpp Single-Thread WebAssembly im Browser verwenden.
- Das mehrsprachige Tiny-Q5_1-Modell (ca. 31 MB) einmalig laden und lokal im Browser zwischenspeichern.
- Die aufgenommene Stimme lokal transkribieren und den erkannten Text anzeigen/kopieren.

Wichtige Grenzen:
- iOS/Safari gibt den internen Ton des YouTube-Players nicht direkt an die Webseite weiter.
- Whisper verarbeitet nur den Ton, den das iPhone-Mikrofon aufnimmt. Musik aus dem Lautsprecher kann je nach Gerät und Umgebung mit aufgenommen werden; das ist nicht garantiert.
- Die Transkription startet nach Ende der Aufnahme; diese erste Testversion bietet noch keine Live-Untertitelung.
- Die erste iPhone-Prüfung sollte mit einer kurzen Aufnahme von 10–20 Sekunden erfolgen.
- Mikrofonzugriff benötigt HTTPS und eine ausdrückliche Browserfreigabe.
- Das Modell wird von Hugging Face geladen; danach erfolgt die Erkennung lokal und ohne bezahlte API.

Technik:
- Die Single-Thread WASM-Dateien stammen aus dem erfolgreichen GitHub Actions Build.
- Runtime-Dateien liegen unter whisper.wasm/, passend zu den Script-Pfaden der Testseite.
- Haupt-App und main bleiben unverändert.
