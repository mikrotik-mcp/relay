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
  } catch {
    main.textContent =
      "Open Relay again from your private Telegram conversation.";
  } finally {
    button.disabled = false;
  }
}
button.onclick = refresh;
refresh();
