export interface VitalReading extends Record<string, unknown> {
    id: string;
    tenant_id: string;
    patient_id: string;
    device_id: string;
    heart_rate?: number;
    spo2?: number;
    bp_systolic?: number;
    bp_diastolic?: number;
    temp_c?: number;
    ecg_mv?: number;
    respiratory_rate?: number;
    monitored_metrics: string[];
    alert: boolean;
    alert_reason?: string;
    recorded_at: string;
}
export declare function evaluateVitalThresholds(v: {
    heart_rate?: number;
    spo2?: number;
    bp_systolic?: number;
    temp_c?: number;
}): {
    alert: boolean;
    alert_reason?: string;
};
export declare function ingestVitalReading(input: {
    tenant_id: string;
    patient_id: string;
    device_id?: string;
    heart_rate?: number;
    spo2?: number;
    bp_systolic?: number;
    bp_diastolic?: number;
    temp_c?: number;
    ecg_mv?: number;
    respiratory_rate?: number;
}): Promise<VitalReading>;
export declare function createTelemetryApp(): import("express-serve-static-core").Express;
