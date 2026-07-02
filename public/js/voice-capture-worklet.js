class VoiceCaptureProcessor extends AudioWorkletProcessor {
  process(inputs, outputs) {
    const input = inputs[0]?.[0];
    const output = outputs[0]?.[0];
    if (!input?.length) return true;
    if (output?.length) output.set(input);
    this.port.postMessage(input.slice());
    return true;
  }
}

registerProcessor('voice-capture-processor', VoiceCaptureProcessor);