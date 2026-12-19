import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Activity } from "lucide-react";
import { apiRequest, SessionState } from "../api";
import { getPortalHome, useAuth } from "../context/AuthContext";

export function AuthPage() {
  const { setSession } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [mode, setMode] = useState<"login" | "register">(
    searchParams.get("mode") === "register" ? "register" : "login",
  );
  const [hospitals, setHospitals] = useState<any[]>([]);
  const [tenantId, setTenantId] = useState(
    searchParams.get("tenant") || "hosp_A",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("123456");
  const [name, setName] = useState("");
  const [role, setRole] = useState("patient");

  // Role-specific fields
  const AVAILABLE_DEPTS = [
    "Cardiology",
    "Neurology",
    "Orthopedics",
    "Pediatrics",
    "Endocrinology",
    "Dermatology",
    "Gastroenterology",
    "General Medicine",
  ];
  const [departments, setDepartments] = useState<string[]>(["Cardiology"]);
  const [licenseNo, setLicenseNo] = useState("");
  const [consultationFee, setConsultationFee] = useState(600);
  const [phone, setPhone] = useState("");
  const [birthDate, setBirthDate] = useState("1995-01-01");
  const [gender, setGender] = useState("male");

  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiRequest<{ tenants: any[] }>("/api/tenants/public")
      .then((res) => setHospitals(res.tenants))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      if (mode === "register") {
        const body: Record<string, any> = {
          phone,
          email: email || undefined,
          password,
          name,
          role,
          tenant_id: tenantId,
        };
        if (role === "doctor") {
          body.departments = departments;
          body.department = departments.join(", ");
          body.license_no = licenseNo;
          body.consultation_fee = Number(consultationFee);
        } else if (role === "patient") {
          body.birth_date = birthDate;
          body.gender = gender;
        }

        const res = await apiRequest<any>("/api/auth/register", {
          method: "POST",
          body: JSON.stringify(body),
        });

        if (res.status === "pending_approval") {
          setInfo(
            "Doctor account submitted. A Hospital Administrator must approve your registration before you can sign in.",
          );
          setMode("login");
          setPassword("");
        } else if (res.access_token && res.user) {
          // Direct login on account creation
          setSession(res as SessionState);
          navigate(getPortalHome(res.user.role), { replace: true });
        }
      } else {
        const data = await apiRequest<SessionState>("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({
            phone,
            password,
            tenant_id: tenantId,
          }),
        });
        setSession(data);
        navigate(getPortalHome(data.user.role), { replace: true });
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-shell">
      <aside className="auth-aside">
        <Link
          to="/"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            textDecoration: "none",
            color: "inherit",
          }}
        >
          <div className="brand-mark">
            <Activity size={16} strokeWidth={1.5} />
          </div>
          <span className="brand-name">CareCloud HMS</span>
        </Link>

        <div>
          <h2 className="auth-aside-title">
            Unified clinical operations across hospital networks
          </h2>
          <p className="auth-aside-desc">
            Role-isolated portals for patients, physicians, hospital
            administrators, receptionists, diagnostic labs, and platform
            governance.
          </p>
        </div>

        <div className="auth-spec-list">
          <div className="auth-spec-item">
            <div className="auth-spec-label">Interoperability</div>
            <div className="auth-spec-val">HL7 FHIR Release 4B</div>
          </div>
          <div className="auth-spec-item">
            <div className="auth-spec-label">Documents</div>
            <div className="auth-spec-val">Letterhead Rx & Lab PDFs</div>
          </div>
          <div className="auth-spec-item">
            <div className="auth-spec-label">Scheduling</div>
            <div className="auth-spec-val">Redis distributed slot locks</div>
          </div>
          <div className="auth-spec-item">
            <div className="auth-spec-label">Monitoring</div>
            <div className="auth-spec-val">Live patient vitals stream</div>
          </div>
        </div>
      </aside>

      <main className="auth-main">
        <div className="auth-panel">
          <h1>
            {mode === "login" ? "Sign in to CareCloud" : "Create an account"}
          </h1>
          <p className="sub">
            {mode === "login"
              ? "Select your hospital and enter your credentials"
              : "Only fields required for your role are requested"}
          </p>

          {error && <div className="notice error">{error}</div>}
          {info && <div className="notice ok">{info}</div>}

          <form onSubmit={handleSubmit}>
            {role !== "super_admin" && (
              <div className="field">
                <label htmlFor="tenant">Hospital</label>
                <select
                  id="tenant"
                  value={tenantId}
                  onChange={(e) => setTenantId(e.target.value)}
                >
                  {hospitals.length > 0 ? (
                    hospitals.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name} {h.city ? `(${h.city})` : ""}
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="hosp_A">
                        Apollo Cloud Hospital (Pune)
                      </option>
                      <option value="hosp_B">
                        Manipal Digital Health (Bengaluru)
                      </option>
                    </>
                  )}
                </select>
              </div>
            )}

            {mode === "register" && (
              <>
                <div className="field">
                  <label htmlFor="role">Account type</label>
                  <select
                    id="role"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                  >
                    <option value="patient">Patient</option>
                    <option value="doctor">
                      Doctor (requires Hospital Admin approval)
                    </option>
                    <option value="receptionist">Receptionist</option>
                    <option value="lab_tech">Diagnostic Lab Technician</option>
                    <option value="hospital_admin">
                      Hospital Administrator
                    </option>
                    <option value="super_admin">Platform Super Admin</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="name">Full name</label>
                  <input
                    id="name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={
                      role === "doctor" ? "Dr. Ananya Sharma" : "Full name"
                    }
                    required
                  />
                </div>

                {role === "patient" && (
                  <div
                    className="equal-grid"
                    style={{ gap: 12, marginBottom: 0 }}
                  >
                    <div className="field">
                      <label htmlFor="gender">Gender</label>
                      <select
                        id="gender"
                        value={gender}
                        onChange={(e) => setGender(e.target.value)}
                      >
                        <option value="male">Male</option>
                        <option value="female">Female</option>
                        <option value="other">Other</option>
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="dob">Date of birth</label>
                      <input
                        id="dob"
                        type="date"
                        value={birthDate}
                        onChange={(e) => setBirthDate(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                )}

                {role === "doctor" && (
                  <>
                    <div className="field">
                      <label>Medical departments (select one or more)</label>
                      <div
                        style={{ display: "flex", flexWrap: "wrap", gap: 6 }}
                      >
                        {AVAILABLE_DEPTS.map((dept) => {
                          const selected = departments.includes(dept);
                          return (
                            <button
                              key={dept}
                              type="button"
                              className={`btn sm ${selected ? "" : "secondary"}`}
                              onClick={() => {
                                if (selected && departments.length > 1) {
                                  setDepartments(
                                    departments.filter((d) => d !== dept),
                                  );
                                } else if (!selected) {
                                  setDepartments([...departments, dept]);
                                }
                              }}
                            >
                              {dept}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div
                      className="equal-grid"
                      style={{ gap: 12, marginBottom: 0 }}
                    >
                      <div className="field">
                        <label htmlFor="lic">Medical license / MCI no.</label>
                        <input
                          id="lic"
                          value={licenseNo}
                          onChange={(e) => setLicenseNo(e.target.value)}
                          placeholder="MCI-48291"
                          required
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="fee">Consultation fee (INR)</label>
                        <input
                          id="fee"
                          type="number"
                          min={100}
                          value={consultationFee}
                          onChange={(e) =>
                            setConsultationFee(Number(e.target.value))
                          }
                          required
                        />
                      </div>
                    </div>
                  </>
                )}
              </>
            )}

            <div className="field">
              <label htmlFor="phone">Phone number</label>
              <input
                id="phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91-9876543210"
                required
              />
            </div>

            {mode === "register" && (
              <div className="field">
                <label htmlFor="email">Email address (optional)</label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@domain.com"
                />
              </div>
            )}

            <div className="field">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                required
              />
            </div>

            <button
              className="btn"
              type="submit"
              disabled={loading}
              style={{ width: "100%" }}
            >
              {loading
                ? "Please wait..."
                : mode === "login"
                  ? "Sign in"
                  : "Create account"}
            </button>
          </form>

          <div
            style={{
              marginTop: 20,
              fontSize: 13,
              color: "#475569",
              textAlign: "center",
            }}
          >
            {mode === "login" ? (
              <>
                New here?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setMode("register");
                    setError(null);
                  }}
                  style={{
                    background: "none",
                    border: "none",
                    color: "#0f766e",
                    fontWeight: 500,
                    cursor: "pointer",
                    padding: 0,
                  }}
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already registered?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setError(null);
                  }}
                  style={{
                    background: "none",
                    border: "none",
                    color: "#0f766e",
                    fontWeight: 500,
                    cursor: "pointer",
                    padding: 0,
                  }}
                >
                  Sign in
                </button>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
