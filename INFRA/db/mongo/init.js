// MongoDB Tenant-Scoped Indexes for HL7 FHIR R4B Collections
db = db.getSiblingDB('hms_clinical');

['fhir_patients', 'fhir_conditions', 'fhir_observations', 'telemetry_summaries'].forEach((col) => {
  db.createCollection(col);
  db[col].createIndex({ tenant_id: 1, id: 1 }, { unique: true });
  db[col].createIndex({ tenant_id: 1, 'subject.reference': 1 });
});
