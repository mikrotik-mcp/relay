const main = document.querySelector("main"),
  button = document.querySelector("button");
const key = new URLSearchParams(location.search).get("id");
const init = new URLSearchParams(location.hash.slice(1)).get("tgWebAppData");
history.replaceState(null, "", location.pathname + location.search);
function add(root, tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  root.append(node);
  return node;
}
async function refresh() {
  button.disabled = true;
  try {
    if (!init || !key) throw Error();
    const res = await fetch("/bridge/" + encodeURIComponent(key) + "/mini", {
      method: "POST",
      credentials: "omit",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ init }),
    });
    if (!res.ok) throw Error();
    main.replaceChildren();
    for (const r of await res.json()) {
      const a = add(main, "article", "");
      add(a, "strong", r.device);
      add(
        a,
        "time",
        r.at ? new Date(r.at).toLocaleString() : "No recent sample",
      );
      for (const [label, value] of Object.entries(r.values)) {
        const p = add(a, "p", label + "  ·  " + Number(value.toFixed(2)));
        if (["cpu", "memory"].includes(label)) {
          p.append("%");
          const m = add(p, "meter", "");
          m.max = 100;
          m.value = value;
          m.setAttribute("aria-label", label);
        }
        if (["rx", "tx"].includes(label)) p.append(" bit/s");
        if (label === "uptime") p.append(" s");
      }
    }
    const input=add(main,"textarea","")
    input.dir="auto";input.placeholder="Ask Relay · پرسش از Relay"; input.maxLength=790
    const Recognizer=window.SpeechRecognition||window.webkitSpeechRecognition
    if(Recognizer)for(const lang of ["fa-IR","en-US"]){
      const mic=add(main,"button","🎙 "+lang)
      mic.onclick=()=>{
        if(!confirm("Use browser speech recognition? Audio may be sent to its provider."))return
        const r=new Recognizer();r.lang=lang;r.onresult=e=>{input.value=e.results[0][0].transcript.slice(0,790)}
        r.onerror=()=>{input.placeholder="Microphone unavailable"};r.start()
      }
    }
    const ask=add(main,"button","Ask"),out=add(main,"article","")
    out.dir="auto"
    ask.onclick=async()=>{
      if(!input.value.trim())return
      ask.disabled=true
      try{
        const r=await fetch("/bridge/"+encodeURIComponent(key)+"/ask",{method:"POST",credentials:"omit",headers:{"content-type":"application/json"},body:JSON.stringify({init,text:input.value})})
        if(!r.ok)throw Error()
        out.textContent=(await r.json()).answer
      }catch{out.textContent="Check Telegram AI settings or reopen Relay."}finally{ask.disabled=false}
    }
    const print=add(main,"button","Print / PDF");print.onclick=()=>window.print()
    const speak=add(main,"button","Listen");speak.disabled=!window.speechSynthesis
    speak.onclick=()=>{speechSynthesis.cancel();speechSynthesis.speak(new SpeechSynthesisUtterance([...main.querySelectorAll("article")].map(a=>a.innerText).join(". ")))}
  } catch {
    main.textContent =
      "Open Relay again from your private Telegram conversation.";
  } finally {
    button.disabled = false;
  }
}
button.onclick = refresh;
refresh();
