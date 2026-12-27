import { useEffect } from "react";
import { FiArrowRight, FiGithub, FiShield } from "react-icons/fi";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/auth-context";
import { authApi } from "../api/client";
import { apiConfigurationError } from "../api/config.js";
import { Notice } from "../components/AdminUI";

export default function AdminLogin() {
  const { status, error } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => { if (status === "authenticated") navigate("/admin", { replace: true }); }, [status, navigate]);
  const message = apiConfigurationError || location.state?.message || error;

  return <div className="admin-login-shell"><div className="admin-login-card">
    <div className="admin-login-mark"><FiShield /></div>
    <p className="admin-eyebrow">Kwanele Aleisha · private workspace</p>
    <h1>Admin sign in</h1>
    <p className="admin-login-copy">Manage the portfolio projects securely with your approved GitHub administrator account.</p>
    {message && <Notice>{message}</Notice>}
    <button type="button" className="admin-button admin-button--github" onClick={authApi.startGithubLogin} disabled={Boolean(apiConfigurationError)}><FiGithub /> Continue with GitHub <FiArrowRight /></button>
    <p className="admin-login-footnote">Access is limited to the configured administrator allowlist. Your session is protected by an HttpOnly cookie.</p>
  </div></div>;
}
