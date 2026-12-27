import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { FiArchive, FiBarChart2, FiFolder, FiLogOut, FiMenu, FiPlus, FiImage } from "react-icons/fi";
import { useState } from "react";
import { useAuth } from "../auth/auth-context";

const links = [
  { to: "/admin", label: "Overview", icon: FiBarChart2, end: true },
  { to: "/admin/projects", label: "Projects", icon: FiFolder },
  { to: "/admin/media", label: "Media", icon: FiImage },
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
        <header className="admin-mobile-header">
          <button type="button" className="admin-icon-button" onClick={() => setOpen(true)} aria-label="Open navigation"><FiMenu /></button>
          <span className="admin-mobile-title">Admin workspace</span>
          <button type="button" className="admin-icon-button" onClick={handleLogout} aria-label="Log out"><FiLogOut /></button>
        </header>
        <main className="admin-main"><Outlet /></main>
      </div>
    </div>
  );
}
