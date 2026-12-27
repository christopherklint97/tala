// Stands in for the speech model. The first sample says what to do.
process.on("message", async (samples: Int16Array) => {
	if (samples[0] === 1) process.exit(1);
	if (samples[0] === 2) return; // hangs
	await Bun.sleep(20);
	process.send?.({ text: `${process.argv[3]} ${process.pid}` });
});
process.on("disconnect", () => process.exit());
