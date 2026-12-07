# GREEN KARAOKE — Clean Rebuild v1

This directory is the isolated replacement application. The existing root application remains untouched.

## Product requirements (preserve the supplied UI)
1. Song title or interpreter; preferred language with Italiano preselected.
2. Search actions: general song, YouTube karaoke, YouTube instrumental, other music sources, TikTok.
3. Paste YouTube/TikTok URL, recognize and open supported YouTube embed.
4. Synchronized lyrics search by title/interpreter; manual lyrics and TXT/LRC upload.
5. Local audio/video selection (MP3, M4A, WAV, AAC, MP4, MOV).
6. Lyrics timing: current line green; next line white and shown 0.8 seconds before its timestamp. The 0.8-second value is a fixed acceptance invariant.
7. Stage mode: “Apri modalità palco”, START, PAUSA, exit; portrait tropical stage, moving sea/clouds/sun reflections/palms; automatic scene changes throughout the song; performer foreground; lyrics rendered into the recorded stage.
8. Front camera and microphone permissions; voice and room audio captured by microphone. Never claim direct capture of protected YouTube audio; Safari cannot expose the YouTube iframe audio track.
9. Recording: unlimited independent takes without reload. Every take must have its own MediaRecorder instance, stream, chunks array, Blob, object URL and filename. Do not reuse a previous Blob or URL. A take is exportable only after its own recorder's stop event and final dataavailable event have completed.
10. iPhone export: expose “SALVA IN FOTO” after every completed take. Prefer Web Share API with a File when canShare({files}) is true; instruct user to choose “Salva video”. Keep a per-take download/open fallback; retain every completed take and its object URL until the user leaves the page.
11. “Opzioni avanzate · file locali e testo manuale” must remain available.
12. Responsive iPhone/iPad/desktop layout; no horizontal scrolling.

## Recording state machine
IDLE -> REQUESTING_MEDIA -> READY -> RECORDING -> FINALIZING -> READY_WITH_EXPORT -> RECORDING ...
Each take gets a monotonically increasing takeId. Event handlers close over their own take object. A stale onstop handler may not mutate the current take's UI or export state. On stop: await final dataavailable/onstop; construct Blob from that take's chunks; validate nonzero size; create a unique filename and object URL; update export controls; release only that take's recording stream tracks, not the camera/microphone preview tracks. Never stop the shared camera/microphone stream when ending a take.

## Acceptance gates
- Static syntax and DOM-ID/event binding checks.
- Browser tests for 3 sequential takes with distinct synthetic video frames and audio tracks, checking unique Blob hashes/URLs/filenames, three retained take cards and a dedicated save control per take.
- iPhone Safari manual test: 10 consecutive takes without reload, each saved as a distinct playable video in Photos.
- Stage entry/exit, scene changes, lyric overlay, current/upcoming colors.
- Assert anticipation remains exactly 0.8 seconds.
- Do not publish this replacement to the production Pages root until acceptance gates pass.

## Backup and isolation
The complete existing repository snapshot is preserved on branch `backup/full-app-before-rebuild-2026-12-07`. Work on branch `rebuild/green-karaoke-clean-v1`. Do not delete or overwrite the old root app during development.

## Current engineering note
A dedicated GitHub Actions workflow validates JavaScript syntax, required controls, DOM references, mobile overflow guard, and the fixed 0.8-second lyric lead. These checks are automated smoke checks only; they do not replace browser or iPhone Safari acceptance tests.

A separate GitHub Pages preview workflow targets only this `rebuild/` directory and is intended for device testing; it must not replace the repository root or production application.
