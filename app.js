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


// Live Clipper frontend — connects to the separately deployed FastAPI/FFmpeg service.
const liveUrlInput=$('liveUrl'),liveStatus=$('liveStatus');
const liveClips=$('liveClips'), startLiveBtn=$('startLiveBtn'), stopLiveBtn=$('stopLiveBtn');
let liveApiBase=localStorage.getItem('aiClipLiveApiBase')||'https://ai-clip-studio-live-0yg7.onrender.com';
let liveApiKey=localStorage.getItem('aiClipLiveApiKey')||'';
let livePoller=null, activeLiveJob=null;
function validYouTubeLiveUrl(value){
 try{const u=new URL(value);return (['youtube.com','www.youtube.com','m.youtube.com','youtu.be'].includes(u.hostname))&&(u.pathname==='/watch'||u.pathname.startsWith('/live/')||u.hostname==='youtu.be');}catch(e){return false;}
}
function setLiveStatus(message){liveStatus.textContent=message;}
const resetLiveKeyBtn=$('resetLiveKeyBtn');
if(resetLiveKeyBtn){resetLiveKeyBtn.addEventListener('click',()=>{liveApiKey='';localStorage.removeItem('aiClipLiveApiKey');setLiveStatus('আগের API Key মুছে ফেলা হয়েছে। এবার Start Live Clipping চাপলে নতুন Key চাইবে।');});}
async function configureLiveApi(){
 if(!liveApiBase){
  liveApiBase='https://ai-clip-studio-live-0yg7.onrender.com';
  localStorage.setItem('aiClipLiveApiBase',liveApiBase);
 }
 if(!liveApiKey){
  liveApiKey=prompt('Render-এ সেট করা APP_API_KEY দে:')||'';
  if(!liveApiKey)return false;
  localStorage.setItem('aiClipLiveApiKey',liveApiKey);
 }
 return true;
}
async function liveApi(path,options={},retryKey=true){
 const headers={...(options.headers||{}),'Content-Type':'application/json','X-API-Key':liveApiKey};
 const response=await fetch(liveApiBase+path,{...options,headers});
 const data=await response.json().catch(()=>({detail:'Server response পড়া যায়নি।'}));
 if(response.status===401&&retryKey){
  liveApiKey='';
  localStorage.removeItem('aiClipLiveApiKey');
  const fresh=prompt('API Key ভুল। Render-এর Environment-এ থাকা সঠিক APP_API_KEY দে:');
  if(fresh&&fresh.trim()){
   liveApiKey=fresh.trim();
   localStorage.setItem('aiClipLiveApiKey',liveApiKey);
   return liveApi(path,options,false);
  }
 }
 if(!response.ok)throw new Error(data.detail||('Server error '+response.status));
 return data;
}
$('checkLiveBtn').addEventListener('click',async()=>{
 const value=liveUrlInput.value.trim();
 if(!validYouTubeLiveUrl(value)){setLiveStatus('সঠিক YouTube Live URL দে।');return;}
 setLiveStatus('Backend পরীক্ষা হচ্ছে…');
 try{const response=await fetch('https://ai-clip-studio-live-0yg7.onrender.com/api/health');const data=await response.json();if(!response.ok||!data.ok)throw new Error('Backend unavailable');liveApiBase='https://ai-clip-studio-live-0yg7.onrender.com';localStorage.setItem('aiClipLiveApiBase',liveApiBase);setLiveStatus('Backend চালু আছে! এবার Start Live Clipping চাপ। প্রথমবার Render APP_API_KEY চাইবে।');}
 catch(err){setLiveStatus('Backend এখন পাওয়া যাচ্ছে না। একটু পরে আবার চেষ্টা কর।');}
});
function renderLiveClips(clips){
 liveClips.replaceChildren();
 if(!clips||!clips.length)return;
 const heading=document.createElement('b');heading.textContent='তৈরি হওয়া ক্লিপ';liveClips.append(heading);
 clips.forEach(clip=>{
  const row=document.createElement('div');row.className='live-clip-row';
  const label=document.createElement('span');label.textContent=clip.name+' · '+Math.round(clip.size/1024)+' KB';
  const button=document.createElement('button');button.className='btn secondary';button.type='button';button.textContent='Download';
  button.addEventListener('click',async()=>{
   try{const response=await fetch(liveApiBase+clip.url,{headers:{'X-API-Key':liveApiKey}});if(!response.ok)throw new Error('Download failed');const blob=await response.blob();const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=clip.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}
   catch(err){setLiveStatus(err.message);}
  });
  row.append(label,button);liveClips.append(row);
 });
}
async function pollLiveStatus(){
 try{
  const data=await liveApi('/api/live/status');
  activeLiveJob=data.id;
  setLiveStatus(data.message||data.status);
  renderLiveClips(data.clips||[]);
  const running=['queued','connecting','recording'].includes(data.status);
  stopLiveBtn.disabled=!running;startLiveBtn.disabled=running;
  if(!running&&livePoller){clearInterval(livePoller);livePoller=null;}
 }catch(err){setLiveStatus('Status পাওয়া যাচ্ছে না: '+err.message);}
}
startLiveBtn.addEventListener('click',async()=>{
 const value=liveUrlInput.value.trim();
 if(!validYouTubeLiveUrl(value)){setLiveStatus('আগে সঠিক YouTube Live link দে।');return;}
 if(!$('livePermission').checked){setLiveStatus('শুধু নিজের বা অনুমতি থাকা লাইভের জন্য checkbox-এ টিক দে।');return;}
 if(!await configureLiveApi())return;
 startLiveBtn.disabled=true;setLiveStatus('Backend-এর সঙ্গে যোগাযোগ হচ্ছে…');
 try{
  const data=await liveApi('/api/live/start',{method:'POST',body:JSON.stringify({url:value,permission_confirmed:true})});
  activeLiveJob=data.id;setLiveStatus(data.message||'লাইভ শুরু হচ্ছে…');
  stopLiveBtn.disabled=false;
  await pollLiveStatus();
  if(!livePoller)livePoller=setInterval(pollLiveStatus,8000);
 }catch(err){startLiveBtn.disabled=false;setLiveStatus('শুরু করা যায়নি: '+err.message);}
});
stopLiveBtn.addEventListener('click',async()=>{
 try{await liveApi('/api/live/stop',{method:'POST',body:'{}'});setLiveStatus('বন্ধ করার অনুরোধ পাঠানো হয়েছে…');}
 catch(err){setLiveStatus(err.message);}
});


// YouTube OAuth connection flow
const youtubeConnectBtn=$('youtubeConnectBtn');
const youtubeConnectStatus=$('youtubeConnectStatus');
if(youtubeConnectBtn){
 youtubeConnectBtn.addEventListener('click',async()=>{
  youtubeConnectBtn.disabled=true;
  youtubeConnectStatus.textContent='Google connection প্রস্তুত করা হচ্ছে…';
  try{
   if(!await configureLiveApi()) throw new Error('Render API Key দেওয়া হয়নি।');
   const data=await liveApi('/api/youtube/oauth/start');
   if(!data.authorization_url) throw new Error('Google OAuth URL পাওয়া যায়নি।');
   youtubeConnectStatus.textContent='Google অনুমোদনের পেজ খুলছে…';
   window.location.href=data.authorization_url;
  }catch(err){
   youtubeConnectStatus.textContent=err.message||'Google কানেকশন শুরু করা যায়নি।';
   youtubeConnectBtn.disabled=false;
  }
 });
}
