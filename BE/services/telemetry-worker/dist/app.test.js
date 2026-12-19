import { describe, it, expect } from 'vitest';
import { evaluateVitalThresholds } from './app.js';
describe('Telemetry Worker Thresholds', () => {
    it('flags critical SpO2 and tachycardia alerts', () => {
        const normal = evaluateVitalThresholds({ heart_rate: 75, spo2: 98, bp_systolic: 120, temp_c: 36.8 });
        expect(normal.alert).toBe(false);
        const critical = evaluateVitalThresholds({ heart_rate: 135, spo2: 88, bp_systolic: 170, temp_c: 39.1 });
        expect(critical.alert).toBe(true);
        expect(critical.alert_reason).toContain('Low SpO2');
    });
});
//# sourceMappingURL=app.test.js.map