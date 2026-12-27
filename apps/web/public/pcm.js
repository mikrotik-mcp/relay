class PCM extends AudioWorkletProcessor {
 buffer=new Int16Array(3200)
 i=0
 process(inputs){
  for(const sample of inputs[0][0]??[]){
   this.buffer[this.i++]=Math.max(-1,Math.min(1,sample))*32767
   if(this.i===this.buffer.length){
    this.port.postMessage(this.buffer)
    this.i=0
   }
  }
  return true
 }
}
registerProcessor('pcm',PCM)
