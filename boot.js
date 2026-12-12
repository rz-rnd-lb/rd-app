/* RD Trials standalone loader: the app itself is stored encrypted (app.enc).
   The key reaches this device only from the owner's transfer file or his own database. */
(function(){
"use strict";
var LS="rd_k";
function b64(s){var b=atob(s),u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u}
function screen(html){var o=document.getElementById("rdboot");if(!o){o=document.createElement("div");o.id="rdboot";document.body.appendChild(o)}
  o.style.cssText="position:fixed;inset:0;z-index:150;background:#6F0A42;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;text-align:center;font:16px 'Noto Naskh Arabic',sans-serif;direction:rtl";
  o.innerHTML='<img src="icon-192.png" style="width:96px;border-radius:20px;background:#fff">'+html;return o}
function clear(){var o=document.getElementById("rdboot");if(o)o.remove()}
async function open(k){
  var r=await fetch("app.enc",{cache:"no-cache"}).catch(function(){return caches.match("app.enc")});
  if(!r||!r.ok)throw new Error("no-app");
  var raw=b64((await r.text()).trim()),key=await crypto.subtle.importKey("raw",b64(k),"AES-GCM",false,["decrypt"]);
  var plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:raw.slice(0,12)},key,raw.slice(12));
  return new TextDecoder().decode(plain)}
function mount(html){
  var d=new DOMParser().parseFromString(html,"text/html");
  for(var a of d.documentElement.attributes)document.documentElement.setAttribute(a.name,a.value);
  for(var a2 of d.body.attributes)document.body.setAttribute(a2.name,a2.value);
  Array.from(d.head.children).forEach(function(n){if(n.tagName==="TITLE"||(n.tagName==="META"&&n.getAttribute("charset")))return;document.head.appendChild(document.importNode(n,true))});
  clear();window.__RD_MOUNTED=1;
  Array.from(d.body.childNodes).forEach(function(n){
    if(n.tagName==="SCRIPT"){var s=document.createElement("script");s.textContent=n.textContent;document.body.appendChild(s)}
    else document.body.appendChild(document.importNode(n,true))})}
async function go(k){
  try{mount(await open(k))}
  catch(e){if(e&&e.message==="no-app"){screen('<div>يلزم الإنترنت لأول فتح على هذا الجهاز.</div><button onclick="location.reload()" style="font:inherit;padding:12px 20px;border:0;border-radius:12px">أعد المحاولة</button>');return}
    localStorage.removeItem(LS);screen('<div>مفتاح التطبيق غير صحيح. اختر ملف النقل الأحدث من تطبيق Claude.</div>');ask()}}
function ask(){
  var o=screen('<div style="font-size:22px;font-weight:700">تجارب البحث والتطوير</div><div style=\"font-size:14px;opacity:.9;margin-top:4px\">إعداد <b>رياض زهر</b><br><span dir=\"ltr\">Prepared by Riyad Zahr</span></div><div>أول مرة فقط: اختر ملف النقل الذي حفظته من تطبيق Claude<br>(اسمه يبدأ بـ RD_full_transfer).</div>'+
    '<label style="font-size:18px;padding:14px 22px;border-radius:14px;background:#fff;color:#6F0A42;font-weight:700">📥 اختر ملف النقل<input type="file" accept=".json,application/json" hidden id="rdbf"></label><div id="rdimp" style="font-size:14px"></div><div style="font-size:13px;opacity:.85">نسخة التحميل '+(window.RD_SHIM_V||'?')+' · الحساب: '+String((window.firebase&&firebase.auth().currentUser||{}).email||'').replace(/</g,'')+'</div>');
  o.querySelector("#rdbf").onchange=function(){window.rdImportAll(this)}}
window.rdBootGo=function(){var k=localStorage.getItem(LS);if(k)go(k)};
async function start(){
  var k=localStorage.getItem(LS);if(k)return go(k);
  var db=await window.claude.use("db");
  var s=await db.collection("cfg").doc("k").get().catch(function(){return null});
  var v=s&&s.exists?s.data().k:"";
  if(v){localStorage.setItem(LS,v);return go(v)}
  ask()}
if(document.body)start();else document.addEventListener("DOMContentLoaded",start);
})();
