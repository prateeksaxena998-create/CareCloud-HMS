import { createPatientApp } from './app.js';
const PORT = Number(process.env.PATIENT_SERVICE_PORT || 4002);
const app = createPatientApp();
app.listen(PORT, () => {
    console.log(`[Patient Service] Listening on http://localhost:${PORT}`);
});
//# sourceMappingURL=index.js.map