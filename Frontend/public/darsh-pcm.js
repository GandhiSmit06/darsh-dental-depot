// Emit 64 ms PCM frames off the UI thread. No audio is routed to speakers.
class DarshPCM extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samples = new Float32Array(1024);
    this.i = 0;
  }
  process(inputs) {
    const input = inputs[0]?.[0];
    if (input)
      for (const sample of input) {
        this.samples[this.i++] = sample;
        if (this.i === 1024) {
          this.port.postMessage(this.samples);
          this.i = 0;
        }
      }
    return true;
  }
}
registerProcessor("darsh-pcm", DarshPCM);
