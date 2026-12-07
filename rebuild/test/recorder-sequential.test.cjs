const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
class FakeTrack { constructor(kind,id){this.kind=kind;this.id=id;this.readyState="live";this.stopped=false} clone(){return new FakeTrack(this.kind,this.id+"-clone")} stop(){this.stopped=true;this.readyState="ended"} }
class FakeStream { constructor(tracks=[]){this.tracks=tracks} getTracks(){return this.tracks} getAudioTracks(){return this.tracks.filter(t=>t.kind==="audio")} getVideoTracks(){return this.tracks.filter(t=>t.kind==="video")} }
class FakeFile extends Blob { constructor(parts,name,opts={}){super(parts,opts);this.name=name;this.lastModified=opts.lastModified||0} }
class FakeRecorder {
 static instances=[];
 static isTypeSupported(){return true}
 constructor(stream,opts={}){this.stream=stream;this.mimeType=opts.mimeType||"video/webm";this.state="inactive";this.id=FakeRecorder.instances.length+1;FakeRecorder.instances.push(this)}
 start(){this.state="recording"}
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
 captureStream(){return new FakeStream([new FakeTrack("video","canvas-"+Math.random())])}
 play(){this.paused=false;return Promise.resolve()}
 pause(){this.paused=true}
 click(){this.handlers.click?.()}
 set innerHTML(v){this._html=v}
 get innerHTML(){return this._html||""}
}
const context2d={createLinearGradient(){return{addColorStop(){}}},fillRect(){},beginPath(){},arc(){},fill(){},stroke(){},moveTo(){},lineTo(){},ellipse(){},save(){},restore(){},translate(){},scale(){},drawImage(){},strokeRect(){},strokeText(){},fillText(){}};
function createHarness(){
 const html=fs.readFileSync("rebuild/index.html","utf8"),ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]),elements=Object.fromEntries(ids.map(id=>[id,new Element(id)]));
 elements.stageCanvas.width=720;elements.stageCanvas.height=1280;elements.tropical.checked=true;elements.language.value="it";
 const cameraTracks=[new FakeTrack("video","camera-video"),new FakeTrack("audio","camera-mic")],document={getElementById:id=>elements[id]||null,createElement:tag=>new Element(tag),querySelector:()=>null,head:{append(){}},body:{classList:{add(){},remove(){}}}};
 let urlNo=0;const URLMock={createObjectURL:()=>"blob:take-"+(++urlNo),revokeObjectURL(){}},navigator={mediaDevices:{getUserMedia:async()=>new FakeStream(cameraTracks)},canShare:()=>false};
 const sandbox={document,window:null,navigator,MediaRecorder:FakeRecorder,MediaStream:FakeStream,File:FakeFile,Blob,URL:URLMock,location:{href:""},performance:{now:()=>1000},requestAnimationFrame:()=>1,cancelAnimationFrame(){},setInterval,clearInterval,fetch:async()=>({ok:false,status:404,json:async()=>[]}),console,Math,Date,Promise,Buffer,queueMicrotask};
 sandbox.window=sandbox;vm.createContext(sandbox);vm.runInContext(fs.readFileSync("rebuild/app.js","utf8"),sandbox);return{elements,cameraTracks};
}
test("three consecutive takes create independent exports and keep camera mic alive",async()=>{
 FakeRecorder.instances=[];const {elements,cameraTracks}=createHarness();await elements.startCamera.onclick();assert.match(elements.cameraStatus.textContent,/pronti/);
 const exports=[];
 for(let i=1;i<=3;i++){elements.stageRecord.onclick();assert.equal(elements.stageStop.disabled,false);const recorder=FakeRecorder.instances.at(-1);assert.equal(recorder.state,"recording");elements.stageStop.onclick();await new Promise(resolve=>setImmediate(resolve));assert.match(elements.recordStatus.textContent,new RegExp("Video "+i+" pronto"));assert.equal(elements.stageSave.hidden,false);exports.push({name:elements.downloadTake.download,url:elements.downloadTake.href,recorder});assert.equal(elements.stageRecord.disabled,false);assert.equal(cameraTracks[1].stopped,false,"shared microphone must remain live between takes")}
 assert.equal(new Set(exports.map(x=>x.name)).size,3);assert.equal(new Set(exports.map(x=>x.url)).size,3);assert.equal(new Set(exports.map(x=>x.recorder)).size,3);assert.equal(elements.takeList.children.length,4,"clear-all control plus three completed take cards must remain visible");assert.ok(elements.takeList.children.slice(1).every(row=>row.children.some(child=>child.textContent==="SALVA IN FOTO")),"every take must have its own save control");assert.ok(exports.every(x=>x.name.endsWith(".mp4")||x.name.endsWith(".webm")));
 const firstCard=elements.takeList.children[1];const deleteFirst=firstCard.children.find(child=>child.textContent==="ELIMINA");assert.ok(deleteFirst,"each take must have a delete control");deleteFirst.onclick();assert.equal(elements.takeList.children.length,3,"deleting one take removes its card");assert.equal(elements.takeList.children.some(row=>row.children?.some(child=>child.textContent==="Registrazione 1")),false,"deleted take is no longer selectable");
 elements.takeList.children[0].onclick();assert.equal(elements.takeList.children.length,2,"clear all leaves only toolbar and empty-state message");assert.equal(elements.takeList.children.some(row=>row.children?.some(child=>child.textContent==="SALVA IN FOTO"||child.textContent==="ELIMINA")),false,"no deleted take remains actionable");assert.equal(elements.stageSave.hidden,true,"clearing history disables the generic save control");assert.equal(elements.downloadTake.hidden,true,"clearing history hides the previous download");assert.ok(exports.every(x=>x.recorder.stream.getTracks().every(t=>t.stopped)));assert.equal(cameraTracks[0].stopped,false);assert.equal(cameraTracks[1].stopped,false);
});
