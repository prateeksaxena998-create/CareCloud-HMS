import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, getPortalHome, useAuth } from './context/AuthContext';
import { AuthPage } from './pages/AuthPage';
import { LandingPage } from './pages/LandingPage';
import { DoctorPortal } from './portals/DoctorPortal';
import { HospitalAdminPortal } from './portals/HospitalAdminPortal';
import { LabPortal } from './portals/LabPortal';
import { PatientPortal } from './portals/PatientPortal';
import { ReceptionPortal } from './portals/ReceptionPortal';
import { SuperAdminPortal } from './portals/SuperAdminPortal';

function RoleGuard({
  allowed,
  children,
}: {
  allowed: string[];
  children: React.ReactNode;
}) {
  const { session } = useAuth();
  if (!session) {
    return <Navigate to="/login" replace />;
  }
  if (!allowed.includes(session.user.role)) {
    return <Navigate to={getPortalHome(session.user.role)} replace />;
  }
  return <>{children}</>;
}

function HomeRoute() {
  const { session } = useAuth();
  if (session) {
    return <Navigate to={getPortalHome(session.user.role)} replace />;
  }
  return <LandingPage />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomeRoute />} />
          <Route path="/login" element={<AuthPage />} />

          <Route
            path="/patient/*"
            element={
              <RoleGuard allowed={['patient']}>
                <PatientPortal />
              </RoleGuard>
            }
          />
          <Route
            path="/doctor/*"
            element={
              <RoleGuard allowed={['doctor', 'nurse']}>
                <DoctorPortal />
              </RoleGuard>
            }
          />
          <Route
            path="/hospital-admin/*"
            element={
              <RoleGuard allowed={['hospital_admin', 'admin']}>
                <HospitalAdminPortal />
              </RoleGuard>
            }
          />
          <Route
            path="/super-admin/*"
            element={
              <RoleGuard allowed={['super_admin', 'admin']}>
                <SuperAdminPortal />
              </RoleGuard>
            }
          />
          <Route
            path="/reception/*"
            element={
              <RoleGuard allowed={['receptionist']}>
                <ReceptionPortal />
              </RoleGuard>
            }
          />
          <Route
            path="/lab/*"
            element={
              <RoleGuard allowed={['lab_tech']}>
                <LabPortal />
              </RoleGuard>
            }
          />
          <Route path="*" element={<HomeRoute />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
