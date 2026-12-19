export interface LabParameter {
    name: string;
    unit: string;
    normal_range: string;
}
export interface LabTestCatalogItem extends Record<string, unknown> {
    id: string;
    tenant_id: string;
    name: string;
    category: string;
    price: number;
    sample_type: string;
    turnaround_hours: number;
    description: string;
    parameters: LabParameter[];
}
export declare const REAL_WORLD_LAB_TESTS: Omit<LabTestCatalogItem, 'tenant_id'>[];
