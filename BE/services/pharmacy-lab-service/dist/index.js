import { createPharmacyLabApp } from './app.js';
const PORT = Number(process.env.PHARMACY_LAB_SERVICE_PORT || 4005);
const app = createPharmacyLabApp();
app.listen(PORT, () => {
    console.log(`[Pharmacy & Lab Service] Listening on http://localhost:${PORT}`);
});
//# sourceMappingURL=index.js.map