// TinyASR C ABI, pinned in scripts/tinyasr.ts. One worker owns one session and its WASM heap.
async function engine(weights) {
  async function asset(source, compressed = true) {
    const response =
      typeof source === "string"
        ? await fetch("/tinyasr/" + source)
        : new Response(source);
    if (!response.ok) throw Error("ASR asset unavailable");
    const data = compressed
      ? new Response(response.body.pipeThrough(new DecompressionStream("gzip")))
      : response;
    return new Uint8Array(await data.arrayBuffer());
  }
  const [wasm, model, vad] = await Promise.all([
    asset("runtime.wasm", false),
    asset(weights),
    asset("vad.bin"),
  ]);
  const { instance } = await WebAssembly.instantiate(wasm, {
    env: { now: () => performance.now() / 1000 },
  });
  const x = instance.exports;
  function put(bytes) {
    const p = x.tinyasr_alloc(bytes.length);
    new Uint8Array(x.memory.buffer, p, bytes.length).set(bytes);
    return p;
  }
  return { x, put, model, vad };
}

async function tiny(lang, weights) {
  const { x, put, model, vad } = await engine(weights);
  const m = put(model),
    v = put(vad),
    err = x.tinyasr_alloc(512);
  const handle = x.tinyasr_load(m, model.length, v, vad.length, err, 512);
  x.tinyasr_dealloc(m, model.length);
  x.tinyasr_dealloc(v, vad.length);
  if (!handle) throw Error("Model unavailable");
  const session = x.tinyasr_session_new(
    handle,
    put(new TextEncoder().encode(lang + "\0")),
    x.tinyasr_clock(),
    1,
    0,
    err,
    512,
  );
  if (!session) throw Error("Language unavailable");
  const decoder = new TextDecoder();
  function events(ptr) {
    const bytes = new Uint8Array(x.memory.buffer, ptr);
    for (const e of JSON.parse(
      decoder.decode(bytes.subarray(0, bytes.indexOf(0))),
    )) {
      const words =
        e.type === "partial"
          ? [...e.open, ...e.tail]
          : e.type === "commit"
            ? e.words
            : [];
      const text = words
        .map((w, i) => (i && !w.join ? " " : "") + w.text)
        .join("")
        .trim();
      if (text)
        postMessage(
          e.type === "partial"
            ? { partial: text }
            : { text, utterance: crypto.randomUUID() },
        );
    }
  }
  const pcm = x.tinyasr_alloc(3200 * 4);
  return (data) => {
    if (data === "finish") {
      events(x.tinyasr_session_finish(session));
      postMessage({ finished: true });
      return;
    }
    const floats = new Float32Array(x.memory.buffer, pcm, data.length);
    for (let i = 0; i < data.length; i++) floats[i] = data[i] / 32768;
    events(x.tinyasr_session_push(session, pcm, data.length));
  };
}

// Replay the original PCM, including a possible flush, after choosing a decoder.
const pending = [];
async function detect(codes) {
  const { x, put, model, vad } = await engine("lid.bin");
  const handle = x.tinylid_load(put(model), model.length);
  if (!handle || x.tinylid_set_vad(handle, put(vad), vad.length) !== 0)
    throw Error("Language detection unavailable");
  const choices = put(new TextEncoder().encode(codes.join(",") + "\0"));
  const limit = 16000 * 15;
  const pcm = x.tinylid_alloc(limit * 4);
  const speech = x.tinylid_alloc(limit * 4);
  const result = x.tinylid_alloc(36);
  let length = 0,
    selected = false;
  return (data) => {
    if (pending.length >= 150) throw Error("Decoder stalled");
    pending.push(data);
    if (selected) return;
    const finish = data === "finish";
    if (!finish) {
      const samples = new Float32Array(x.memory.buffer, pcm, limit);
      for (const sample of data) samples[length++] = sample / 32768;
      if (length % 16000 !== 0) return;
    }
    const seconds =
      Number(x.tinylid_speech(handle, pcm, length, speech)) / 16000;
    const last = finish || length >= limit;
    if (seconds >= 1 || (last && seconds > 0)) {
      const rc = x.tinylid_detect(
        handle,
        pcm,
        length,
        choices,
        result,
        32,
        result + 32,
      );
      if (rc < 0) throw Error("Language detection failed");
      const threshold = last || seconds >= 3 ? 0.4 : seconds >= 2 ? 0.75 : 0.85;
      if (
        rc === 1 &&
        new Float32Array(x.memory.buffer, result + 32, 1)[0] >= threshold
      ) {
        const bytes = new Uint8Array(x.memory.buffer, result, 32);
        const detected = new TextDecoder().decode(
          bytes.subarray(0, bytes.indexOf(0)),
        );
        selected = true;
        postMessage({ detected });
        return;
      }
    }
    if (last) {
      selected = true;
      postMessage({ uncertain: true });
    }
  };
}

function remote(url, model, lang) {
  let finishing = false;
  const socket = new WebSocket(url);
  socket.onopen = () => {
    socket.send(
      JSON.stringify({ config: { sample_rate: 16000, model, language: lang } }),
    );
    postMessage({ ready: true });
  };
  socket.onmessage = ({ data }) => {
    try {
      const { text, partial } = JSON.parse(data);
      if (typeof text === "string" && text.trim() && text.length <= 2000)
        postMessage({ text, utterance: crypto.randomUUID() });
      else if (typeof partial === "string" && partial.length <= 2000)
        postMessage({ partial });
    } catch {
      socket.close();
    }
  };
  socket.onclose = () =>
    postMessage(finishing ? { finished: true } : { error: true });
  return (data) => {
    if (socket.readyState !== 1 || socket.bufferedAmount > 64000)
      throw Error("Speech connection stalled");
    finishing = data === "finish";
    socket.send(finishing ? JSON.stringify({ eof: 1 }) : data);
  };
}

let push;
let loading;
self.onmessage = async ({ data }) => {
  try {
    if (data.init || data.use) {
      if (data.url) push = remote(data.url, data.model, data.lang);
      else {
        push = undefined;
        loading = data.codes
          ? detect(data.codes)
          : tiny(data.lang, data.weights);
        push = await loading;
        postMessage({ ready: true });
        for (const chunk of pending.splice(0)) push(chunk);
      }
    } else {
      // Preserve the first words while the local recognizer loads.
      if (!push) await loading;
      push(data);
    }
  } catch {
    postMessage({ error: true });
  }
};
