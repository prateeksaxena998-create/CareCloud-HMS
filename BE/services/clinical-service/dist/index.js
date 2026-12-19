import { createClinicalApp } from './app.js';
const PORT = Number(process.env.CLINICAL_SERVICE_PORT || 4004);
const app = createClinicalApp();
app.listen(PORT, () => {
    console.log(`[Clinical EMR Service] Listening on http://localhost:${PORT}`);
});
//# sourceMappingURL=index.js.map