/* RD Trials standalone: Firebase stands in for the Claude page capabilities (db, assets).
   Data lives in the owner's own Firebase project; only his Google account can read or write it. */
(function(){
"use strict";
var CFG=window.RD_FB_CONFIG;window.RD_SHIM_V="9";window.__RD_PWA=1;
var fb=window.firebase;fb.initializeApp(CFG);
var auth=fb.auth(),fs=fb.firestore();
try{fs.enablePersistence({synchronizeTabs:true}).catch(function(){})}catch(e){}
auth.setPersistence(fb.auth.Auth.Persistence.LOCAL).catch(function(){});
var readyFn,ready=new Promise(function(r){readyFn=r});
var wait=function(p,ms){return Promise.race([p,new Promise(function(r){setTimeout(r,ms)})])};

/* ---------- sign-in screen ---------- */
function loginBox(show,msg){var o=document.getElementById("rdlogin");
  if(!show){if(o)o.remove();return}
  if(!o){o=document.createElement("div");o.id="rdlogin";document.body.appendChild(o)}
  o.style.cssText="position:fixed;inset:0;z-index:200;background:#6F0A42;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;text-align:center;font:16px 'Noto Naskh Arabic',sans-serif;direction:rtl";
  o.innerHTML='<img src="icon-192.png" style="width:96px;border-radius:20px;background:#fff"><div style="font-size:22px;font-weight:700">تجارب البحث والتطوير</div><div style="font-size:14px;opacity:.9;margin-top:4px">إعداد <b>رياض زهر</b><br><span dir="ltr">Prepared by Riyad Zahr</span></div><div>ادخل مرة واحدة بحساب Google الخاص بك. بعدها يعمل التطبيق بلا إنترنت أيضاً.</div>'+
    '<button id="rdgo" style="font:inherit;font-size:18px;padding:14px 22px;border:0;border-radius:14px;background:#fff;color:#6F0A42;font-weight:700">دخول بحساب Google</button><div id="rdlm" style="font-size:13px;opacity:.85">'+(msg||"")+'</div>';
  document.getElementById("rdgo").onclick=function(){var p=new fb.auth.GoogleAuthProvider();p.setCustomParameters({prompt:"select_account"});
    auth.signInWithPopup(p).catch(function(e){if(e&&(e.code==="auth/popup-blocked"||e.code==="auth/operation-not-supported-in-this-environment"))return auth.signInWithRedirect(p);var m=document.getElementById("rdlm");if(m)m.textContent="تعذّر الدخول: "+(e.code||e.message)})}}
auth.getRedirectResult().catch(function(e){loginBox(true,"تعذّر الدخول: "+(e.code||e.message))});
var signedOnce=false;
auth.onAuthStateChanged(function(u){if(u&&/@rd-station\.local$/i.test(String(u.email||""))){auth.signOut();return}if(u){signedOnce=true;loginBox(false);readyFn(dbApi)}
  else{var go=function(){if(document.body)loginBox(true);else setTimeout(go,50)};go()}});
window.rdSignOut=function(){auth.signOut()};

/* ---------- db: same shape as the Claude page database ----------
   Each record is stored as one JSON text field: Firestore refuses lists inside lists, which trial plans use. */
function enc(d){return{__j:JSON.stringify(d===undefined?null:d),at:Date.now()}}
function dec(d){if(d&&typeof d.__j==="string"){try{return JSON.parse(d.__j)}catch(e){return null}}return d}
function wDoc(x){return{id:x.id,exists:x.exists,ref:x.ref,metadata:x.metadata,data:function(){return x.exists?dec(x.data()):undefined}}}
function wQ(q){var docs=q.docs.map(wDoc);return{docs:docs,size:docs.length,empty:!docs.length,metadata:q.metadata,forEach:function(f){docs.forEach(f)},
  docChanges:function(){return q.docChanges().map(function(c){return{type:c.type,doc:wDoc(c.doc),oldIndex:c.oldIndex,newIndex:c.newIndex}})}}}
function docApi(c,id){var r=fs.collection(c).doc(id);
  return{get:function(){return r.get().catch(function(){return r.get({source:"cache"})}).then(wDoc)},
    set:function(d){return wait(r.set(enc(d)),1500)},
    delete:function(){return wait(r.delete(),1500)},
    onSnapshot:function(a,b){return r.onSnapshot(function(x){a(wDoc(x))},b)}}}
function colApi(c){var q=fs.collection(c);return{doc:function(id){return docApi(c,id)},
  onSnapshot:function(a,b){return q.onSnapshot({includeMetadataChanges:false},function(x){a(wQ(x))},b)},
  get:function(o){return q.get(o).then(wQ)}}}
function clean(o){return JSON.parse(JSON.stringify(o===undefined?null:o))}
var dbApi={collection:colApi};

/* ---------- pictures: stored as compressed JPEG text in the database ---------- */
function shrink(blob,max,q){return new Promise(function(res){var u=URL.createObjectURL(blob),im=new Image();
  im.onload=function(){var s=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement("canvas");c.width=Math.round(im.width*s);c.height=Math.round(im.height*s);
    c.getContext("2d").drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);res(c.toDataURL("image/jpeg",q))};
  im.onerror=function(){URL.revokeObjectURL(u);var f=new FileReader();f.onload=function(){res(String(f.result))};f.readAsDataURL(blob)};im.src=u})}
async function putPic(id,blob){var d=await shrink(blob,1600,0.8);if(d.length>950000)d=await shrink(blob,1200,0.7);if(d.length>950000)d=await shrink(blob,900,0.6);
  await wait(fs.collection("blobs").doc(id).set({d:d,at:Date.now()}),1500);cache[id]=d;return d}
var assetsApi={upload:async function(blob,o){var id=Date.now().toString(36)+Math.random().toString(36).slice(2,8);await putPic(id,blob);return{id:id,url:"/_blob/"+id}},
  delete:function(id){return wait(fs.collection("blobs").doc(id).delete(),1500)}};
var cache={},busy={};window.RD_PIC={ok:0,miss:0,fail:0,err:"",last:""};
function picId(src){var m=/\/_blob\/([^?#"]+)/.exec(src);if(m)return m[1];m=/(?:^|\/)photos\/(t\/)?([^\/]+)\.jpg/.exec(src);if(m)return "p_"+(m[1]?"t_":"")+m[2];return null}
async function loadPic(id){if(cache[id])return cache[id];if(busy[id])return busy[id];
  busy[id]=fs.collection("blobs").doc(id).get().catch(function(e){window.RD_PIC.err=((e&&e.code)||String(e))+" · "+id;return fs.collection("blobs").doc(id).get({source:"cache"})}).then(function(s){var d=s&&s.exists?s.data().d:"";if(d){cache[id]=d;window.RD_PIC.ok++}else{window.RD_PIC.miss++;window.RD_PIC.last=id}delete busy[id];return d}).catch(function(e){window.RD_PIC.fail++;window.RD_PIC.err=((e&&e.code)||String(e))+" · "+id;delete busy[id];return ""});return busy[id]}
function fixImg(im){var s=im.getAttribute("src")||"";if(!s||s.indexOf("data:")===0||s.indexOf("blob:")===0)return;var id=picId(s);if(!id)return;
  im.setAttribute("data-rd",s);im.removeAttribute("src");ready.then(function(){return loadPic(id)}).then(function(d){if(d&&im.getAttribute("data-rd")===s)im.src=d})}
function scan(n){if(!n||n.nodeType!==1)return;if(n.tagName==="IMG")fixImg(n);var l=n.querySelectorAll?n.querySelectorAll("img[src]"):[];for(var i=0;i<l.length;i++)fixImg(l[i])}
new MutationObserver(function(ms){ms.forEach(function(m){if(m.type==="attributes")fixImg(m.target);else m.addedNodes.forEach(scan)})})
  .observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:["src"]});
/* links that open a full photo */
document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[href]");if(!a)return;var id=picId(a.getAttribute("href")||"");if(!id)return;
  e.preventDefault();loadPic(id).then(function(d){if(!d)return;var w=window.open();if(w)w.document.write('<img src="'+d+'" style="max-width:100%">')})},true);

/* ---------- recipe library: kept in the database in parts ---------- */
var f0=window.fetch.bind(window);
window.fetch=function(u,o){var s=String(u&&u.url||u);
  if(/(^|\/)library\.json/.test(s))return ready.then(function(){return fs.collection("lib").get().catch(function(){return fs.collection("lib").get({source:"cache"})})}).then(function(q){
      var parts=q.docs.map(function(d){return d.data()}).sort(function(a,b){return a.i-b.i}).map(function(x){return x.t}).join("");
      if(!parts)return new Response("",{status:404});return new Response(parts,{status:200,headers:{"Content-Type":"application/json"}})});
  return f0(u,o)};

/* ---------- capabilities the page asks for ---------- */
window.claude={use:function(name){
  if(name==="db")return ready;
  if(name==="assets")return ready.then(function(){return assetsApi});
  if(name==="downloads")return Promise.resolve({save:function(o){var u=URL.createObjectURL(o.data),a=document.createElement("a");a.href=u;a.download=o.filename||"file";document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(u);a.remove()},4000);return Promise.resolve()}});
  var e=new Error("na");e.code="na";return Promise.reject(e)}};

/* ---------- one-time import of everything from the Claude app ---------- */
window.rdImportAll=async function(inp){var f=inp.files&&inp.files[0];inp.value="";if(!f)return;var st=document.getElementById("rdimp");
  var say=function(t){window.RD_IMP=t;var e=document.getElementById("rdimp");if(e)e.textContent=t;else if(st)st.textContent=t};say("جارٍ القراءة…");var E;try{E=JSON.parse(await f.text())}catch(e){say("الملف غير صالح");return}
  if(!E||E.kind!=="rd-full"){say("هذا ليس ملف النقل الكامل");return}
  await ready;var u=auth.currentUser,who=u?String(u.email||""):"";
  var jobs=[];["trials","records","media","changes"].forEach(function(c){Object.keys(E[c]||{}).forEach(function(k){jobs.push([c,k,enc(E[c][k])])})});
  if(E.lib){var t=JSON.stringify(E.lib),sz=300000;for(var i=0;i*sz<t.length;i++)jobs.push(["lib","p"+String(i).padStart(3,"0"),{i:i,t:t.slice(i*sz,(i+1)*sz)}])}
  Object.keys(E.pics||{}).forEach(function(id){var d=E.pics[id];if(d&&d.length<1000000)jobs.push(["blobs",id,{d:d,at:Date.now()}])});
  var n=0,tot=jobs.length;say("جارٍ النقل 0 / "+tot+" · "+who);
  try{
    /* first write alone: shows a permission or network problem at once */
    var first=jobs.shift();await Promise.race([fs.collection(first[0]).doc(first[1]).set(first[2]).catch(function(e){e.where=first[0]+"/"+first[1];throw e}),new Promise(function(_,rej){setTimeout(function(){rej({code:"timeout"})},45000)})]);n++;
    for(var a=0;a<jobs.length;a+=8){await Promise.all(jobs.slice(a,a+8).map(function(j){return fs.collection(j[0]).doc(j[1]).set(j[2]).catch(function(e){e.where=j[0]+"/"+j[1]+" ("+Math.round(JSON.stringify(j[2]).length/1024)+" KB)";throw e})}));n=Math.min(tot,n+8);say("جارٍ النقل "+n+" / "+tot)}
    if(E.appKey){localStorage.setItem("rd_k",E.appKey);await fs.collection("cfg").doc("k").set({k:E.appKey,at:Date.now()})}
  }catch(e){var c=(e&&e.code)||String(e);
    say(c==="permission-denied"?"قاعدة البيانات رفضت الحساب "+who+". ادخل بالبريد الصحيح.":c==="timeout"?"لا ردّ من قاعدة البيانات. تحقق من الإنترنت ثم أعد المحاولة.":"تعذّر النقل: "+c+" · "+((e&&e.where)||"")+" · "+String((e&&e.message)||"").slice(0,160));
    if(st&&c==="permission-denied"){var b=document.createElement("button");b.textContent="تبديل الحساب";b.style.cssText="font:inherit;margin-top:10px;padding:10px 18px;border:0;border-radius:12px";b.onclick=function(){auth.signOut().then(function(){location.reload()})};st.appendChild(document.createElement("br"));st.appendChild(b)}
    return}
  localStorage.setItem("rd_full_imp",String(Date.now()));say("✓ نُقل كل شيء: "+tot+" عنصر.");
  if(!window.__RD_MOUNTED&&window.rdBootGo)setTimeout(window.rdBootGo,600)};
})();
/* home-page card in the standalone app */
window.pwaBox=function(){var u=firebase.auth().currentUser,done=localStorage.getItem("rd_full_imp");
  return '<div class="card emb" style="border-color:#6F0A42;background:#FBF3F7"><b>📱 التطبيق المستقل</b> · يعمل بلا Claude وبلا إنترنت، ويتزامن وحده بين الهاتف واللابتوب.'+
   '<div class="lbl">الحساب: '+(u?String(u.email||"").replace(/</g,""):"—")+' · <a href="#" onclick="rdSignOut();return false">خروج</a></div>'+
   '<div class="lbl" dir="ltr" style="text-align:right">'+(function(){var P=window.RD_PIC||{};return 'الصور: ظاهرة '+(P.ok||0)+' · غير موجودة '+(P.miss||0)+(P.last?' ('+P.last+')':'')+' · خطأ '+(P.fail||0)+(P.err?' · '+String(P.err).replace(/</g,'').slice(0,80):'')+' · نسخة '+window.RD_SHIM_V})()+'</div>'+
   ('<label class="btn ghost" style="display:block;text-align:center;margin-top:8px">📥 استورد ملف النقل من تطبيق Claude<input type="file" accept=".json,application/json" hidden onchange="rdImportAll(this)"></label><div class="lbl" id="rdimp">'+String(window.RD_IMP||(done?"آخر نقل "+new Date(+done).toLocaleString("en-GB",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}):"")).replace(/</g,"")+'</div>')+'</div>'};
/* ---------- Google Drive transport for automatic sync (shim 9) ----------
   Token from the owner's own Google sign-in, Drive scopes; lives about one hour, then one tap renews it. */
(function(){
var DS=["https://www.googleapis.com/auth/drive.readonly","https://www.googleapis.com/auth/drive.file"];
var tok=function(){try{var t=JSON.parse(localStorage.getItem("rd_dt")||"null");return t&&t.exp>Date.now()+60000?t.v:""}catch(e){return ""}};
var api="https://www.googleapis.com/drive/v3/files";
function req(url,opt){var t=tok();if(!t)return Promise.reject({code:"need_token"});opt=opt||{};opt.headers=Object.assign({Authorization:"Bearer "+t},opt.headers||{});
  return fetch(url,opt).then(function(r){if(r.status===401){localStorage.removeItem("rd_dt");throw {code:"need_token"}}if(!r.ok)return r.text().then(function(x){throw {code:"drive_"+r.status,message:x.slice(0,120)}});return r})}
var fid={};
function folder(name,make){if(fid[name])return Promise.resolve(fid[name]);
  var q="name = '"+name+"' and mimeType = 'application/vnd.google-apps.folder' and trashed = false";
  return req(api+"?q="+encodeURIComponent(q)+"&fields=files(id,name)&pageSize=5").then(function(r){return r.json()}).then(function(j){var f=(j.files||[])[0];if(f){fid[name]=f.id;return f.id}
    if(!make)return "";return req(api,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:name,mimeType:"application/vnd.google-apps.folder"})}).then(function(r){return r.json()}).then(function(x){fid[name]=x.id;return x.id})})}
window.rdDrive={
  ready:function(){return !!tok()},
  connect:function(){var u=firebase.auth().currentUser;var p=new firebase.auth.GoogleAuthProvider();DS.forEach(function(s){p.addScope(s)});if(u&&u.email)p.setCustomParameters({login_hint:u.email});
    var go=u?u.reauthenticateWithPopup(p):firebase.auth().signInWithPopup(p);
    return go.then(function(res){var c=res&&res.credential;if(!c||!c.accessToken)throw {code:"need_token"};localStorage.setItem("rd_dt",JSON.stringify({v:c.accessToken,exp:Date.now()+55*60000}))}).catch(function(e){alert("تعذّر وصل Drive: "+((e&&e.code)||e));throw e})},
  put:function(name,text){return folder("RD_sync_pwa",true).then(function(pid){var b="rdsx"+Date.now();
    var body="--"+b+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+JSON.stringify({name:name,parents:[pid],mimeType:"application/json"})+"\r\n--"+b+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+text+"\r\n--"+b+"--";
    return req("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id",{method:"POST",headers:{"Content-Type":"multipart/related; boundary="+b},body:body})})},
  list:function(){return folder("RD_sync",false).then(function(pid){if(!pid)return [];var q="'"+pid+"' in parents and name contains 'RD_sync_c_' and trashed = false";
    return req(api+"?q="+encodeURIComponent(q)+"&orderBy=createdTime desc&pageSize=50&fields=files(id,name)").then(function(r){return r.json()}).then(function(j){return j.files||[]})})},
  get:function(id){return req(api+"/"+id+"?alt=media").then(function(r){return r.text()})}
};
})();
