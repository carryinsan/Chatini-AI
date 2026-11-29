/*
 * NEXUS microphone downsampler: mono Float32 Web Audio input -> 16 kHz PCM16 LE.
 * Emits 640-sample / 40 ms chunks for Gemini Live. No audio is stored on disk.
 */
class NexusPcm16Processor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samples = new Float32Array(0);
    this.readPosition = 0;
    this.ratio = sampleRate / 16000;
    this.chunk = new Int16Array(640);
    this.chunkOffset = 0;
  }

  process(inputs, outputs) {
    const input = inputs[0] && inputs[0][0];
    const output = outputs[0] && outputs[0][0];
    if (output) output.fill(0);
    if (!input || !input.length) return true;

    const merged = new Float32Array(this.samples.length + input.length);
    merged.set(this.samples, 0);
    merged.set(input, this.samples.length);
    this.samples = merged;

    while (this.readPosition + 1 < this.samples.length) {
      const index = Math.floor(this.readPosition);
      const fraction = this.readPosition - index;
      const value = this.samples[index] * (1 - fraction) + this.samples[index + 1] * fraction;
      const clipped = Math.max(-1, Math.min(1, value));
      this.chunk[this.chunkOffset++] = clipped < 0 ? Math.round(clipped * 32768) : Math.round(clipped * 32767);
      this.readPosition += this.ratio;

      if (this.chunkOffset === this.chunk.length) {
        const packet = this.chunk;
        this.port.postMessage(packet, [packet.buffer]);
        this.chunk = new Int16Array(640);
        this.chunkOffset = 0;
      }
    }

    const consumed = Math.min(Math.floor(this.readPosition), Math.max(0, this.samples.length - 1));
    if (consumed > 0) {
      this.samples = this.samples.slice(consumed);
      this.readPosition -= consumed;
    }
    return true;
  }
}

registerProcessor('nexus-pcm16-processor', NexusPcm16Processor);
