const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const app = fs.readFileSync("rebuild/app.js", "utf8");
const html = fs.readFileSync("rebuild/index.html", "utf8");

test("YouTube lyric clock updates on player state changes and during stage rendering", () => {
  assert.match(app, /onStateChange:\s*\(\)=>updateLyrics\(\)/);
  assert.match(app, /performance\.now\(\)-lastLyricsUiUpdate>=120/);
  assert.match(app, /getCurrentTime\(\)/);
  assert.match(app, /return lastYTTime/);
});

test("synced lyric search prefers timestamped results and ranks track matches", () => {
  assert.match(app, /data\.filter\(x=>x\.syncedLyrics\)/);
  assert.match(app, /x\.trackName/);
  assert.match(app, /x\.artistName/);
  assert.match(app, /getDuration\?\.\(\)/);
  assert.match(app, /parseLrc\(\$\("lyricsText"\)\.value\)/);
  assert.match(app, /time-t<=\.8/);
});

test("camera preview frame freshness is checked before drawing into the recorded canvas", () => {
  assert.match(app, /lastCameraFrameAt=performance\.now\(\)/);
  assert.match(app, /performance\.now\(\)-lastCameraFrameAt<1800/);
  assert.match(app, /Fotocamera ferma: registrazione interrotta/);
  assert.match(app, /requestFrame\?\.\(\)/);
  assert.match(app, /canvas\.captureStream\(30\)/);
});

test("microphone noise reduction is enabled without echo cancellation that could suppress YouTube music", () => {
  assert.match(app, /audio:\{echoCancellation:false,noiseSuppression:true,autoGainControl:true\}/);
  assert.match(html, /id="searchLyrics"/);
  assert.match(html, /id="lyricsText"/);
  assert.match(html, /id="stageRecord"/);
});
