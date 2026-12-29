const key="relay.mobile", section=document.querySelector("section"),erase=document.querySelector("button"),retry=document.querySelector("a")
let fa=navigator.language.startsWith("fa")
function show(){
  section.replaceChildren()
  let rows=[]
  try{
    const data=JSON.parse(localStorage.getItem(key))
    if(data?.fa)fa=true
    if(Array.isArray(data?.rows)) rows=data.rows.filter(r=>Number.isFinite(r?.at)&&r.at<=Date.now()&&Date.now()-r.at<86400000).slice(0,8)
    if(!rows.length)localStorage.removeItem(key)
  }catch{}
  document.documentElement.dir=fa?"rtl":"ltr"
  document.documentElement.lang=fa?"fa":"en"
  retry.textContent=fa?"تلاش دوباره":"Retry"
  erase.hidden=!rows.length
  erase.textContent=fa?"حذف نسخه":"Erase copy"
  document.querySelector("#status").textContent=rows.length?(fa?"آفلاین · آخرین نسخه ذخیره‌شده":"Offline · Saved readings"):(fa?"آفلاین · نمونه‌ای موجود نیست":"Offline · No recent copy")
  for(const r of rows){
    const a=document.createElement("article")
    const pct=v=>Number.isFinite(v)?v.toFixed(1)+"%":"—"
    a.textContent=(fa?"روتر ":"Router ")+Number(r.n)+" · "+new Date(r.at).toLocaleString()+"\nCPU "+pct(r.cpu)+"   /   RAM "+pct(r.memory)
    section.append(a)
  }
}
erase.onclick=()=>{localStorage.removeItem(key);show()}
window.addEventListener("storage",show)
show()
setInterval(show,60000)
