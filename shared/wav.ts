/** The one sound format used everywhere: 16 kHz, one channel, 16 bits. */
export const RATE = 16_000;
export const MAX_SECONDS = 15;
const HEADER = 44;
export const MAX_WAV_BYTES = HEADER + MAX_SECONDS * RATE * 2;

export function encodeWav(samples: Int16Array): ArrayBuffer {
	const bytes = samples.length * 2;
	const buffer = new ArrayBuffer(HEADER + bytes);
	const view = new DataView(buffer);
	const tag = (at: number, text: string) => {
		for (let i = 0; i < text.length; i++) view.setUint8(at + i, text.charCodeAt(i));
	};
	tag(0, "RIFF");
	view.setUint32(4, HEADER - 8 + bytes, true);
	tag(8, "WAVEfmt ");
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true); // plain samples
	view.setUint16(22, 1, true); // one channel
	view.setUint32(24, RATE, true);
	view.setUint32(28, RATE * 2, true);
	view.setUint16(32, 2, true);
	view.setUint16(34, 16, true);
	tag(36, "data");
	view.setUint32(40, bytes, true);
	new Int16Array(buffer, HEADER).set(samples);
	return buffer;
}

/** Reads only what encodeWav writes. Anything else is null. */
export function decodeWav(buffer: ArrayBuffer): Int16Array | null {
	if (buffer.byteLength <= HEADER || buffer.byteLength % 2) return null;
	const samples = new Int16Array(buffer, HEADER);
	const expected = new Uint8Array(encodeWav(new Int16Array(0)));
	const header = new Uint8Array(buffer, 0, HEADER);
	const sizes = new DataView(buffer);
	if (sizes.getUint32(4, true) !== HEADER - 8 + samples.byteLength) return null;
	if (sizes.getUint32(40, true) !== samples.byteLength) return null;
	const sizeBytes = (i: number) => (i >= 4 && i < 8) || i >= 40;
	return header.every((byte, i) => sizeBytes(i) || byte === expected[i]) ? samples : null;
}
