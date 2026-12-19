import { createSchedulingApp } from './app.js';
const PORT = Number(process.env.SCHEDULING_SERVICE_PORT || 4003);
const app = createSchedulingApp();
app.listen(PORT, () => {
    console.log(`[Scheduling Service] Listening on http://localhost:${PORT}`);
});
//# sourceMappingURL=index.js.map