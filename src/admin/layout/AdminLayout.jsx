import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { FiArchive, FiArrowUpRight, FiBarChart2, FiFolder, FiLogOut, FiMenu, FiPlus } from "react-icons/fi";
import { useState } from "react";
import { useAuth } from "../auth/auth-context";

const links = [
  { to: "/admin", label: "Overview", icon: FiBarChart2, end: true },
  { to: "/admin/projects", label: "Projects", icon: FiFolder },
  { to: "/admin/trash", label: "Trash", icon: FiArchive },
];

function Navigation({ onNavigate }) {
  return (
    <nav className="space-y-1" aria-label="Admin navigation">
      {links.map(({ to, label, icon: Icon, end }) => (
        <NavLink key={to} to={to} end={end} onClick={onNavigate} className={({ isActive }) => `admin-nav-link ${isActive ? "admin-nav-link--active" : ""}`}>
          <Icon aria-hidden="true" />
          <span>{label}</span>
        </NavLink>
      ))}
      <NavLink to="/admin/projects/new" onClick={onNavigate} className="admin-nav-link admin-nav-link--create">
        <FiPlus aria-hidden="true" />
        <span>New project</span>
      </NavLink>
    </nav>
  );
}

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  async function handleLogout() {
    try {
      await logout();
      navigate("/admin/login", { replace: true });
    } catch {
      navigate("/admin/login", { replace: true, state: { message: "Logout could not be confirmed. Your local session data was cleared; please try again if necessary." } });
    }
  }

  return (
    <div className="admin-shell">
      <aside className={`admin-sidebar ${open ? "admin-sidebar--open" : ""}`}>
        <div className="admin-brand">
          <span className="admin-brand-mark">K</span>
          <div><strong>Kwanele Admin</strong><small>Portfolio workspace</small></div>
        </div>
        <Navigation onNavigate={() => setOpen(false)} />
        <div className="admin-sidebar-footer">
          <div className="admin-user-chip"><span>{user?.githubLogin?.slice(0, 1).toUpperCase() || "A"}</span><div><strong>{user?.githubLogin || "Administrator"}</strong><small>GitHub administrator</small></div></div>
          <button type="button" className="admin-logout-link" onClick={handleLogout}><FiLogOut /> Log out</button>
        </div>
      </aside>
      {open && <button className="admin-sidebar-backdrop" aria-label="Close navigation" onClick={() => setOpen(false)} />}
      <div className="admin-content-shell">
        <header className="admin-topbar">
          <div className="admin-topbar__identity">
            <button type="button" className="admin-icon-button admin-topbar__menu" onClick={() => setOpen(true)} aria-label="Open navigation"><FiMenu /></button>
            <div><span className="admin-topbar__label">Portfolio workspace</span><strong>Content studio</strong></div>
          </div>
          <div className="admin-topbar__actions">
            <Link to="/" className="admin-visit-site"><FiArrowUpRight aria-hidden="true" /> Visit public site</Link>
            <button type="button" className="admin-topbar__logout" onClick={handleLogout}><FiLogOut aria-hidden="true" /> <span>Log out</span></button>
          </div>
        </header>
        <main className="admin-main"><Outlet /></main>
      </div>
    </div>
  );
}
