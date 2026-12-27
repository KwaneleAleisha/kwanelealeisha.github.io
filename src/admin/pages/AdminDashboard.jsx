import { useEffect, useState } from "react";
import { FiArchive, FiArrowRight, FiCheckCircle, FiClock, FiFolder, FiPlus, FiStar } from "react-icons/fi";
import { Link } from "react-router-dom";
import { projectsApi } from "../api/client";
import { useAuth } from "../auth/auth-context";
import { ErrorState, LoadingState, PageHeader, StatusBadge } from "../components/AdminUI";

export default function AdminDashboard() {
  const { user } = useAuth();
  const [state, setState] = useState({ status: "loading", data: null, error: "" });
  useEffect(() => { let active = true; Promise.all([projectsApi.list({ limit: 4, offset: 0, sort: "createdAt", order: "desc", deleted: "false" }), projectsApi.stats()]).then(([recent, stats]) => active && setState({ status: "ready", data: { recent, stats }, error: "" })).catch((error) => active && setState({ status: "error", data: null, error: error.message })); return () => { active = false; }; }, []);
  if (state.status === "loading") return <LoadingState label="Preparing your dashboard…" />;
  if (state.status === "error") return <ErrorState message={state.error} />;
  const items = state.data.recent.items || [];
  const projectStats = state.data.stats;
  const stats = [
    { label: "Active projects", value: projectStats.totalActiveProjects, icon: FiFolder, tone: "blue" },
    { label: "Published", value: projectStats.publishedProjects, icon: FiCheckCircle, tone: "green" },
    { label: "Drafts", value: projectStats.draftProjects, icon: FiClock, tone: "amber" },
    { label: "Featured", value: projectStats.featuredProjects, icon: FiStar, tone: "violet" },
    { label: "Deleted", value: projectStats.deletedProjects, icon: FiArchive, tone: "rose" },
  ];
  return <div>
    <PageHeader eyebrow="Overview" title={`Good to see you, ${user?.githubLogin || "administrator"}.`} description="A quiet view of the portfolio content you are responsible for." action={<Link to="/admin/projects/new" className="admin-button admin-button--primary"><FiPlus /> New project</Link>} />
    <div className="admin-stat-grid">{stats.map(({ label, value, icon: Icon, tone }) => <div className={`admin-stat-card admin-stat-card--${tone}`} key={label}><span className="admin-stat-icon"><Icon /></span><div><strong>{value}</strong><span>{label}</span></div></div>)}</div>
    <section className="admin-section"><div className="admin-section-heading"><div><p className="admin-eyebrow">Recent work</p><h2>Projects at a glance</h2></div><Link to="/admin/projects" className="admin-text-link">View all <FiArrowRight /></Link></div>
      {items.length === 0 ? <div className="admin-panel admin-inline-empty">No projects yet. Create the first one to get started.</div> : <div className="admin-recent-grid">{items.slice(0, 4).map((project) => <Link className="admin-recent-card" to={`/admin/projects/${project.id}/edit`} key={project.id}><div><StatusBadge status={project.status} /><h3>{project.title}</h3><p>{project.summary || "No summary provided."}</p></div><FiArrowRight /></Link>)}</div>}
    </section>
  </div>;
}
