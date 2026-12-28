import { useEffect, useState } from "react";
import { FiArchive, FiArrowRight, FiCheckCircle, FiClock, FiFolder, FiPlus, FiStar, FiTrendingUp } from "react-icons/fi";
import { Link } from "react-router-dom";
import { projectsApi } from "../api/client";
import { useAuth } from "../auth/auth-context";
import { ErrorState, LoadingState, StatusBadge } from "../components/AdminUI";

export default function AdminDashboard() {
  const { user } = useAuth();
  const [state, setState] = useState({ status: "loading", data: null, error: "" });

  useEffect(() => {
    let active = true;
    Promise.all([
      projectsApi.list({ limit: 4, offset: 0, sort: "createdAt", order: "desc", deleted: "false" }),
      projectsApi.stats(),
    ])
      .then(([recent, stats]) => active && setState({ status: "ready", data: { recent, stats }, error: "" }))
      .catch((error) => active && setState({ status: "error", data: null, error: error.message }));
    return () => { active = false; };
  }, []);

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

  return (
    <div className="admin-dashboard">
      <section className="admin-dashboard-hero">
        <div className="admin-dashboard-hero__glow" aria-hidden="true" />
        <div className="admin-dashboard-hero__content">
          <div className="admin-dashboard-hero__eyebrow"><span /> Workspace overview</div>
          <h1>Good to see you, <em>{user?.githubLogin || "administrator"}</em>.</h1>
          <p>Shape the work people discover. Keep your projects clear, current and ready to share.</p>
          <div className="admin-dashboard-hero__actions">
            <Link to="/admin/projects/new" className="admin-button admin-button--light"><FiPlus aria-hidden="true" /> New project</Link>
            <Link to="/admin/projects" className="admin-dashboard-hero__link">Manage projects <FiArrowRight aria-hidden="true" /></Link>
          </div>
        </div>
        <div className="admin-dashboard-hero__mark" aria-hidden="true"><FiTrendingUp /></div>
      </section>

      <section className="admin-dashboard-metrics" aria-label="Project statistics">
        {stats.map(({ label, value, icon: Icon, tone }) => <div className={`admin-stat-card admin-stat-card--${tone}`} key={label}><span className="admin-stat-icon"><Icon aria-hidden="true" /></span><div><strong>{value}</strong><span>{label}</span></div></div>)}
      </section>

      <section className="admin-dashboard-content">
        <div className="admin-dashboard-content__main">
          <div className="admin-section-heading"><div><p className="admin-eyebrow">Your latest work</p><h2>Projects at a glance</h2></div><Link to="/admin/projects" className="admin-text-link">View all <FiArrowRight aria-hidden="true" /></Link></div>
          {items.length === 0 ? <div className="admin-panel admin-inline-empty">No projects yet. Create the first one to get started.</div> : <div className="admin-recent-grid">{items.slice(0, 4).map((project) => <Link className="admin-recent-card" to={`/admin/projects/${project.id}/edit`} key={project.id}><div><StatusBadge status={project.status} /><h3>{project.title}</h3><p>{project.summary || "No summary provided."}</p></div><FiArrowRight aria-hidden="true" /></Link>)}</div>}
        </div>
        <aside className="admin-dashboard-quick-panel">
          <div className="admin-dashboard-quick-panel__icon"><FiStar aria-hidden="true" /></div>
          <p className="admin-eyebrow">A small next step</p>
          <h2>Make the next project count.</h2>
          <p>Build a polished story with a strong thumbnail, useful tools and a clear call to action.</p>
          <Link to="/admin/projects/new" className="admin-text-link">Start creating <FiArrowRight aria-hidden="true" /></Link>
        </aside>
      </section>
    </div>
  );
}
