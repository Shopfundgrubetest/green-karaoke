const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
class FakeTrack { constructor(kind,id){this.kind=kind;this.id=id;this.readyState="live";this.stopped=false} clone(){return new FakeTrack(this.kind,this.id+"-clone")} stop(){this.stopped=true;this.readyState="ended"} }
class FakeStream { constructor(tracks=[]){this.tracks=tracks} addTrack(track){this.tracks.push(track)} getTracks(){return this.tracks} getAudioTracks(){return this.tracks.filter(t=>t.kind==="audio")} getVideoTracks(){return this.tracks.filter(t=>t.kind==="video")} }
class FakeFile extends Blob { constructor(parts,name,opts={}){super(parts,opts);this.name=name;this.lastModified=opts.lastModified||0} }
class FakeRecorder {
 static instances=[];
 static isTypeSupported(){return true}
 constructor(stream,opts={}){this.stream=stream;this.mimeType=opts.mimeType||"video/webm";this.state="inactive";this.id=FakeRecorder.instances.length+1;FakeRecorder.instances.push(this)}
 start(...args){this.startArgs=args;this.state="recording"}
 requestData(){}
 stop(){if(this.state==="inactive")return;this.state="inactive";const payload=Buffer.from(("synthetic-take-"+this.id+"-"+this.stream.getTracks().map(t=>t.id).join("|")+";").repeat(120));this.ondataavailable?.({data:new Blob([payload],{type:this.mimeType})});queueMicrotask(()=>this.onstop?.())}
}
class Element {
 constructor(id){this.id=id;this.value="";this.textContent="";this.hidden=false;this.disabled=false;this.children=[];this.dataset={};this.handlers={};this.src="";this.paused=true;this.currentTime=0;this.style={};this.classList={add(){},remove(){}}}
 addEventListener(k,fn){this.handlers[k]=fn}
 append(...x){this.children.push(...x)}
 replaceChildren(...x){this.children=x}
 removeAttribute(name){if(name==="href")this.href=""}
 getContext(){return context2d}
 captureStream(){Element.canvasNo=(Element.canvasNo||0)+1;return new FakeStream([new FakeTrack("video","canvas-"+Element.canvasNo)])}
 play(){this.paused=false;return Promise.resolve()}
 pause(){this.paused=true}
 click(){this.handlers.click?.()}
 set innerHTML(v){this._html=v}
 get innerHTML(){return this._html||""}
}
const context2d={createLinearGradient(){return{addColorStop(){}}},fillRect(){},beginPath(){},arc(){},fill(){},stroke(){},moveTo(){},lineTo(){},quadraticCurveTo(){},ellipse(){},save(){},restore(){},translate(){},scale(){},drawImage(){},strokeRect(){},strokeText(){},fillText(){}};
function createHarness(){
 const html=fs.readFileSync("rebuild/index.html","utf8"),ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]),elements=Object.fromEntries(ids.map(id=>[id,new Element(id)]));
 elements.stageCanvas.width=720;elements.stageCanvas.height=1280;elements.tropical.checked=true;elements.language.value="it";
 const cameraTracks=[new FakeTrack("video","camera-video"),new FakeTrack("audio","camera-mic")],document={getElementById:id=>elements[id]||null,createElement:tag=>new Element(tag),querySelector:()=>null,head:{append(){}},body:{classList:{add(){},remove(){}}}};
 let urlNo=0;const sharedFiles=[],URLMock={createObjectURL:()=>"blob:take-"+(++urlNo),revokeObjectURL(){}},navigator={mediaDevices:{getUserMedia:async()=>new FakeStream(cameraTracks)},canShare:()=>true,share:async data=>{sharedFiles.push(...data.files)}};
 const sandbox={document,window:null,navigator,MediaRecorder:FakeRecorder,MediaStream:FakeStream,File:FakeFile,Blob,URL:URLMock,location:{href:""},performance:{now:()=>1000},requestAnimationFrame:()=>1,cancelAnimationFrame(){},setInterval,clearInterval,fetch:async()=>({ok:false,status:404,json:async()=>[]}),console,Math,Date,Promise,Buffer,queueMicrotask};
 sandbox.window=sandbox;vm.createContext(sandbox);vm.runInContext(fs.readFileSync("rebuild/app.js","utf8"),sandbox);return{elements,cameraTracks,navigator,sharedFiles};
}
test("three consecutive takes create independent exports and keep camera mic alive",async()=>{
 FakeRecorder.instances=[];const {elements,cameraTracks,sharedFiles}=createHarness();await elements.startCamera.onclick();assert.match(elements.cameraStatus.textContent,/pronti/);for(let i=0;i<20&&elements.stageRecord.disabled;i++)await new Promise(resolve=>setImmediate(resolve));assert.equal(elements.stageRecord.disabled,false,"recording stays locked until existing local takes have been restored");
 const exports=[];
 for(let i=1;i<=3;i++){elements.stageRecord.onclick();assert.equal(elements.stageStop.disabled,false);const recorder=FakeRecorder.instances.at(-1);assert.equal(recorder.state,"recording");assert.equal(recorder.startArgs.length,0,"iOS recording must use one final Blob, not timed MP4 fragments");elements.stageStop.onclick();await new Promise(resolve=>setImmediate(resolve));assert.match(elements.recordStatus.textContent,new RegExp("Video "+i+" salvato e verificato|Video "+i+" pronto solo per questa sessione"));assert.equal(elements.stageSave.hidden,false);exports.push({name:elements.downloadTake.download,url:elements.downloadTake.href,recorder});assert.equal(elements.stageRecord.disabled,false);assert.equal(cameraTracks[1].stopped,false,"shared microphone must remain live between takes")}
 assert.equal(new Set(exports.map(x=>x.name)).size,3);assert.equal(new Set(exports.map(x=>x.url)).size,3);assert.equal(new Set(exports.map(x=>x.recorder)).size,3);assert.ok(exports.every(x=>x.recorder.mimeType==="video/mp4"),"Safari-compatible plain MP4 must be preferred over codec-qualified MP4 variants");assert.equal(elements.takeList.children.length,4,"clear-all control plus three completed take cards must remain visible");assert.ok(elements.takeList.children.slice(1).every(row=>row.children.some(child=>child.textContent==="SALVA IN FOTO")),"every take must have its own save control");assert.ok(elements.takeList.children.slice(1).every(row=>row.children.some(child=>child.tagName==="video"||child.src?.startsWith("blob:"))),"every take must have its own playable preview");assert.ok(exports.every(x=>x.name.endsWith(".mp4")||x.name.endsWith(".webm")));
 // Each visible take's own save button must export that take's bytes, not a shared latest/previous Blob.
 for(let i=1;i<=3;i++){const card=elements.takeList.children[i],save=card.children.find(child=>child.textContent==="SALVA IN FOTO");assert.ok(save,"take "+i+" has a dedicated save action");save.onclick();await new Promise(resolve=>setImmediate(resolve));const shared=sharedFiles.at(-1);assert.equal(shared.name,exports[i-1].name,"take "+i+" save action exports its own filename");const payload=await shared.text();assert.match(payload,new RegExp("synthetic-take-"+i+"-"),"take "+i+" export contains its own recorder payload");for(let other=1;other<=3;other++)if(other!==i)assert.doesNotMatch(payload,new RegExp("synthetic-take-"+other+"-"),"take "+i+" export excludes take "+other+" payload");}
 assert.equal(sharedFiles.length,3,"three independent take save actions share exactly three files");
 const firstCard=elements.takeList.children[1];const deleteFirst=firstCard.children.find(child=>child.textContent==="ELIMINA");assert.ok(deleteFirst,"each take must have a delete control");deleteFirst.onclick();await new Promise(resolve=>setImmediate(resolve));assert.equal(elements.takeList.children.length,3,"deleting one take removes its card");assert.equal(elements.takeList.children.some(row=>row.children?.some(child=>child.textContent==="Registrazione 1")),false,"deleted take is no longer selectable");
 elements.takeList.children[0].onclick();await new Promise(resolve=>setImmediate(resolve));assert.equal(elements.takeList.children.length,2,"clear all leaves only toolbar and empty-state message");assert.equal(elements.takeList.children.some(row=>row.children?.some(child=>child.textContent==="SALVA IN FOTO"||child.textContent==="ELIMINA")),false,"no deleted take remains actionable");assert.equal(elements.stageSave.hidden,true,"clearing history disables the generic save control");assert.equal(elements.downloadTake.hidden,true,"clearing history hides the previous download");assert.ok(exports.every(x=>x.recorder.stream.getVideoTracks()[0].stopped),"each take must release its own canvas video track after finalization");assert.ok(exports.every(x=>!x.recorder.stream.getAudioTracks()[0].stopped),"the original microphone track must remain live after each take");assert.ok(exports.every(x=>x.recorder.stream.getAudioTracks()[0]===cameraTracks[1]),"iOS Safari takes must reuse the proven live microphone source without cloning");assert.equal(cameraTracks[0].stopped,false);assert.equal(cameraTracks[1].stopped,false);assert.equal(new Set(exports.map(x=>x.recorder.stream.getVideoTracks()[0].id)).size,3,"every take must capture a fresh canvas video track");
 // Regression: after deleting every old take, a new take must be the exact file shared to iPhone Photos.
 elements.stageRecord.onclick();const fourth=FakeRecorder.instances[3];assert.ok(fourth,"a fresh MediaRecorder must be created after clearing history");assert.notEqual(fourth,exports[0].recorder,"the new take must not reuse the first recorder");assert.notEqual(fourth.stream.getVideoTracks()[0].id,exports[0].recorder.stream.getVideoTracks()[0].id,"new take must capture a new visual canvas track");assert.equal(fourth.stream.getAudioTracks()[0],exports[0].recorder.stream.getAudioTracks()[0],"new take reuses the live microphone source while isolating its video track");assert.equal(cameraTracks[1].stopped,false,"original microphone source must remain live for subsequent takes");elements.stageStop.onclick();await new Promise(resolve=>setImmediate(resolve));assert.match(elements.recordStatus.textContent,/Video 4 salvato e verificato|Video 4 pronto solo per questa sessione/);assert.equal(elements.stageSave.dataset.takeId,"4","generic save control must point to the newest take");assert.equal(elements.downloadTake.href,"blob:take-4","download must point to the newly generated Blob URL");assert.match(elements.downloadTake.download,/take-004-/);assert.equal(elements.takeList.children.length,2,"only toolbar and the new take must remain");assert.equal(elements.takeList.children[1].children[0].textContent,"Registrazione 4");
 elements.stageSave.onclick();await new Promise(resolve=>setImmediate(resolve));assert.equal(sharedFiles.length,4,"three earlier individual exports plus the fourth take must produce four single-file share actions");const latestSharedFile=sharedFiles.at(-1);assert.equal(latestSharedFile.name,elements.downloadTake.download,"share sheet must receive exactly the fourth recording, not a stale file");const savedText=await latestSharedFile.text();assert.match(savedText,/synthetic-take-4-/,"the saved video payload must contain take 4 data");assert.doesNotMatch(savedText,/synthetic-take-1-/,"the saved video must not contain take 1 data");assert.match(savedText,/canvas-4\|camera-mic/,"the saved take must contain the fourth canvas capture and live microphone source");
 // Stopping the camera immediately after tapping stop must wait for the take Blob to be archived first.
 elements.stageRecord.onclick();const fifth=FakeRecorder.instances[4];assert.ok(fifth,"fifth take must get a new recorder");
 await elements.stopCamera.onclick();
 assert.match(elements.recordStatus.textContent,/Video 5 salvato e verificato|Video 5 pronto solo per questa sessione/,"camera shutdown must not interrupt final take archival");
 assert.equal(cameraTracks[0].stopped,true,"camera may stop after the take is finalized");
 assert.equal(cameraTracks[1].stopped,true,"microphone may stop only after the take is finalized");
 assert.equal(elements.takeList.children.length,3,"fourth and fifth take must remain archived after camera shutdown");
});
