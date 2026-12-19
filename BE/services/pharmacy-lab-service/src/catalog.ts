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

export const REAL_WORLD_LAB_TESTS: Omit<LabTestCatalogItem, 'tenant_id'>[] = [
  {
    id: 'test-cbc',
    name: 'Complete Blood Count (CBC)',
    category: 'Hematology',
    price: 450,
    sample_type: 'EDTA Whole Blood',
    turnaround_hours: 4,
    description: 'Evaluates red blood cells, white blood cells, hemoglobin, and platelets.',
    parameters: [
      { name: 'Hemoglobin', unit: 'g/dL', normal_range: '13.0 - 17.0 (M) / 12.0 - 15.5 (F)' },
      { name: 'RBC Count', unit: 'million/µL', normal_range: '4.5 - 5.9' },
      { name: 'WBC Count', unit: 'cells/µL', normal_range: '4,000 - 11,000' },
      { name: 'Platelet Count', unit: 'lakh/µL', normal_range: '1.5 - 4.5' },
      { name: 'Hematocrit (PCV)', unit: '%', normal_range: '38 - 50' },
    ],
  },
  {
    id: 'test-lipid',
    name: 'Lipid Profile',
    category: 'Biochemistry',
    price: 750,
    sample_type: 'Fasting Serum',
    turnaround_hours: 6,
    description: 'Measures cholesterol and triglycerides to assess cardiovascular risk.',
    parameters: [
      { name: 'Total Cholesterol', unit: 'mg/dL', normal_range: '< 200' },
      { name: 'HDL Cholesterol', unit: 'mg/dL', normal_range: '> 40' },
      { name: 'LDL Cholesterol', unit: 'mg/dL', normal_range: '< 100' },
      { name: 'Triglycerides', unit: 'mg/dL', normal_range: '< 150' },
      { name: 'VLDL Cholesterol', unit: 'mg/dL', normal_range: '5 - 30' },
    ],
  },
  {
    id: 'test-lft',
    name: 'Liver Function Test (LFT)',
    category: 'Biochemistry',
    price: 850,
    sample_type: 'Serum',
    turnaround_hours: 6,
    description: 'Assesses liver enzymes, bilirubin, and serum proteins.',
    parameters: [
      { name: 'Total Bilirubin', unit: 'mg/dL', normal_range: '0.2 - 1.2' },
      { name: 'Direct Bilirubin', unit: 'mg/dL', normal_range: '0.0 - 0.3' },
      { name: 'SGOT (AST)', unit: 'U/L', normal_range: '5 - 40' },
      { name: 'SGPT (ALT)', unit: 'U/L', normal_range: '7 - 56' },
      { name: 'Alkaline Phosphatase', unit: 'U/L', normal_range: '44 - 147' },
      { name: 'Serum Albumin', unit: 'g/dL', normal_range: '3.5 - 5.0' },
    ],
  },
  {
    id: 'test-kft',
    name: 'Kidney Function Test (KFT / RFT)',
    category: 'Biochemistry',
    price: 800,
    sample_type: 'Serum',
    turnaround_hours: 6,
    description: 'Evaluates renal filtration, urea, creatinine, and electrolytes.',
    parameters: [
      { name: 'Blood Urea Nitrogen (BUN)', unit: 'mg/dL', normal_range: '7 - 20' },
      { name: 'Serum Creatinine', unit: 'mg/dL', normal_range: '0.7 - 1.3' },
      { name: 'Uric Acid', unit: 'mg/dL', normal_range: '3.5 - 7.2' },
      { name: 'eGFR', unit: 'mL/min/1.73m²', normal_range: '> 90' },
    ],
  },
  {
    id: 'test-hba1c',
    name: 'HbA1c (Glycated Hemoglobin)',
    category: 'Endocrinology',
    price: 600,
    sample_type: 'EDTA Whole Blood',
    turnaround_hours: 6,
    description: 'Measures 3-month average blood glucose control.',
    parameters: [
      { name: 'HbA1c', unit: '%', normal_range: '< 5.7 (Normal) / 5.7 - 6.4 (Prediabetes)' },
      { name: 'Estimated Average Glucose', unit: 'mg/dL', normal_range: '< 117' },
    ],
  },
  {
    id: 'test-thyroid',
    name: 'Thyroid Profile (T3, T4, TSH)',
    category: 'Endocrinology',
    price: 650,
    sample_type: 'Serum',
    turnaround_hours: 8,
    description: 'Comprehensive thyroid gland hormone panel.',
    parameters: [
      { name: 'TSH (Ultrasensitive)', unit: 'µIU/mL', normal_range: '0.4 - 4.2' },
      { name: 'Total T3', unit: 'ng/dL', normal_range: '80 - 200' },
      { name: 'Total T4', unit: 'µg/dL', normal_range: '5.1 - 14.1' },
    ],
  },
  {
    id: 'test-fbs',
    name: 'Fasting Blood Glucose (FBS)',
    category: 'Biochemistry',
    price: 180,
    sample_type: 'Fluoride Plasma',
    turnaround_hours: 2,
    description: 'Baseline blood sugar level after 8–12 hours of fasting.',
    parameters: [
      { name: 'Fasting Glucose', unit: 'mg/dL', normal_range: '70 - 99' },
    ],
  },
  {
    id: 'test-vitd',
    name: 'Vitamin D (25-Hydroxy)',
    category: 'Biochemistry',
    price: 1350,
    sample_type: 'Serum',
    turnaround_hours: 12,
    description: 'Measures total Vitamin D status for bone and immune health.',
    parameters: [
      { name: '25-OH Vitamin D', unit: 'ng/mL', normal_range: '30 - 100' },
    ],
  },
  {
    id: 'test-vitb12',
    name: 'Vitamin B12 (Cyanocobalamin)',
    category: 'Biochemistry',
    price: 1100,
    sample_type: 'Serum',
    turnaround_hours: 12,
    description: 'Checks B12 levels for anemia and neurological health.',
    parameters: [
      { name: 'Vitamin B12', unit: 'pg/mL', normal_range: '200 - 900' },
    ],
  },
  {
    id: 'test-iron',
    name: 'Iron Studies (Serum Iron, TIBC, Ferritin)',
    category: 'Hematology',
    price: 1200,
    sample_type: 'Serum',
    turnaround_hours: 12,
    description: 'Diagnoses iron deficiency anemia or iron overload.',
    parameters: [
      { name: 'Serum Iron', unit: 'µg/dL', normal_range: '60 - 170' },
      { name: 'TIBC', unit: 'µg/dL', normal_range: '240 - 450' },
      { name: 'Serum Ferritin', unit: 'ng/mL', normal_range: '30 - 300' },
    ],
  },
  {
    id: 'test-urine',
    name: 'Urine Routine & Microscopy',
    category: 'Clinical Pathology',
    price: 250,
    sample_type: 'Midstream Urine',
    turnaround_hours: 3,
    description: 'Screens for urinary tract infections, kidney disease, and glycosuria.',
    parameters: [
      { name: 'pH', unit: 'pH', normal_range: '4.5 - 8.0' },
      { name: 'Specific Gravity', unit: 'ratio', normal_range: '1.005 - 1.030' },
      { name: 'Protein / Albumin', unit: 'qualitative', normal_range: 'Negative' },
      { name: 'Glucose', unit: 'qualitative', normal_range: 'Negative' },
      { name: 'Pus Cells', unit: '/HPF', normal_range: '0 - 5' },
    ],
  },
  {
    id: 'test-crp',
    name: 'C-Reactive Protein (CRP Quantitative)',
    category: 'Immunology',
    price: 550,
    sample_type: 'Serum',
    turnaround_hours: 6,
    description: 'Marker of systemic inflammation and acute infection.',
    parameters: [
      { name: 'CRP', unit: 'mg/L', normal_range: '< 5.0' },
    ],
  },
  {
    id: 'test-esr',
    name: 'Erythrocyte Sedimentation Rate (ESR)',
    category: 'Hematology',
    price: 200,
    sample_type: 'EDTA Whole Blood',
    turnaround_hours: 2,
    description: 'Non-specific indicator of inflammation.',
    parameters: [
      { name: 'ESR (Westergren)', unit: 'mm/hr', normal_range: '0 - 15 (M) / 0 - 20 (F)' },
    ],
  },
  {
    id: 'test-electrolytes',
    name: 'Serum Electrolytes (Na, K, Cl)',
    category: 'Biochemistry',
    price: 500,
    sample_type: 'Serum',
    turnaround_hours: 4,
    description: 'Measures sodium, potassium, and chloride balance.',
    parameters: [
      { name: 'Sodium (Na+)', unit: 'mEq/L', normal_range: '135 - 145' },
      { name: 'Potassium (K+)', unit: 'mEq/L', normal_range: '3.5 - 5.1' },
      { name: 'Chloride (Cl-)', unit: 'mEq/L', normal_range: '98 - 107' },
    ],
  },
  {
    id: 'test-ecg',
    name: '12-Lead Electrocardiogram (ECG)',
    category: 'Cardiology',
    price: 400,
    sample_type: 'Diagnostic Scan',
    turnaround_hours: 1,
    description: 'Records electrical activity of the heart to detect arrhythmias or ischemia.',
    parameters: [
      { name: 'Heart Rate', unit: 'bpm', normal_range: '60 - 100' },
      { name: 'PR Interval', unit: 'ms', normal_range: '120 - 200' },
      { name: 'QRS Duration', unit: 'ms', normal_range: '80 - 120' },
      { name: 'QTc Interval', unit: 'ms', normal_range: '< 450' },
    ],
  },
  {
    id: 'test-troponin',
    name: 'Troponin-I (High Sensitivity)',
    category: 'Cardiology',
    price: 1500,
    sample_type: 'Serum / Heparin Plasma',
    turnaround_hours: 2,
    description: 'Rapid cardiac biomarker for acute myocardial injury.',
    parameters: [
      { name: 'hs-Troponin I', unit: 'pg/mL', normal_range: '< 19.8' },
    ],
  },
  {
    id: 'test-ddimer',
    name: 'D-Dimer Quantitative',
    category: 'Hematology',
    price: 1400,
    sample_type: 'Citrate Plasma',
    turnaround_hours: 4,
    description: 'Screens for deep vein thrombosis and pulmonary embolism.',
    parameters: [
      { name: 'D-Dimer', unit: 'ng/mL FEU', normal_range: '< 500' },
    ],
  },
  {
    id: 'test-dengue',
    name: 'Dengue NS1 Antigen & IgM/IgG',
    category: 'Microbiology',
    price: 950,
    sample_type: 'Serum',
    turnaround_hours: 4,
    description: 'Detects acute and past dengue viral infection.',
    parameters: [
      { name: 'Dengue NS1 Antigen', unit: 'qualitative', normal_range: 'Negative' },
      { name: 'Dengue IgM', unit: 'qualitative', normal_range: 'Negative' },
      { name: 'Dengue IgG', unit: 'qualitative', normal_range: 'Negative' },
    ],
  },
  {
    id: 'test-malaria',
    name: 'Malaria Antigen (Pf / Pv)',
    category: 'Microbiology',
    price: 450,
    sample_type: 'EDTA Whole Blood',
    turnaround_hours: 2,
    description: 'Rapid detection of Plasmodium falciparum and vivax.',
    parameters: [
      { name: 'P. falciparum Antigen', unit: 'qualitative', normal_range: 'Negative' },
      { name: 'P. vivax Antigen', unit: 'qualitative', normal_range: 'Negative' },
    ],
  },
  {
    id: 'test-xray-chest',
    name: 'Digital Chest X-Ray (PA View)',
    category: 'Radiology',
    price: 600,
    sample_type: 'Imaging',
    turnaround_hours: 3,
    description: 'Evaluates lungs, heart silhouette, and thoracic cage.',
    parameters: [
      { name: 'Lung Fields', unit: 'observation', normal_range: 'Clear bilaterally' },
      { name: 'Cardiothoracic Ratio', unit: 'ratio', normal_range: '< 0.50' },
    ],
  },
  {
    id: 'test-echo',
    name: '2D Echocardiogram with Color Doppler',
    category: 'Cardiology',
    price: 2400,
    sample_type: 'Ultrasound Imaging',
    turnaround_hours: 4,
    description: 'Ultrasound assessment of heart chambers, valves, and ejection fraction.',
    parameters: [
      { name: 'LVEF (Ejection Fraction)', unit: '%', normal_range: '55 - 70' },
      { name: 'Valve Regurgitation', unit: 'observation', normal_range: 'None / Trivial' },
    ],
  },
  {
    id: 'test-blood-culture',
    name: 'Blood Culture & Sensitivity (Automated)',
    category: 'Microbiology',
    price: 1100,
    sample_type: 'Blood Culture Bottle',
    turnaround_hours: 48,
    description: 'Identifies bacteremia and antibiotic susceptibility.',
    parameters: [
      { name: 'Organism Isolated', unit: 'text', normal_range: 'No growth after 48h' },
    ],
  },
  {
    id: 'test-hbsag',
    name: 'Hepatitis B Surface Antigen (HBsAg)',
    category: 'Serology',
    price: 550,
    sample_type: 'Serum',
    turnaround_hours: 6,
    description: 'Screens for Hepatitis B viral infection.',
    parameters: [
      { name: 'HBsAg', unit: 'qualitative', normal_range: 'Non-Reactive' },
    ],
  },
  {
    id: 'test-psa',
    name: 'Prostate-Specific Antigen (Total PSA)',
    category: 'Oncology',
    price: 900,
    sample_type: 'Serum',
    turnaround_hours: 8,
    description: 'Screening marker for prostate health.',
    parameters: [
      { name: 'Total PSA', unit: 'ng/mL', normal_range: '< 4.0' },
    ],
  },
];
