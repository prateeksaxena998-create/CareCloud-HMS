export interface StructuredPrescription extends Record<string, unknown> {
    id: string;
    tenant_id: string;
    appointment_id?: string;
    version: number;
    patient_id: string;
    patient_name: string;
    doctor_id: string;
    doctor_name: string;
    doctor_department: string;
    doctor_license: string;
    hospital_name: string;
    hospital_address: string;
    hospital_phone: string;
    diagnosis: string;
    clinical_notes: string;
    medicines: Array<{
        name: string;
        dosage: string;
        frequency: string;
        duration: string;
        instructions: string;
    }>;
    created_at: string;
}
export declare function createClinicalApp(): import("express-serve-static-core").Express;
