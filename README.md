# Cloud-Based Healthcare Management System (HMS)

A 5-tier distributed healthcare platform implementing HL7 FHIR R4B interoperability, OAuth2/OIDC (Argon2id + 15-min JWT + rotating refresh tokens), RBAC/ABAC consent controls, Redis distributed slot locks, Apache Kafka telemetry & event streaming, and multi-tenant isolation.

## Folder Structure
- `BE/` — TypeScript/Node.js API Gateway + 7 Microservices (`shared`, `gateway`, `auth-service`, `patient-service`, `scheduling-service`, `clinical-service`, `pharmacy-lab-service`, `billing-service`, `telemetry-worker`)
- `FE/` — React 18 + TypeScript + Vite Web Portal (responsive for desktop & mobile)
- `INFRA/` — `docker-compose.yml`, PostgreSQL 15 RLS schema (`db/postgres/init.sql`), MongoDB indexes (`db/mongo/init.js`), Kong declarative config (`kong/kong.yml`), Terraform AWS IaC (`terraform/`), Kubernetes + HPA (`k8s/`), Helm (`helm/`)

## Quick Start (Instant Local Mode — No Docker/Cloud Accounts Required)
1. Backend:
   ```bash
   cd BE
   cp .env.example .env
   npm install
   npm run build
   npm run dev
   ```
2. Frontend (new terminal):
   ```bash
   cd FE
   cp .env.example .env
   npm install
   npm run dev
   ```
3. Open `http://localhost:5173` and use the **1-Click Demo Login** buttons (Password: `Demo@1234`).

## Full Docker Stack (PostgreSQL 15 RLS + MongoDB + Redis + Redpanda/Kafka)
```bash
cd INFRA
docker-compose up --build
```
# CareCloud-HMS
