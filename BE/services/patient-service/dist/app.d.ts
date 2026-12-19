import { FhirPatient } from '@hms/shared';
interface PatientRecord extends Record<string, unknown> {
    id: string;
    user_id?: string;
    tenant_id: string;
    name: string;
    gender: 'male' | 'female' | 'other' | 'unknown';
    birth_date: string;
    phone?: string;
    email?: string;
    abha_id?: string;
    insurance_provider?: string;
    insurance_policy_no?: string;
    created_at: string;
}
export declare function toFhirPatient(p: PatientRecord): FhirPatient;
export declare function createPatientApp(): import("express-serve-static-core").Express;
export {};
