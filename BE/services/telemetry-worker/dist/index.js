import { createTelemetryApp } from './app.js';
const PORT = Number(process.env.TELEMETRY_WORKER_PORT || 4007);
const app = createTelemetryApp();
app.listen(PORT, () => {
    console.log(`[Telemetry Worker] Listening on http://localhost:${PORT} (ready for device stream)`);
});
//# sourceMappingURL=index.js.map