(function(){
"use strict";
const $=s=>document.querySelector(s);
const chat=$("#chat"),input=$("#input"),drawer=$("#drawer"),scrim=$("#scrim");
let skill=null; // المهارة الحالية
let convo={id:Date.now(),title:"محادثة جديدة",messages:[]};
let history=[];
let voiceMode=false;
let recognition=null;
const LOGO_SVG='<svg class="astra-logo" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><circle class="logo-ring" cx="50" cy="50" r="46"/><g class="logo-body"><path class="logo-blob" fill="url(#astraGrad)" d="M48 9 C62 9 74 20 82 35 C90 50 90 68 81 80 C72 92 57 96 43 93 C28 90 16 79 13 63 C10 47 17 31 29 21 C35 14 41 9 48 9 Z"/><ellipse class="logo-shine" cx="33" cy="31" rx="10" ry="5.5" transform="rotate(-28 34 33)"/><path class="logo-spark" d="M68 21 L70.6 28.4 L78 31 L70.6 33.6 L68 41 L65.4 33.6 L58 31 L65.4 28.4 Z"/><circle class="logo-cheek" cx="30" cy="65" r="4.6"/><circle class="logo-cheek" cx="70" cy="65" r="4.6"/><g class="logo-face"><circle class="logo-eye" cx="40" cy="56" r="3.5"/><circle class="logo-eye" cx="60" cy="56" r="3.5"/><path class="logo-mouth" d="M43 66 Q50 71.5 57 66"/></g></g></svg>';
function setLogo(state){document.body.dataset.logo=state||"idle";}
function glowLogo(){document.body.classList.remove("logo-glow");void document.body.offsetWidth;document.body.classList.add("logo-glow");setTimeout(()=>document.body.classList.remove("logo-glow"),1400);}
setLogo("idle");
try{history=JSON.parse(localStorage.getItem("astra_history")||localStorage.getItem("khallasly_history")||"[]")}catch(e){history=[]}


function saveFeedback(text,value,buttons){
  let all=[];try{all=JSON.parse(localStorage.getItem("astra_feedback")||"[]")}catch(e){}
  all.push({at:new Date().toISOString(),conversationId:convo.id,done:value,reply:text.slice(0,500)});
  localStorage.setItem("astra_feedback",JSON.stringify(all.slice(-200)));
  buttons.forEach(b=>{b.classList.toggle("selected",b.dataset.value===String(value));b.setAttribute("aria-pressed",b.dataset.value===String(value)?"true":"false");});
}
async function shareResult(text,button){
  const shareText=text+"\n\nAstra — "+location.href;
  try{
    if(navigator.share){await navigator.share({title:"Astra",text:shareText,url:location.href});button.textContent="تمت المشاركة ✓";}
    else if(navigator.clipboard&&navigator.clipboard.writeText){await navigator.clipboard.writeText(shareText);button.textContent="اتنسخ ✓";}
    else{
      const ta=document.createElement("textarea");ta.value=shareText;document.body.appendChild(ta);ta.select();document.execCommand("copy");ta.remove();button.textContent="اتنسخ ✓";
    }
  }catch(e){if(e&&e.name!=="AbortError")button.textContent="تعذر النسخ";}
  setTimeout(()=>button.textContent="مشاركة / نسخ",2200);
}
function extractPageHtml(text){
  const m=String(text||"").match(/```(?:html)?\s*\n([\s\S]*?)```/i);
  if(!m)return null;
  const code=m[1].trim();
  return /<!DOCTYPE html|<html[\s>]/i.test(code)?code:null;
}
async function copyText(text,button,label){
  try{
    if(navigator.clipboard&&navigator.clipboard.writeText)await navigator.clipboard.writeText(text);
    else{const ta=document.createElement("textarea");ta.value=text;document.body.appendChild(ta);ta.select();document.execCommand("copy");ta.remove();}
    button.textContent="اتنسخ ✓";
  }catch(e){button.textContent="تعذر النسخ";}
  setTimeout(()=>button.textContent=label,2200);
}
function addPagePreview(container,code){
  const box=document.createElement("div");box.className="page-box";
  const head=document.createElement("div");head.className="page-box-head";
  const title=document.createElement("strong");title.textContent="جاهزة ✓";
  const note=document.createElement("span");note.textContent="معاينة هنا · مش منشورة";
  head.append(title,note);box.appendChild(head);
  const frame=document.createElement("iframe");
  frame.className="page-preview";frame.title="معاينة الصفحة";
  frame.setAttribute("sandbox","allow-scripts");
  frame.srcdoc=code;frame.hidden=true;
  box.appendChild(frame);
  const actions=document.createElement("div");actions.className="page-actions";
  const previewBtn=document.createElement("button");previewBtn.type="button";previewBtn.textContent="معاينة";
  previewBtn.onclick=()=>{frame.hidden=!frame.hidden;previewBtn.textContent=frame.hidden?"معاينة":"إخفاء";if(!frame.hidden)chat.scrollTop=chat.scrollHeight;};
  const copyBtn=document.createElement("button");copyBtn.type="button";copyBtn.textContent="نسخ الكود";
  copyBtn.onclick=()=>copyText(code,copyBtn,"نسخ الكود");
  const downloadBtn=document.createElement("button");downloadBtn.type="button";downloadBtn.textContent="تنزيل HTML";
  downloadBtn.onclick=()=>{
    const url=URL.createObjectURL(new Blob([code],{type:"text/html;charset=utf-8"}));
    const a=document.createElement("a");a.href=url;a.download="astra-page.html";document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),4000);
  };
  actions.append(previewBtn,copyBtn,downloadBtn);box.appendChild(actions);
  const details=document.createElement("details");details.className="page-code";
  const summary=document.createElement("summary");summary.textContent="عرض الكود";
  const pre=document.createElement("pre");pre.dir="ltr";pre.textContent=code;
  details.append(summary,pre);box.appendChild(details);
  container.appendChild(box);
}
// معاينة الموقع نفسه جوه المحادثة: أي رابط عام في رسالة العميل يظهر
// كبطاقة فيها الموقع حياً (iframe معزول) ومعلوماته. من غير معرفة مسبقة
// بالموقع. الأمان: http/https وبورت قياسي بس، بلا بيانات دخول، ورفض
// المحلي/الخاص ونفس أصل Astra، وإطار sandbox بلا same-origin ولا نماذج
// ولا نوافذ منبثقة ولا تنقل علوي ولا صلاحيات جهاز، وبلا referrer.
function extractClientUrls(text){
  const found=[],seen=new Set(),re=/\b(?:https?:\/\/|www\.)[^\s<>"'`]+/gi;
  let m;
  while((m=re.exec(String(text||"")))&&found.length<2){
    let raw=m[0].replace(/[)\]}>.,;:!?؟،؛]+$/u,"");
    if(/^www\./i.test(raw))raw="https://"+raw;
    try{const u=new URL(raw);if(!seen.has(u.href)){seen.add(u.href);found.push(u.href);}}catch(e){}
  }
  return found;
}
function previewSafety(raw){
  let url;try{url=new URL(raw);}catch(e){return{embed:false,open:false,note:"رابط غير صالح."};}
  if(url.protocol!=="http:"&&url.protocol!=="https:")return{embed:false,open:false,note:"رابط غير مدعوم للمعاينة."};
  if(url.username||url.password)return{embed:false,open:false,note:"رابط فيه بيانات دخول — مش هنعاينه جوه."};
  const port=url.port?Number(url.port):(url.protocol==="https:"?443:80);
  if((url.protocol==="https:"&&port!==443)||(url.protocol==="http:"&&port!==80))
    return{embed:false,open:true,url:url,note:"بورت غير قياسي — افتحه من الزرار."};
  const host=url.hostname.toLowerCase().replace(/\.$/,"");
  if(url.origin===location.origin)return{embed:false,open:true,url:url,note:"ده Astra نفسه."};
  const v4=host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if(v4){
    const a=Number(v4[1]),b=Number(v4[2]);
    const priv=a===0||a===10||a===127||(a===100&&b>=64&&b<=127)||(a===169&&b===254)||
      (a===172&&b>=16&&b<=31)||(a===192&&b===168)||a>=224;
    if(priv)return{embed:false,open:false,note:"عنوان خاص أو محلي — مش هنعاينه جوه."};
  }else if(host.includes(":")){
    if(!/^[23][0-9a-f]{3}:/.test(host)||host.startsWith("2001:db8"))
      return{embed:false,open:false,note:"عنوان خاص أو محلي — مش هنعاينه جوه."};
  }else if(!host.includes(".")||host==="localhost"||/\.(localhost|local|internal|home|lan|corp|intranet)$/.test(host)){
    return{embed:false,open:false,note:"عنوان خاص أو محلي — مش هنعاينه جوه."};
  }
  if(location.protocol==="https:"&&url.protocol==="http:")
    return{embed:false,open:true,url:url,note:"رابط غير آمن (http) — افتحه من الزرار."};
  return{embed:true,open:true,url:url,note:""};
}
function addSitePreview(container,raw,options){
  const safety=previewSafety(raw);
  const url=safety.url||null;
  const box=document.createElement("div");box.className="site-card";box.dataset.requested=raw;
  const head=document.createElement("div");head.className="site-card-head";
  const title=document.createElement("strong");title.className="site-title";
  title.textContent=url?url.hostname.replace(/^www\./,""):"رابط";
  const badge=document.createElement("span");badge.className="site-badge";badge.textContent="معاينة موقع";
  head.append(title,badge);box.appendChild(head);
  const desc=document.createElement("p");desc.className="site-desc";
  desc.textContent=safety.embed?((options&&options.history)?"معاينة الموقع.":"بجيب معلوماته…"):safety.note;
  box.appendChild(desc);
  const urlLine=document.createElement("p");urlLine.className="site-url";urlLine.dir="ltr";
  urlLine.textContent=raw;box.appendChild(urlLine);
  let frame=null,toggleBtn=null;
  if(safety.embed&&url){
    frame=document.createElement("iframe");
    frame.className="site-frame";frame.title="معاينة "+url.hostname;
    frame.setAttribute("sandbox","allow-scripts");
    frame.setAttribute("allow","camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'; usb 'none'; display-capture 'none'");
    frame.referrerPolicy="no-referrer";frame.loading="lazy";frame.src=url.href;
    box.appendChild(frame);
    const note=document.createElement("p");note.className="site-note";
    note.textContent="لو المعاينة فاضية، الموقع مانع التضمين — افتحه من الزرار.";
    box.appendChild(note);
  }
  const actions=document.createElement("div");actions.className="site-actions";
  if(frame){
    toggleBtn=document.createElement("button");toggleBtn.type="button";toggleBtn.textContent="إخفاء المعاينة";
    toggleBtn.onclick=()=>{frame.hidden=!frame.hidden;toggleBtn.textContent=frame.hidden?"إظهار المعاينة":"إخفاء المعاينة";};
    actions.appendChild(toggleBtn);
  }
  if(safety.open&&url){
    const open=document.createElement("a");open.className="site-open";
    open.href=url.href;open.target="_blank";open.rel="noopener noreferrer";open.textContent="فتح الموقع ↗";
    actions.appendChild(open);
  }
  const copyBtn=document.createElement("button");copyBtn.type="button";copyBtn.textContent="نسخ الرابط";
  copyBtn.onclick=()=>copyText(raw,copyBtn,"نسخ الرابط");
  actions.appendChild(copyBtn);box.appendChild(actions);
  container.appendChild(box);
  return box;
}
function enrichSitePreviews(cards,sources){
  (cards||[]).forEach(card=>{
    const source=(sources||[]).find(s=>s&&(s.requestedUrl===card.dataset.requested||s.url===card.dataset.requested));
    if(!source)return;
    if(source.title)card.querySelector(".site-title").textContent=source.title;
    const desc=card.querySelector(".site-desc");
    if(desc)desc.textContent=source.description||"فتحت الموقع، والمعلومات في الرد تحت.";
    const open=card.querySelector(".site-open");
    if(open&&source.url&&previewSafety(source.url).open)open.href=source.url;
    if(source.embeddable===false){
      const frame=card.querySelector(".site-frame");
      if(frame)frame.hidden=true;
      const note=card.querySelector(".site-note");
      if(note)note.textContent="الموقع مانع المعاينة جوه — افتحه من الزرار، ومعلوماته في الرد.";
      const toggle=card.querySelector(".site-actions button");
      if(toggle&&/المعاينة/.test(toggle.textContent))toggle.hidden=true;
    }
  });
}

// تنفيذ مهام حقيقي جوه المحادثة (agent.js): فهم ← تنفيذ بأداة ← نتيجة.
// التنفيذ الخارجي لا يمر هنا: تجهيز من النموذج ثم بطاقة موافقة صريحة.
function downloadFile(filename,content,mime){
  const url=URL.createObjectURL(new Blob([content],{type:mime||"text/plain;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),4000);
}
function scheduleReminder(reminder){
  if("Notification"in window&&Notification.permission==="default")Notification.requestPermission().catch(()=>{});
  setTimeout(()=>{
    const text="⏰ تذكير: "+reminder.label;
    addMsg("bot",text);convo.messages.push({role:"assistant",content:text});save();glowLogo();
    if("Notification"in window&&Notification.permission==="granted"){
      try{new Notification("Astra",{body:reminder.label});}catch(e){}
    }
    if(voiceMode)speak(text);
  },reminder.delayMs);
}
function renderToolResult(exec){
  const d=document.createElement("div");d.className="msg bot";
  const card=document.createElement("div");card.className="tool-card";
  const head=document.createElement("div");head.className="tool-card-head";
  const title=document.createElement("strong");title.className="tool-title";title.textContent=exec.title;
  const badge=document.createElement("span");badge.className="tool-badge";badge.textContent="تم ✓";
  head.append(title,badge);card.appendChild(head);
  const steps=document.createElement("p");steps.className="tool-steps";
  steps.textContent="✓ فهمت الطلب · ✓ نفّذت جوه المحادثة";
  card.appendChild(steps);
  if(exec.checklist){
    const key="astra_checklist_"+(window.AstraTools?window.AstraTools.fingerprint(exec.checklist.join("|")):"x");
    let done=[];try{done=JSON.parse(localStorage.getItem(key)||"[]")}catch(e){}
    const progress=document.createElement("p");progress.className="check-progress";
    const paint=()=>{progress.textContent="خلصت "+done.filter(Boolean).length+" من "+exec.checklist.length;};
    exec.checklist.forEach((item,idx)=>{
      const label=document.createElement("label");label.className="check-item"+(done[idx]?" done":"");
      const box=document.createElement("input");box.type="checkbox";box.checked=!!done[idx];
      const span=document.createElement("span");span.textContent=item;
      box.onchange=()=>{done[idx]=box.checked;label.classList.toggle("done",box.checked);
        localStorage.setItem(key,JSON.stringify(done));paint();};
      label.append(box,span);card.appendChild(label);
    });
    paint();card.appendChild(progress);
  }else{
    const body=document.createElement("div");body.className="tool-result";body.textContent=exec.result;
    card.appendChild(body);
  }
  const actions=document.createElement("div");actions.className="tool-actions";
  if(exec.artifact){
    const dl=document.createElement("button");dl.type="button";dl.textContent="تنزيل "+exec.artifact.filename;
    dl.onclick=()=>downloadFile(exec.artifact.filename,exec.artifact.content,exec.artifact.mime);
    actions.appendChild(dl);
  }
  const copyBtn=document.createElement("button");copyBtn.type="button";copyBtn.textContent="نسخ النتيجة";
  copyBtn.onclick=()=>copyText(exec.copyText||exec.result,copyBtn,"نسخ النتيجة");
  actions.appendChild(copyBtn);card.appendChild(actions);
  d.appendChild(card);chat.appendChild(d);chat.scrollTop=chat.scrollHeight;
  if(window.AstraToolEngine)window.AstraToolEngine.logActivity("tool_executed",{toolId:exec.toolId,summary:exec.title+": "+exec.result.split("\n")[0]});
  return d;
}
// بوابة التنفيذ الخارجي: النتيجة جاهزة فوق، والتنفيذ بره لا يتم إلا
// بموافقة صريحة مسجلة على الطلب بعينه، ولا ادعاء تنفيذ قبل الربط.
function appendApprovalCard(container,external,prepared){
  if(!window.AstraToolEngine||!window.AstraTools)return;
  const tool=window.AstraTools.tool(external.toolId);
  if(!tool)return;
  const summary=tool.name+" — "+String(prepared||"").split("\n")[0].slice(0,160);
  const req=window.AstraToolEngine.requestApproval(external.toolId,summary,prepared);
  const card=document.createElement("div");card.className="tool-card";
  const head=document.createElement("div");head.className="tool-card-head";
  const title=document.createElement("strong");title.className="tool-title";title.textContent=tool.name;
  const badge=document.createElement("span");badge.className="tool-badge";badge.textContent="بانتظار موافقتك";
  head.append(title,badge);card.appendChild(head);
  const note=document.createElement("p");note.className="tool-steps";
  note.textContent="✓ جهّزت · التنفيذ بره المحادثة محتاج موافقتك الصريحة الأول";
  card.appendChild(note);
  const actions=document.createElement("div");actions.className="tool-actions";
  const yes=document.createElement("button");yes.type="button";yes.textContent="أوافق وأنفّذ";
  const no=document.createElement("button");no.type="button";no.textContent="أرفض";
  const decide=approved=>{
    window.AstraToolEngine.decide(req.id,approved);
    if(window.AstraAuth)window.AstraAuth.syncToolEvent({action:"decide",toolId:req.toolId,summary:req.summary,fingerprint:req.fingerprint,approved});
    yes.disabled=true;no.disabled=true;
    badge.textContent=approved?"وافقت ✓":"اترفض";
    note.textContent=approved
      ?"اتسجلت موافقتك ✓ التنفيذ الخارجي بيتم بعد ربط الحساب من القائمة — لسه ما اتنفذش بره."
      :"تمام، ما اتنفذش حاجة بره المحادثة.";
    renderApprovals();
  };
  yes.onclick=()=>decide(true);no.onclick=()=>decide(false);
  actions.append(yes,no);card.appendChild(actions);
  container.appendChild(card);chat.scrollTop=chat.scrollHeight;
}

function addMsg(role,text,options){
  const d=document.createElement("div");d.className="msg "+role;
  const body=document.createElement("div");body.textContent=text;d.appendChild(body);
  if(role==="user")extractClientUrls(text).forEach(u=>addSitePreview(d,u,options));
  if(role==="bot"&&!(options&&options.plain)){
    const pageCode=extractPageHtml(text);
    if(pageCode)addPagePreview(d,pageCode);
    const actions=document.createElement("div");actions.className="msg-actions";
    const speakBtn=document.createElement("button");speakBtn.type="button";speakBtn.textContent="🔊 اسمع الرد";speakBtn.onclick=()=>speak(text);actions.appendChild(speakBtn);
    const shareBtn=document.createElement("button");shareBtn.type="button";shareBtn.textContent="مشاركة / نسخ";shareBtn.onclick=()=>shareResult(text,shareBtn);actions.appendChild(shareBtn);
    const dlBtn=document.createElement("button");dlBtn.type="button";dlBtn.textContent="تنزيل";dlBtn.onclick=()=>downloadFile("astra-reply.txt",text,"text/plain;charset=utf-8");actions.appendChild(dlBtn);
    const label=document.createElement("span");label.className="feedback-label";label.textContent="خلصت؟";actions.appendChild(label);
    const yes=document.createElement("button");yes.type="button";yes.textContent="نعم";yes.dataset.value="true";yes.setAttribute("aria-pressed","false");
    const no=document.createElement("button");no.type="button";no.textContent="لا";no.dataset.value="false";no.setAttribute("aria-pressed","false");
    yes.onclick=()=>saveFeedback(text,true,[yes,no]);no.onclick=()=>saveFeedback(text,false,[yes,no]);
    actions.append(yes,no);d.appendChild(actions);
  }
  chat.appendChild(d);chat.scrollTop=chat.scrollHeight;return d;
}
function speak(text,onDone){
  if(!("speechSynthesis"in window)){if(onDone)onDone();return;}
  speechSynthesis.cancel();
  const u=new SpeechSynthesisUtterance(text.replace(/[*#_`>]/g,""));
  const navLang=navigator.language||"ar";
  u.lang=/[\u0600-\u06FF]/.test(text) ? (navLang.toLowerCase().startsWith("ar")?navLang:"ar") : navLang;
  u.rate=.95;setLogo("speaking");const done=()=>{if(document.body.dataset.logo==="speaking")setLogo("idle");if(onDone)onDone();};u.onend=done;u.onerror=done;speechSynthesis.speak(u);
}

function loadMemory(){
  try{return JSON.parse(localStorage.getItem("astra_memory")||"{}")}catch(e){return {}}
}
function renderMemory(){
  const m=loadMemory();
  $("#memoryEnabled").checked=!!m.enabled;
  $("#memoryName").value=m.name||"";
  $("#memoryJob").value=m.job||"";
  $("#memoryPrefs").value=m.preferences||"";
  $("#memoryStatus").textContent=m.enabled?"الذاكرة مفعّلة ومحفوظة محلياً على جهازك.":"الذاكرة غير مفعّلة، ولن تُمرَّر للمساعد.";
}
function memoryContext(){
  const m=loadMemory();
  if(!m.enabled)return "";
  const parts=[];
  if(m.name)parts.push("اسم المستخدم: "+m.name);
  if(m.job)parts.push("شغل/مجال المستخدم: "+m.job);
  if(m.preferences)parts.push("تفضيلات المستخدم: "+m.preferences);
  return parts.length?"\n\nذاكرة محلية صرّح المستخدم باستخدامها:\n- "+parts.join("\n- ")+"\nاستخدمها فقط عند الحاجة وبلا إفراط في ذكرها.":"";
}
// برومبت النظام يُبنى على الخادم فقط: العميل يرسل معرّف المهارة وبيانات
// الذاكرة المصرح بها، ولا يرسل أي نص برومبت.
function memoryPayload(){
  const m=loadMemory();
  if(!m.enabled)return null;
  const out={};
  if(m.name)out.name=m.name;
  if(m.job)out.job=m.job;
  if(m.preferences)out.preferences=m.preferences;
  return Object.keys(out).length?out:null;
}
async function authHeaders(){
  const headers={"Content-Type":"application/json"};
  if(window.AstraAuth){
    const session=await window.AstraAuth.getSession().catch(()=>null);
    if(session)headers.Authorization="Bearer "+session.access_token;
  }
  return headers;
}
$("#memorySave").onclick=()=>{
  const enabled=$("#memoryEnabled").checked;
  if(!enabled){$("#memoryStatus").textContent="فعّل إذن الذاكرة أولاً عشان تتحفظ وتُستخدم.";return;}
  const m={enabled:true,name:$("#memoryName").value.trim().slice(0,120),job:$("#memoryJob").value.trim().slice(0,160),preferences:$("#memoryPrefs").value.trim().slice(0,600)};
  localStorage.setItem("astra_memory",JSON.stringify(m));
  $("#memoryStatus").textContent="اتحفظت محلياً على جهازك ✓";
  if(window.AstraAuth&&window.AstraAuth.configured()){
    window.AstraAuth.saveMemory(m).then(()=>{
      $("#memoryStatus").textContent="اتحفظت على جهازك وحسابك ✓ وتشتغل من أي جهاز.";
    }).catch(()=>{});
  }
};
$("#memoryClear").onclick=()=>{
  localStorage.removeItem("astra_memory");
  $("#memoryEnabled").checked=false;$("#memoryName").value="";$("#memoryJob").value="";$("#memoryPrefs").value="";
  $("#memoryStatus").textContent="اتمسحت الذاكرة من جهازك ✓";
  if(window.AstraAuth&&window.AstraAuth.configured())window.AstraAuth.clearMemory().catch(()=>{});
};
$("#memoryEnabled").onchange=e=>{
  const m=loadMemory();m.enabled=e.target.checked;
  if(m.enabled||m.name||m.job||m.preferences)localStorage.setItem("astra_memory",JSON.stringify(m));
  $("#memoryStatus").textContent=m.enabled?"الذاكرة مفعّلة. اضغط حفظ بعد أي تعديل.":"الذاكرة موقوفة ولن تُمرَّر للمساعد.";
};

function save(){
  if(!convo.messages.length)return;
  convo.title=(convo.messages.find(m=>m.role==="user")||{}).content?.slice(0,40)||convo.title;
  history=[convo,...history.filter(h=>h.id!==convo.id)].slice(0,30);
  localStorage.setItem("astra_history",JSON.stringify(history));
  renderHistory();
}
function renderHistory(){
  const box=$("#history");box.innerHTML=history.length?"":"<p class='privacy'>لسه مفيش محادثات محفوظة.</p>";
  history.forEach(h=>{
    const b=document.createElement("button");b.className="hist";b.textContent=h.title;
    b.onclick=()=>{convo=h;skill=null;chat.innerHTML="";h.messages.forEach(m=>addMsg(m.role==="user"?"user":"bot",m.content,{history:true}));closeDrawer();};
    box.appendChild(b);
  });
}
function hero(){
  chat.innerHTML="";
  const h=document.createElement("div");h.className="hero";
  h.innerHTML='<div class="hero-logo">'+LOGO_SVG+'</div><h1>Astra</h1><p>قول عاوز إيه، وأنا أنفّذ.</p>';
  chat.appendChild(h);
}
const SKILL_KEYWORDS={
  "diagnose":["عطل","خربان","مش شغال","لا يعمل","صوت غريب","غسالة","ثلاجة","تلاجة","تكييف","سخان","repair","broken","not working"],
  "kids-study":["ابني","بنتي","طفل","مذاكرة طفل","درس لابني","homework for my child"],
  "explain-paper":["اشرح الورقة","فاتورة","روشتة","تحليل طبي","مستند","explain this document","invoice","prescription"],
  "voice-translate":["ترجم","ترجمة","translate","translation"],
  "cv":["سيرة ذاتية","سي في","cv","resume"],
  "trend-ideas":["أفكار ترند","فكرة فيديو","افكار فيديو","trend ideas","video ideas"],
  "hook":["هوك","أول 3 ثواني","hook"],
  "short-script":["سكريبت قصير","سكريبت ريل","سكريبت فيديو قصير","short script","reel script"],
  "caption":["كابشن","هاشتاج","caption","hashtag"],
  "montage":["مونتاج","قص الفيديو","عدل الفيديو","edit video","montage"],
  "yt-titles":["عنوان يوتيوب","صورة مصغرة","thumbnail","youtube title"],
  "yt-script":["سكريبت يوتيوب","فيديو يوتيوب طويل","youtube script"],
  "yt-analytics":["تحليل أداء","مشاهداتي","أداء فيديوهاتي","analytics","views dropped"],
  "live":["لايف","بث مباشر","live stream"],
  "podcast":["بودكاست","حلقة صوتية","podcast"],
  "design":["تصميم صورة","هوية بصرية","صمم لي","design","logo"],
  "replies":["رد على تعليق","رد تعليقات","رد على رسالة","رد رسائل المتابعين","reply to comment","reply to message"],
  "schedule":["جدولة نشر","أحسن وقت للنشر","وقت النشر","posting schedule","best time to post"],
  "calendar":["تقويم محتوى","خطة محتوى شهرية","content calendar"],
  "competitors":["منافسين","تحليل منافس","competitor"],
  "digital-products":["منتج رقمي","منتجات رقمية","digital product"],
  "sponsorship":["رعاية","براند عاوز","عرض براند","sponsorship","brand deal"],
  "ad-pricing":["تسعير إعلان","سعر الإعلان عندي","ad pricing","sponsored post price"],
  "shop-replies":["رد عميل المحل","عميل بيسأل","ردود عملاء","customer reply"],
  "shop-pricing":["سعر المنتج في محلي","هامش ربح المحل","احسب ربحي","shop pricing","profit margin"],
  "shop-orders":["طلبات المحل","متابعة طلباتي","orders tracking"],
  "lesson":["اشرح درس","شرح درس","اشرح لي درس","درس","مادة","امتحان","explain lesson","study"],
  "summarize":["لخص","تلخيص","summarize","summary"],
  "exam":["أسئلة امتحان","اسئلة امتحانات","تدريب امتحان","exam questions"],
  "study-plan":["خطة مذاكرة","جدول مذاكرة","study plan"],
  "interview":["مقابلة شغل","انترفيو","job interview"],
  "emails":["اكتب إيميل","اكتب ايميل","تقرير شغل","write an email","write a report"],
  "job-plan":["بدور على شغل","ابحث عن عمل","خطة بحث عن شغل","job search"],
  "eng-calc":["حسابات هندسية","تصميم أولي","أحمال","مهندس","engineering calculation"],
  "eng-plans":["مخطط","صورة موقع","قراءة مخطط","blueprint","site photo"],
  "eng-reports":["تقرير فني","عرض سعر فني","technical report","quotation"],
  "hard-calc":["قسط","ميراث","ميزانية","حساب معقد","installment","inheritance","budget"],
  "formal-writing":["شكوى رسمية","طلب رسمي","خطاب رسمي","formal complaint","formal letter"],
  "big-decisions":["محتار بين","قرار كبير","قارن عروض","which should i choose","compare offers"],
  "build-by-talk":["ابني لي موقع","اعمل لي تطبيق","ابني تطبيق","اعمل لي صفحة","اعمل صفحة","صفحة هبوط","صفحة تعريفية","landing page","make me a page","create a page","build me a website","build me an app"],
  "write-code":["اكتب كود","برمج لي","write code","code for"],
  "debug":["خطأ في الكود","ايرور","debug","error in my code","bug"],
  "explain-code":["اشرح الكود","explain this code"],
  "evaluate-software":["قيم البرنامج","قيّم البرنامج","تقييم البرنامج","قيم التطبيق","قيّم التطبيق","تقييم التطبيق","قيم الموقع","قيّم الموقع","تقييم الموقع","قيم الكود","تقييم الكود","مراجعة كود","راجع الكود","افحص الكود","افحص الموقع","افحص التطبيق","نقاط القوة والضعف","عيوب التطبيق","عيوب الموقع","مشاكل الموقع","تقييم برامج","code review","review my code","evaluate this app","evaluate this website","review this website","review my app","website audit","app audit","software evaluation","rate my app","rate my website"],
  "build-app":["بناء موقع","بناء تطبيق","خطة تطبيق","build a website","build an app"],
  "learn-code":["تعلم برمجة","اتعلم برمجة","learn programming","learn coding"],
  "python":["بايثون","python","pandas"],
  "antigravity-build":["antigravity","انتجرافيتي","أنتيجرافيتي","انتيجرافيتي","جوجل انتجرافيتي","ابني تطبيق كامل","build an app for me"],
  "github-prep":["github","جيت هاب","جيتهاب","مستودع","ريبو","commit","كوميت","readme","gitignore","push الكود"],
  "canva-design":["canva","كانفا","تصميم كانفا","بوستر","منشور تصميم","poster design"],
  "figma-ui":["figma","فيجما","واجهة فيجما","تصميم فيجما","تصميم واجهة","واجهة تطبيق","ui design","ux design"],
  "capcut-edit":["capcut","كاب كات","كابكات","مونتاج كاب كات","ترجمة الفيديو","srt"],
  "claude-deep":["claude","كلود","كتابة عميقة","تحليل مستند طويل"],
  "social-grow":["تطوير حسابي","طور حسابي","طوّر حسابي","تطوير حسابات","حساب انستجرام","حساب إنستجرام","حساب فيسبوك","حساب تيك توك","بايو حسابي","زيادة متابعين","نمو الحساب","grow my account","social media account","instagram account"],
  "portfolio":["بورتفوليو","portfolio","معرض أعمالي","صفحة أعمالي","اعمل بورتفوليو"],
  "job-apply":["قدم لي على شغل","التقديم على وظيفة","اقدم على وظيفة","أقدم على وظيفة","خطاب تقديم","كفر لتر","cover letter","متابعة طلبات التوظيف","طلبات التوظيف","متابعة طلبات","تابع طلباتي","apply for a job","job application"]
};
function normalizeText(t){return String(t||"").toLowerCase().replace(/[إأآ]/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي");}
function detectSkill(text){
  const t=normalizeText(text);let best=null,bestScore=0;
  for(const c of window.ASTRA_SKILLS)for(const s of c.skills){
    let score=0;
    for(const kw of (SKILL_KEYWORDS[s.id]||[]))if(t.includes(normalizeText(kw)))score+=kw.length>8?3:2;
    if(t.includes(normalizeText(s.name)))score+=4;
    if(score>bestScore){bestScore=score;best=s;}
  }
  return bestScore>=2?best:null;
}
function openDrawer(){drawer.classList.add("open");scrim.classList.add("show");drawer.setAttribute("aria-hidden","false");}
function closeDrawer(){drawer.classList.remove("open");scrim.classList.remove("show");drawer.setAttribute("aria-hidden","true");}
$("#menuBtn").onclick=openDrawer;$("#closeDrawer").onclick=closeDrawer;scrim.onclick=closeDrawer;
$("#newBtn").onclick=()=>{skill=null;convo={id:Date.now(),title:"محادثة جديدة",messages:[]};hero();};

async function send(text){
  const userEl=addMsg("user",text);
  const siteCards=[...userEl.querySelectorAll(".site-card")];
  let siteEnriched=false;
  const detected=detectSkill(text);
  if(detected)skill=detected;
  convo.messages.push({role:"user",content:text});save();
  const external=window.AstraAgent?AstraAgent.detectExternal(text):null;
  const exec=window.AstraAgent?AstraAgent.tryExecute(text):null;
  if(exec&&!external){
    if(exec.fileLast){
      const last=[...convo.messages].reverse().find(m=>m.role==="assistant");
      if(last)downloadFile("astra-reply.txt",last.content,"text/plain;charset=utf-8");
      exec.result=last?"نزّلت آخر رد كملف ✓":"مفيش رد سابق أنزّله لسه.";
      exec.title="تنزيل ملف";
    }
    renderToolResult(exec);
    if(exec.reminder)scheduleReminder(exec.reminder);
    convo.messages.push({role:"assistant",content:exec.result});save();
    glowLogo();
    if(voiceMode)speak(exec.result,()=>{if(voiceMode)startListening(true);});
    return;
  }
  const typing=addMsg("bot",/(?:https?:\/\/|www\.)/i.test(text)?"بفتح الرابط…":"بنفّذ…",{plain:true});typing.classList.add("typing");
  setLogo("thinking");
  $("#sendBtn").disabled=true;
  try{
    const r=await fetch("/api/chat",{method:"POST",headers:await authHeaders(),
      body:JSON.stringify({skillId:skill?skill.id:null,memory:memoryPayload(),messages:convo.messages.slice(-20)})});
    const data=await r.json().catch(()=>({}));
    typing.remove();
    if(r.status===503||data.error==="setup"){
      const setupText="لسه في الإعداد. جرّب بعد شوية.";
      addMsg("bot",setupText);
      if(voiceMode)speak(setupText,()=>{if(voiceMode)startListening(true);});
      return;
    }
    if(data.error==="auth_required"||data.error==="auth_invalid"){
      const t="سجّل دخولك من القائمة وكمل.";
      addMsg("bot",t);if(voiceMode)speak(t,()=>{if(voiceMode)startListening(true);});return;
    }
    if(data.error==="invite_required"){
      const t="فعّل دعوتك من «حسابي» وكمل.";
      addMsg("bot",t);if(voiceMode)speak(t,()=>{if(voiceMode)startListening(true);});return;
    }
    if(data.error==="rate_limit"){
      const t="استنى شوية وجرّب تاني.";
      addMsg("bot",t);if(voiceMode)speak(t,()=>{if(voiceMode)startListening(true);});return;
    }
    if(!r.ok||!data.reply)throw new Error(data.error||r.status);
    enrichSitePreviews(siteCards,data.sources);siteEnriched=true;
    let reply=data.reply;
    const source=data.sources&&data.sources[0];
    if(source&&source.url&&!reply.includes(source.url))reply+="\n\nالمصدر: "+source.url;
    const replyEl=addMsg("bot",reply);
    if(external)appendApprovalCard(replyEl,external,reply);
    convo.messages.push({role:"assistant",content:reply});save();
    if(voiceMode)speak(data.reply,()=>{if(voiceMode)startListening(true);});
  }catch(e){
    typing.remove();
    const errText="الاتصال وقع. جرّب تاني.";
    addMsg("bot",errText);
    if(voiceMode)speak(errText,()=>{if(voiceMode)startListening(true);});
  }finally{
    if(!siteEnriched)siteCards.forEach(card=>{
      const desc=card.querySelector(".site-desc");
      if(desc&&desc.textContent==="بجيب معلوماته…")desc.textContent="المعاينة قدامك. المعلومات ما وصلتش دلوقتي.";
    });
    $("#sendBtn").disabled=false;if(!voiceMode||!recognition)setLogo("idle");glowLogo();
  }
}
$("#composer").addEventListener("submit",e=>{
  e.preventDefault();const t=input.value.trim();if(!t)return;
  input.value="";input.style.height="auto";send(t);
});
input.addEventListener("input",()=>{input.style.height="auto";input.style.height=Math.min(input.scrollHeight,120)+"px";});
input.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();$("#composer").requestSubmit();}});

// صوت: إدخال بالميكروفون إن توفر
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
const mic=$("#micBtn"),voiceModeBtn=$("#voiceModeBtn");
if(!SR){mic.title="الميكروفون مش متاح في المتصفح ده";voiceModeBtn.title="وضع الصوت مش متاح في المتصفح ده";}
function stopListening(){
  if(recognition){try{recognition.stop();}catch(e){}recognition=null;}
  mic.classList.remove("listening");mic.textContent="🎤";if(document.body.dataset.logo==="listening")setLogo("idle");
}
function setVoiceMode(on){
  voiceMode=on;
  voiceModeBtn.classList.toggle("active",on);
  voiceModeBtn.setAttribute("aria-pressed",on?"true":"false");
  voiceModeBtn.textContent=on?"■":"◉";
  if(!on){stopListening();if("speechSynthesis"in window)speechSynthesis.cancel();}
}
function startListening(continuous){
  if(!SR){addMsg("bot","الميكروفون مش متاح هنا. اكتب طلبك.");setVoiceMode(false);return;}
  stopListening();
  const rec=new SR();recognition=rec;rec.lang=navigator.language||"ar";rec.interimResults=false;
  mic.classList.add("listening");mic.textContent="⏺";setLogo("listening");
  let gotResult=false;
  rec.onresult=e=>{gotResult=true;input.value=e.results[0][0].transcript;$("#composer").requestSubmit();};
  rec.onerror=e=>{
    mic.classList.remove("listening");mic.textContent="🎤";if(recognition===rec)recognition=null;if(document.body.dataset.logo==="listening")setLogo("idle");
    if(continuous&&voiceMode&&e.error!=="not-allowed"&&e.error!=="service-not-allowed")setTimeout(()=>{if(voiceMode)startListening(true);},700);
    else if(continuous)setVoiceMode(false);
  };
  rec.onend=()=>{
    mic.classList.remove("listening");mic.textContent="🎤";if(recognition===rec)recognition=null;if(document.body.dataset.logo==="listening")setLogo("idle");
    if(continuous&&voiceMode&&!gotResult)setTimeout(()=>{if(voiceMode)startListening(true);},700);
  };
  try{rec.start();}catch(e){if(continuous)setVoiceMode(false);}
}
mic.onclick=()=>startListening(false);
voiceModeBtn.onclick=()=>{
  if(voiceMode){setVoiceMode(false);return;}
  setVoiceMode(true);startListening(true);
};


// نظام التسجيل بالدعوات: كل مستخدم له 10 دعوات برابطه الشخصي.
// الحفظ محلي في النسخة الحالية؛ الحفظ الخادمي والحسابات مرحلة تالية.
// المستخدم الحالي على جهازه (قبل نظام الدعوات) لا يُمنع فجأة: أي أثر
// محلي سابق (كود دعوة/محادثات/ذاكرة) يعتبره مسجلاً ويكمل عادي.
const INVITE_LIMIT=10;
function storedInviteCode(){return localStorage.getItem("astra_invite_code");}
function inviteCode(){
  let c=storedInviteCode();
  if(!c){c=Math.random().toString(36).slice(2,10);localStorage.setItem("astra_invite_code",c);}
  return c;
}
function loadAccount(){
  try{return JSON.parse(localStorage.getItem("astra_account")||"null")}catch(e){return null}
}
function saveAccount(acc){localStorage.setItem("astra_account",JSON.stringify(acc));}
function isExistingUser(){
  if(storedInviteCode()||localStorage.getItem("astra_memory")||localStorage.getItem("astra_feedback"))return true;
  try{return JSON.parse(localStorage.getItem("astra_history")||"[]").length>0}catch(e){return false}
}
function ensureAccount(){
  let acc=loadAccount();
  if(acc)return acc;
  if(isExistingUser()){
    acc={registeredAt:new Date().toISOString(),source:"existing",inviteLimit:INVITE_LIMIT};
    saveAccount(acc);inviteCode();
    return acc;
  }
  return null;
}
function invitesUsed(){
  const n=parseInt(localStorage.getItem("astra_invites_count")||"0",10)||0;
  return Math.min(INVITE_LIMIT,Math.max(0,n));
}
function invitesRemaining(){return INVITE_LIMIT-invitesUsed();}
function renderInvite(){
  const acc=loadAccount();
  const linkInput=$("#inviteLink"),countEl=$("#inviteCount"),statusEl=$("#accountStatus"),bar=$("#inviteProgressBar");
  const copyBtn=$("#inviteCopy"),shareBtn=$("#inviteShare");
  if(!acc){
    if(linkInput)linkInput.value="";
    if(countEl)countEl.textContent="سجّل بدعوة الأول عشان يظهر رابطك ودعواتك العشرة.";
    if(statusEl)statusEl.textContent="لسه مش مسجل على الجهاز ده.";
    if(bar)bar.style.width="0%";
    if(copyBtn)copyBtn.disabled=true;
    if(shareBtn)shareBtn.disabled=true;
    return "";
  }
  const code=inviteCode();
  const link=location.origin+location.pathname+"?ref="+code;
  const used=invitesUsed(),remaining=invitesRemaining();
  if(linkInput)linkInput.value=link;
  if(countEl)countEl.textContent="دعوات مستخدمة: "+used+" من "+INVITE_LIMIT+" · متبقية: "+remaining+(remaining===0?" — خلصت دعواتك العشرة.":"");
  if(statusEl)statusEl.textContent=(acc.name?"مسجل محلياً باسم "+acc.name+". ":"مسجل محلياً على الجهاز ده. ")+(acc.source==="existing"?"أنت مستخدم حالي، ودخولك مكمل عادي.":acc.invitedBy?"دخلت بدعوة من مستخدم موجود.":"");
  if(bar)bar.style.width=(used/INVITE_LIMIT*100)+"%";
  if(copyBtn)copyBtn.disabled=remaining===0;
  if(shareBtn)shareBtn.disabled=remaining===0;
  return link;
}
// دعوة معلّقة من الرابط (?ref=...) لزائر لسه ما سجلش
let pendingInvite=null;
(function trackInvite(){
  try{
    const ref=new URLSearchParams(location.search).get("ref");
    if(!ref)return;
    const acc=ensureAccount();
    if(acc&&ref===storedInviteCode()){
      // فتح رابطك على جهازك يتحسب دعوة مستخدمة، مرة واحدة في الجلسة، وبحد أقصى 10
      if(!sessionStorage.getItem("astra_ref_seen")&&invitesUsed()<INVITE_LIMIT){
        sessionStorage.setItem("astra_ref_seen","1");
        localStorage.setItem("astra_invites_count",String(invitesUsed()+1));
      }
    }else if(!acc){
      pendingInvite=ref;
    }
  }catch(e){}
})();
function extractInviteCode(value){
  const v=String(value||"").trim();
  if(!v)return null;
  try{
    const ref=new URL(v).searchParams.get("ref");
    if(ref)return ref;
  }catch(e){}
  return v;
}
function showInviteGate(){
  const gate=$("#inviteGate");if(!gate)return;
  const note=$("#gateInviteNote"),codeWrap=$("#gateCodeWrap");
  if(pendingInvite){
    if(note)note.textContent="✓ وصلك رابط دعوة. سجّل وادخل على طول.";
    if(codeWrap)codeWrap.hidden=true;
  }else{
    if(note)note.textContent="لو معاك رابط دعوة من مستخدم موجود، الصقه هنا وادخل. لو لسه معاكش، اطلب دعوة من حد بيستخدم Astra.";
    if(codeWrap)codeWrap.hidden=false;
  }
  gate.hidden=false;
  const nameInput=$("#gateName");if(nameInput)nameInput.focus();
}
const gateEnterBtn=$("#gateEnter");
if(gateEnterBtn)gateEnterBtn.onclick=()=>{
  const err=$("#gateError");
  const code=pendingInvite||extractInviteCode($("#gateCode").value);
  if(!code||!/^[A-Za-z0-9_-]{6,32}$/.test(code)){
    if(err)err.textContent="الصق رابط دعوة صحيح الأول.";
    return;
  }
  if(code===storedInviteCode()){
    if(err)err.textContent="ده رابطك أنت. الدخول بيكون بدعوة من مستخدم تاني.";
    return;
  }
  const acc={registeredAt:new Date().toISOString(),source:"invite",invitedBy:code,inviteLimit:INVITE_LIMIT};
  const name=$("#gateName").value.trim().slice(0,120);
  if(name)acc.name=name;
  saveAccount(acc);
  localStorage.setItem("astra_invited_by",code);
  let own=inviteCode();
  while(own===code){localStorage.removeItem("astra_invite_code");own=inviteCode();}
  pendingInvite=null;
  $("#inviteGate").hidden=true;
  renderInvite();
  input.focus();
};
if(!ensureAccount())showInviteGate();

$("#inviteCopy").onclick=async()=>{
  if(invitesRemaining()===0){renderInvite();return;}
  const link=renderInvite();if(!link)return;
  try{await navigator.clipboard.writeText(link);$("#inviteCopy").textContent="اتنسخ ✓";}
  catch(e){$("#inviteLink").select();document.execCommand("copy");$("#inviteCopy").textContent="اتنسخ ✓";}
  setTimeout(()=>$("#inviteCopy").textContent="نسخ الرابط",2000);
};
$("#inviteShare").onclick=async()=>{
  if(invitesRemaining()===0){renderInvite();return;}
  const link=renderInvite();if(!link)return;
  const text="دي دعوتي ليك لـAstra، مساعد ذكي بيرد بلغتك ولهجتك وبيساعدك تخلص مهامك. الدخول بالدعوة، ودي واحدة من دعواتي العشرة: "+link;
  try{
    if(navigator.share)await navigator.share({title:"Astra",text:text,url:link});
    else{await navigator.clipboard.writeText(text);$("#inviteShare").textContent="اتنسخ ✓";setTimeout(()=>$("#inviteShare").textContent="مشاركة",2000);}
  }catch(e){}
};

// محرك الأدوات ومركز الموافقات وسجل النشاط
if(window.AstraTools){
  window.AstraToolEngine=window.AstraTools.createEngine({onEvent:()=>renderApprovals()});
}
function renderApprovals(){
  const box=$("#approvalsList"),act=$("#activityList");
  if(!box||!window.AstraToolEngine)return;
  const pending=window.AstraToolEngine.pendingApprovals();
  box.innerHTML=pending.length?"":"<p class='memory-note'>مفيش موافقات معلّقة.</p>";
  pending.forEach(req=>{
    const d=document.createElement("div");d.className="connect-card";
    const head=document.createElement("div");head.className="connect-card-head";
    const name=document.createElement("span");name.textContent=req.toolName;
    const st=document.createElement("span");st.className="connect-status";st.textContent="بانتظار موافقتك";
    head.append(name,st);
    const sum=document.createElement("p");sum.textContent=req.summary;
    const actions=document.createElement("div");actions.className="memory-actions";
    const yes=document.createElement("button");yes.type="button";yes.textContent="أوافق";
    const no=document.createElement("button");no.type="button";no.textContent="أرفض";
    const decide=approved=>{
      window.AstraToolEngine.decide(req.id,approved);
      if(window.AstraAuth)window.AstraAuth.syncToolEvent({action:"decide",toolId:req.toolId,summary:req.summary,fingerprint:req.fingerprint,approved});
      renderApprovals();
    };
    yes.onclick=()=>decide(true);no.onclick=()=>decide(false);
    actions.append(yes,no);d.append(head,sum,actions);box.appendChild(d);
  });
  if(act){
    const items=window.AstraToolEngine.activity().slice(-12).reverse();
    act.innerHTML=items.length?"":"<p class='memory-note'>مفيش نشاط لسه.</p>";
    items.forEach(e=>{
      const p=document.createElement("p");p.className="memory-note";
      p.textContent=new Date(e.at).toLocaleString()+" — "+(e.summary||e.type);
      act.appendChild(p);
    });
  }
}
const clearActivityBtn=$("#clearActivity");
if(clearActivityBtn)clearActivityBtn.onclick=()=>{
  if(window.AstraToolEngine)window.AstraToolEngine.clearActivity();
  renderApprovals();
};

// الحساب الخادمي (Supabase) عند إعداده؛ من غيره الوضع المحلي يكمل.
async function renderAccount(){
  const box=$("#accountBox");if(!box)return;
  const status=$("#accountServerStatus");
  if(!window.AstraAuth||!window.AstraAuth.configured()){
    if(status)status.textContent="الحسابات الخادمية لسه في الإعداد. تسجيلك ودعواتك محليان على جهازك دلوقتي.";
    return;
  }
  const session=await window.AstraAuth.getSession().catch(()=>null);
  const form=$("#accountForm"),signed=$("#accountSigned");
  if(form)form.hidden=!!session;
  if(signed)signed.hidden=!session;
  if(!session){
    if(status)status.textContent="سجّل بحسابك عشان دعواتك وذاكرتك يشتغلوا من أي جهاز.";
    return;
  }
  if(status)status.textContent="مسجل دخول: "+(session.user&&session.user.email||"");
  try{
    const stats=await window.AstraAuth.inviteStats();
    if(stats&&stats.ok){
      const link=location.origin+location.pathname+"?ref="+stats.code;
      const linkInput=$("#inviteLink");if(linkInput)linkInput.value=link;
      const countEl=$("#inviteCount");
      if(countEl)countEl.textContent="دعوات مستخدمة: "+stats.used+" من "+stats.limit+" · متبقية: "+stats.remaining+" (عدّ خادمي)";
      const bar=$("#inviteProgressBar");if(bar)bar.style.width=(stats.used/stats.limit*100)+"%";
      const copyBtn=$("#inviteCopy"),shareBtn=$("#inviteShare");
      if(copyBtn)copyBtn.disabled=stats.remaining===0;
      if(shareBtn)shareBtn.disabled=stats.remaining===0;
      const accStatus=$("#accountStatus");
      if(accStatus)accStatus.textContent="مسجل بحساب خادمي، ودعواتك محسوبة على الخادم.";
      const note=$("#inviteServerNote");
      if(note)note.textContent="رابطك وعدّ دعواتك خادميان وبيشتغلوا من أي جهاز.";
    }else if(stats&&stats.error==="invite_required"){
      if(status)status.textContent="مسجل دخول، ولسه محتاج تستبدل دعوة عشان تفعّل حسابك ودعواتك العشرة.";
      const redeem=$("#accountRedeem");if(redeem)redeem.hidden=false;
    }
  }catch(e){}
  // ذاكرة الحساب تسبق المحلية عند تسجيل الدخول
  try{
    const mem=await window.AstraAuth.loadMemory();
    if(mem){
      localStorage.setItem("astra_memory",JSON.stringify({
        enabled:!!mem.enabled,name:mem.name||"",job:mem.job||"",preferences:mem.preferences||""
      }));
      renderMemory();
    }
  }catch(e){}
}
function accountError(e){
  const status=$("#accountServerStatus");
  if(status)status.textContent="حصلت مشكلة: "+(e&&e.message||e);
}
const signInBtn=$("#accountSignIn"),signUpBtn=$("#accountSignUp"),signOutBtn=$("#accountSignOut"),redeemBtn=$("#accountRedeemBtn");
if(signInBtn)signInBtn.onclick=async()=>{
  try{await window.AstraAuth.signIn($("#accountEmail").value.trim(),$("#accountPassword").value);renderAccount();}
  catch(e){accountError(e);}
};
if(signUpBtn)signUpBtn.onclick=async()=>{
  try{
    const r=await window.AstraAuth.signUp($("#accountEmail").value.trim(),$("#accountPassword").value);
    const status=$("#accountServerStatus");
    if(r.needsEmailConfirm&&status)status.textContent="اتعمل حسابك. أكّد إيميلك من الرسالة اللي وصلتك، وبعدين سجّل دخولك واستبدل دعوتك.";
    renderAccount();
  }catch(e){accountError(e);}
};
if(signOutBtn)signOutBtn.onclick=async()=>{await window.AstraAuth.signOut();renderAccount();renderInvite();};
if(redeemBtn)redeemBtn.onclick=async()=>{
  const raw=$("#accountInviteCode").value.trim();
  const code=extractInviteCode(raw);
  if(!code){accountError(new Error("الصق رابط أو كود الدعوة الأول"));return;}
  try{
    const r=await window.AstraAuth.redeemInvite(code,$("#gateName")?$("#gateName").value.trim():"");
    if(!r||!r.ok)throw new Error(r&&r.error==="invite_exhausted"?"الدعوة دي خلصت استخداماتها":
      r&&r.error==="invite_own"?"ده رابطك أنت، الدخول بدعوة من مستخدم تاني":
      r&&r.error==="already_registered"?"حسابك مفعّل أصلاً":"رابط الدعوة مش صحيح");
    saveAccount({registeredAt:new Date().toISOString(),source:"server-invite",inviteLimit:10});
    const gate=$("#inviteGate");if(gate)gate.hidden=true;
    renderAccount();renderInvite();
  }catch(e){accountError(e);}
};
renderApprovals();renderAccount();

renderHistory();renderMemory();renderInvite();hero();
})();
