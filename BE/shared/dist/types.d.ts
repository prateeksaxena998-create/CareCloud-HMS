import { Request } from 'express';
export type UserRole = 'patient' | 'doctor' | 'nurse' | 'receptionist' | 'lab_tech' | 'hospital_admin' | 'super_admin' | 'admin';
export interface JwtPayload {
    sub: string;
    phone?: string;
    email?: string;
    name: string;
    role: UserRole;
    tenant_id: string;
    department?: string;
    iat?: number;
    exp?: number;
}
export interface AuthenticatedRequest extends Request {
    user?: JwtPayload;
}
export declare const KAFKA_TOPICS: {
    readonly VITALS_TELEMETRY: "vitals.telemetry";
    readonly APPOINTMENT_LOCKS: "appointment.locks";
    readonly PATIENT_ADMITTED: "patient.admitted";
    readonly ENCOUNTER_SIGNED: "encounter.signed";
    readonly PRESCRIPTION_SIGNED: "prescription.signed";
    readonly BILL_GENERATED: "bill.generated";
    readonly AUDIT_EVENTS: "audit.events";
};
export type KafkaTopic = (typeof KAFKA_TOPICS)[keyof typeof KAFKA_TOPICS];
export interface AuditEvent {
    id: string;
    tenant_id: string;
    actor_id: string;
    actor_role: UserRole | 'system';
    action: string;
    resource_type: string;
    resource_id: string;
    ip_address: string;
    metadata?: Record<string, unknown>;
    created_at: string;
}
export interface ConsentToken {
    id: string;
    tenant_id: string;
    patient_id: string;
    granted_to_user_id?: string;
    department?: string;
    scope: 'full_ehr' | 'lab_only' | 'rx_only';
    expires_at: string;
    revoked: boolean;
    created_at: string;
}
export interface FhirPatient {
    resourceType: 'Patient';
    id: string;
    meta: {
        lastUpdated: string;
        tag: Array<{
            system: string;
            code: string;
        }>;
    };
    identifier: Array<{
        system: string;
        value: string;
    }>;
    active: boolean;
    name: Array<{
        use: string;
        text: string;
    }>;
    gender: 'male' | 'female' | 'other' | 'unknown';
    birthDate: string;
    telecom?: Array<{
        system: 'phone' | 'email';
        value: string;
    }>;
    address?: Array<{
        text: string;
    }>;
}
export interface FhirCondition {
    resourceType: 'Condition';
    id: string;
    tenant_id: string;
    clinicalStatus: {
        coding: Array<{
            system: string;
            code: string;
        }>;
    };
    code: {
        text: string;
        coding?: Array<{
            system: string;
            code: string;
            display: string;
        }>;
    };
    subject: {
        reference: string;
    };
    asserter?: {
        reference: string;
    };
    recordedDate: string;
    note?: Array<{
        text: string;
    }>;
}
export interface FhirObservation {
    resourceType: 'Observation';
    id: string;
    tenant_id: string;
    status: 'final' | 'preliminary';
    category: Array<{
        coding: Array<{
            system: string;
            code: string;
            display: string;
        }>;
    }>;
    code: {
        text: string;
    };
    subject: {
        reference: string;
    };
    effectiveDateTime: string;
    valueQuantity?: {
        value: number;
        unit: string;
    };
    valueString?: string;
    attachmentUrl?: string;
}
