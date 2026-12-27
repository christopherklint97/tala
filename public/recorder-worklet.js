// Collects what the microphone gives and hands it over about 25 times a second.
class Recorder extends AudioWorkletProcessor {
	parts = [];
	length = 0;
	process([input]) {
		const samples = input?.[0];
		if (samples) {
			this.parts.push(samples.slice());
			this.length += samples.length;
			if (this.length >= sampleRate / 25) {
				this.port.postMessage(this.parts);
				this.parts = [];
				this.length = 0;
			}
		}
		return true;
	}
}
registerProcessor("recorder", Recorder);
