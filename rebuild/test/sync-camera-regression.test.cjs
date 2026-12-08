const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const app = fs.readFileSync("rebuild/app.js", "utf8");
const html = fs.readFileSync("rebuild/index.html", "utf8");
const css = fs.readFileSync("rebuild/style.css", "utf8");

test("YouTube lyric clock updates during stage rendering",()=>{
 assert.match(app,/onStateChange:\s*\(\)=>updateLyrics\(\)/);
 assert.match(app,/getCurrentTime\(\)/);
 assert.match(app,/performance\.now\(\)-lastLyricsUiUpdate>=120/);
});
test("synced lyric lookup prefers timestamped tracks",()=>{
 assert.match(app,/data\.filter\(x=>x\.syncedLyrics\)/);
 assert.match(app,/parseLrc\(\$\("lyricsText"\)\.value\)/);
});
test("camera frames are drawn without a stale-frame gate",()=>{
 assert.match(app,/x\.drawImage\(cam,0,0,cw,ch\)/);
 assert.doesNotMatch(app,/frameFresh=performance\.now\(\)-lastCameraFrameAt<2500/);
 assert.doesNotMatch(app,/cam\.requestVideoFrameCallback/);
});
test("camera audio capture retains microphone settings",()=>{
 assert.match(app,/audio:\{echoCancellation:false,noiseSuppression:true,autoGainControl:true\}/);
});
test("iPhone recorder prefers automatic canvas capture and keeps manual requestFrame as fallback",()=>{
 assert.match(app,/canvas\.captureStream\(30\)/);
 assert.match(app,/canvas\.captureStream\(0\)/);
 assert.ok(app.indexOf("canvas.captureStream(30)")<app.indexOf("canvas.captureStream(0)"),"automatic 30 fps capture must be attempted first");
 assert.match(app,/visualTrack\.requestFrame\(\)/);
});
test("completed stage draws count only after rendering and request frames only in manual fallback",()=>{
 assert.ok(app.includes('canvasFramesDrawn++;if(activeCanvasTrack&&activeCanvasTrack.readyState==="live"&&manualCanvasFrameCapture)'),"draw counter must increment after canvas rendering");
 assert.ok(app.includes("activeCanvasTrack.requestFrame();capturedFramesRequested++"),"manual requestFrame must be counted only in fallback mode");
 assert.match(app,/frameNow-lastCanvasDrawAt<1000\/30/);
});
test("recording preserves the 0.8 second next-line lead and current music clock",()=>{
 assert.match(app,/function lyricClock\(\)\{return Math\.max\(0,currentMusicTime\(\)-lyricsSyncOffset\)\}/);
 assert.match(app,/time-t<=\.8/);
 assert.match(html,/id="lyricsSync"/);
 assert.match(html,/id="lyricsSyncValue"/);
});
test("recording keeps the original audio bitrate and archive controls",()=>{
 assert.match(app,/videoBitsPerSecond:1100000/);
 assert.match(html,/id="stageRecord"/);
 assert.match(html,/id="stageStop"/);
 assert.match(html,/id="stageSave"/);
});
test("lyric fallback assigns timestamps instead of collapsing plain text",()=>{
 assert.match(app,/estimated:true/);
 assert.match(app,/duration>0\?duration\/plain\.length:4/);
});
test("YouTube title can trigger lyric lookup automatically",()=>{
 assert.match(app,/getVideoData\?\.\(\)\?\.title/);
 assert.match(app,/searchLyricsForQuery\(\)\}updateLyrics\(\)/);
});
test("iPhone camera remains in the stage rendering tree",()=>{
 assert.match(css,/\.stage video\{z-index:1;opacity:\.02;/);
 assert.doesNotMatch(css,/\.stage video\{z-index:-1;opacity:0;/);
 assert.match(html,/app\.js\?v=20261208-autocapture1/);
});
