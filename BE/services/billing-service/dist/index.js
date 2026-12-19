import { createBillingApp } from './app.js';
const PORT = Number(process.env.BILLING_SERVICE_PORT || 4006);
const app = createBillingApp();
app.listen(PORT, () => {
    console.log(`[Billing & Claims Service] Listening on http://localhost:${PORT}`);
});
//# sourceMappingURL=index.js.map