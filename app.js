const $=id=>document.getElementById(id);
const video=$('sourceVideo'),canvas=$('previewCanvas'),ctx=canvas.getContext('2d');
let videoUrl='',duration=0,raf=0,exporting=false;
const fmt=s=>{s=Math.max(0,Number(s)||0);const m=Math.floor(s/60),sec=Math.floor(s%60);return String(m).padStart(2,'0')+':'+String(sec).padStart(2,'0')};
function range(){const a=Number($('startRange').value),b=Number($('endRange').value);$('startLabel').textContent=fmt(a);$('endLabel').textContent=fmt(b);$('startNumber').value=a.toFixed(1);$('endNumber').value=b.toFixed(1);$('clipLength').textContent=Math.max(0,b-a).toFixed(1)+' sec';}
function drawFrame(target=ctx,w=canvas.width,h=canvas.height){
 if(!video.videoWidth||!video.videoHeight)return;
 const scale=Math.max(w/video.videoWidth,h/video.videoHeight),sw=w/scale,sh=h/scale,sx=(video.videoWidth-sw)/2,sy=(video.videoHeight-sh)/2;
 target.drawImage(video,sx,sy,sw,sh,0,0,w,h);
}
function updatePreview(){if(video.readyState>=2){drawFrame();$('previewPlaceholder').hidden=true;}if(!exporting)raf=requestAnimationFrame(updatePreview);}
function syncCaption(){$('captionPreview').textContent=$('captionText').value;$('captionPreview').className='caption-preview pos-'+$('captionPosition').value;}
$('captionText').addEventListener('input',syncCaption);$('captionPosition').addEventListener('change',syncCaption);syncCaption();
function enableEditor(on){['startRange','endRange','startNumber','endNumber','playClip','resetClip','exportBtn'].forEach(id=>$(id).disabled=!on);}
$('videoFile').addEventListener('change',e=>loadFile(e.target.files[0]));
function loadFile(file){if(!file)return;if(!file.type.startsWith('video/')){$('sourceMessage').textContent='Please choose a valid video file.';return;}if(videoUrl)URL.revokeObjectURL(videoUrl);videoUrl=URL.createObjectURL(file);video.src=videoUrl;video.load();$('sourceMessage').textContent=file.name+' · Ready to edit';}
video.addEventListener('loadedmetadata',()=>{duration=video.duration;$('durationTag').textContent=fmt(duration)+' TOTAL';$('videoStage').classList.add('has-video');$('startRange').max=duration;$('endRange').max=duration;$('startRange').value=0;$('endRange').value=duration;$('startNumber').max=duration;$('endNumber').max=duration;enableEditor(true);range();video.currentTime=0;cancelAnimationFrame(raf);updatePreview();$('exportStatus').textContent='Ready. Choose a section and export.';});
$('startRange').addEventListener('input',()=>{if(Number($('startRange').value)>=Number($('endRange').value))$('startRange').value=Math.max(0,Number($('endRange').value)-.1);range();});
$('endRange').addEventListener('input',()=>{if(Number($('endRange').value)<=Number($('startRange').value))$('endRange').value=Math.min(duration,Number($('startRange').value)+.1);range();});
$('startNumber').addEventListener('change',()=>{$('startRange').value=Math.min(Number($('endRange').value)-.1,Math.max(0,Number($('startNumber').value)||0));range();});
$('endNumber').addEventListener('change',()=>{$('endRange').value=Math.max(Number($('startRange').value)+.1,Math.min(duration,Number($('endNumber').value)||0));range();});
$('resetClip').addEventListener('click',()=>{$('startRange').value=0;$('endRange').value=duration;range();});
$('playClip').addEventListener('click',async()=>{video.pause();video.currentTime=Number($('startRange').value);try{await video.play();}catch(e){$('exportStatus').textContent='Tap play on the video preview to start playback.';}});
video.addEventListener('timeupdate',()=>{if(video.currentTime>=Number($('endRange').value)&&!video.paused){video.pause();}});
$('urlInfo').addEventListener('click',()=>{$('sourceMessage').textContent='YouTube links cannot be imported directly in this browser-only version. Please use a video file you own or have permission to edit.';});
const drop=$('dropzone');['dragenter','dragover'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.style.borderColor='#a78bfa';}));['dragleave','drop'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.style.borderColor='';}));drop.addEventListener('drop',e=>loadFile(e.dataTransfer.files[0]));
function waitEvent(target,event){return new Promise((resolve,reject)=>{const ok=()=>{cleanup();resolve();},bad=()=>{cleanup();reject(new Error('Video playback failed.'));},cleanup=()=>{target.removeEventListener(event,ok);target.removeEventListener('error',bad);};target.addEventListener(event,ok,{once:true});target.addEventListener('error',bad,{once:true});});}
$('exportBtn').addEventListener('click',async()=>{
 if(exporting||!video.src)return;const start=Number($('startRange').value),end=Number($('endRange').value);if(end-start<.2){$('exportStatus').textContent='Choose a clip longer than 0.2 seconds.';return;}
 if(!window.MediaRecorder||!canvas.captureStream){$('exportStatus').textContent='Video export is not supported in this browser. Try Chrome on desktop.';return;}
 exporting=true;$('exportBtn').disabled=true;$('playClip').disabled=true;$('exportStatus').textContent='Preparing vertical video…';$('progressBar').style.width='0%';
 const out=document.createElement('canvas');out.width=720;out.height=1280;const octx=out.getContext('2d');const stream=out.captureStream(30);let audioStream=null;
 try{if(video.captureStream)audioStream=video.captureStream();else if(video.mozCaptureStream)audioStream=video.mozCaptureStream();if(audioStream)audioStream.getAudioTracks().forEach(t=>stream.addTrack(t));}catch(e){}
 const mime=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(x=>MediaRecorder.isTypeSupported(x));if(!mime){$('exportStatus').textContent='This browser does not support WebM recording.';exporting=false;$('exportBtn').disabled=false;return;}
 const chunks=[];let recorder;try{recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:4500000});}catch(e){$('exportStatus').textContent='Could not start video export on this device.';exporting=false;$('exportBtn').disabled=false;return;}
 recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
 const finished=new Promise(resolve=>recorder.onstop=resolve);
 try{video.pause();video.currentTime=start;await waitEvent(video,'seeked');drawFrame(octx,out.width,out.height);recorder.start(250);await video.play();let last=0;
 const render=now=>{if(!exporting)return;if(now-last>20){drawFrame(octx,out.width,out.height);last=now;}const pct=Math.min(100,((video.currentTime-start)/(end-start))*100);$('progressBar').style.width=pct+'%';$('exportStatus').textContent='Rendering clip… '+Math.round(pct)+'%';if(video.currentTime>=end||video.ended){video.pause();recorder.stop();return;}requestAnimationFrame(render);};requestAnimationFrame(render);
 await finished;const blob=new Blob(chunks,{type:mime});if(!blob.size)throw new Error('No video data was produced.');const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='ai-clip-studio-'+Date.now()+'.webm';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);$('progressBar').style.width='100%';$('exportStatus').textContent='Export complete! Your WebM clip has been downloaded.';video.currentTime=start;
 }catch(err){if(recorder.state!=='inactive')recorder.stop();$('exportStatus').textContent=err.message||'Export failed. Please try again.';}
 finally{exporting=false;$('exportBtn').disabled=false;$('playClip').disabled=false;stream.getTracks().forEach(t=>t.stop());if(audioStream)audioStream.getTracks().forEach(t=>t.stop());}
});
window.addEventListener('beforeunload',()=>{if(videoUrl)URL.revokeObjectURL(videoUrl);});


let deferredInstallPrompt=null;
const installButton=$('installBtn');
window.addEventListener('beforeinstallprompt',event=>{
 event.preventDefault();
 deferredInstallPrompt=event;
 if(installButton)installButton.hidden=false;
});
if(installButton){
 installButton.addEventListener('click',async()=>{
  if(!deferredInstallPrompt)return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt=null;
  installButton.hidden=true;
 });
}
window.addEventListener('appinstalled',()=>{
 if(installButton)installButton.hidden=true;
});


// YouTube Live Clipper UI groundwork only — no stream ingest backend is connected.
const liveUrlInput=$('liveUrl'),liveStatus=$('liveStatus');
function validYouTubeLiveUrl(value){
 try{const u=new URL(value);return (u.hostname==='youtube.com'||u.hostname.endsWith('.youtube.com')||u.hostname==='youtu.be')&&(u.pathname==='/watch'||u.pathname.startsWith('/live/')||u.hostname==='youtu.be');}catch(e){return false;}
}
$('checkLiveBtn').addEventListener('click',()=>{
 const value=liveUrlInput.value.trim();
 if(!validYouTubeLiveUrl(value)){liveStatus.textContent='সঠিক YouTube ভিডিও/লাইভ লিংক দে।';return;}
 liveStatus.textContent='লিংকটি YouTube URL হিসেবে ঠিক আছে। কিন্তু এই সংস্করণে লাইভ স্ট্রিম পড়া বা ক্লিপ বানানোর সার্ভার এখনো যুক্ত হয়নি।';
});
$('startLiveBtn').addEventListener('click',()=>{
 if(!validYouTubeLiveUrl(liveUrlInput.value.trim())){liveStatus.textContent='আগে একটি সঠিক YouTube লিংক দে।';return;}
 if(!$('livePermission').checked){liveStatus.textContent='শুধু নিজের বা ব্যবহারের অনুমতি থাকা লাইভের জন্য সম্মতি বক্সে টিক দে।';return;}
 liveStatus.textContent='ইন্টারফেস প্রস্তুত, কিন্তু লাইভ ingest/AI processing backend এখনো সংযুক্ত নয়—তাই এখনো ক্লিপ তৈরি হচ্ছে না।';
});
