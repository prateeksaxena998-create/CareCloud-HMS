import { createAuthApp } from './app.js';
import { ensureSeedData } from './seed.js';
const PORT = Number(process.env.AUTH_SERVICE_PORT || 4001);
ensureSeedData().then(() => {
    const app = createAuthApp();
    app.listen(PORT, () => {
        console.log(`[Auth & IAM Service] Listening on http://localhost:${PORT}`);
    });
});
//# sourceMappingURL=index.js.map