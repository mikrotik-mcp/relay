class PCM extends AudioWorkletProcessor {
  i = 0;
  constructor(options) {
    super();
    this.buffer = new Int16Array(options.processorOptions?.live ? 800 : 3200);
    this.port.onmessage = () => {
      this.finished = true;
      if (this.i) this.port.postMessage(this.buffer.slice(0, this.i));
      this.port.postMessage(null);
      this.i = 0;
    };
  }
  process(inputs) {
    if (this.finished) return false;
    for (const sample of inputs[0][0] ?? []) {
      this.buffer[this.i++] = Math.max(-1, Math.min(1, sample)) * 32767;
      if (this.i === this.buffer.length) {
        this.port.postMessage(this.buffer);
        this.i = 0;
      }
    }
    return true;
  }
}
registerProcessor("pcm", PCM);
