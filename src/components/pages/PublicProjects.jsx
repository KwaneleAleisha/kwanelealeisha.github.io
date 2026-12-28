import { useEffect, useState } from "react";
import { FiArrowLeft, FiArrowUpRight, FiExternalLink, FiImage } from "react-icons/fi";
import { Link } from "react-router-dom";
import { apiBaseUrl, apiConfigurationError } from "../../admin/api/config.js";
import Navbar from "../layout/Navbar";
import "./PublicProjects.css";

function resolveMediaUrl(value) {
  if (!value || typeof value !== "string") return "";
  if (/^https?:\/\//i.test(value)) return value;
  return `${apiBaseUrl.replace(/\/api\/v1\/?$/, "")}${value.startsWith("/") ? value : `/${value}`}`;
}

function ProjectCard({ project }) {
  const technologies = Array.isArray(project.technologies) ? project.technologies.filter(Boolean) : [];
  const projectPath = `/projects/${encodeURIComponent(project.slug)}`;

  return (
    <article className="public-projects__card group">
      <Link to={projectPath} className="public-projects__card-media" aria-label={`Open ${project.title}`}>
        {project.thumbnail?.url ? <img src={resolveMediaUrl(project.thumbnail.url)} alt={project.thumbnail.altText || project.title} loading="lazy" /> : <div className="public-projects__card-placeholder"><FiImage aria-hidden="true" /><span>Project preview</span></div>}
        <span className="public-projects__card-open">View project <FiArrowUpRight aria-hidden="true" /></span>
      </Link>
      <div className="public-projects__card-body">
        <div className="public-projects__card-meta"><span>{project.category || "Portfolio project"}</span>{project.featured && <span className="public-projects__featured">Featured</span>}</div>
        <h2><Link to={projectPath}>{project.title}</Link></h2>
        {project.summary && <p>{project.summary}</p>}
        {technologies.length > 0 && <ul aria-label="Tools used">{technologies.slice(0, 5).map((technology) => <li key={technology}>{technology}</li>)}</ul>}
        <div className="public-projects__card-footer"><Link to={projectPath}>Explore project <FiArrowUpRight aria-hidden="true" /></Link><span className="public-projects__external-links">{project.githubUrl && <a href={project.githubUrl} target="_blank" rel="noopener noreferrer" aria-label={`${project.title} source code`}><FiExternalLink aria-hidden="true" /></a>}{project.liveDemoUrl && <a href={project.liveDemoUrl} target="_blank" rel="noopener noreferrer" aria-label={`${project.title} live demo`}><FiArrowUpRight aria-hidden="true" /></a>}</span></div>
      </div>
    </article>
  );
}

export default function PublicProjects() {
  const [state, setState] = useState({ status: apiConfigurationError ? "error" : "loading", items: [], error: apiConfigurationError || "" });

  useEffect(() => {
    if (apiConfigurationError) return undefined;
    const controller = new AbortController();
    fetch(`${apiBaseUrl}/projects?limit=50`, { credentials: "include", signal: controller.signal })
      .then(async (response) => {
        const body = await response.json().catch(() => null);
        if (!response.ok || body?.success !== true) throw new Error(body?.error?.message || "Projects could not be loaded.");
        return Array.isArray(body.data?.items) ? body.data.items : [];
      })
      .then((items) => setState({ status: "ready", items, error: "" }))
      .catch((error) => { if (error.name !== "AbortError") setState({ status: "error", items: [], error: error.message }); });
    return () => controller.abort();
  }, []);

  return (
    <div className="public-projects">
      <Navbar />
      <main className="public-projects__main">
        <section className="public-projects__intro" aria-labelledby="projects-page-title">
          <div className="public-projects__intro-top"><span className="public-projects__eyebrow">Portfolio / Selected work</span><Link to="/" className="public-projects__intro-back"><FiArrowLeft aria-hidden="true" /> Back home</Link></div>
          <div className="public-projects__intro-content"><div><h1 id="projects-page-title">Projects built to<br /><em>make an impact.</em></h1></div><p>A collection of practical systems, digital experiences and technical work shaped by curiosity, care and a love for solving useful problems.</p></div>
          <div className="public-projects__intro-footer"><span>Explore the work</span><span className="public-projects__intro-line" aria-hidden="true" /></div>
        </section>
        <div className="public-projects__rule" />
        {state.status === "loading" && <div className="public-projects__state" role="status"><span className="public-projects__loader" />Loading projects…</div>}
        {state.status === "error" && <div className="public-projects__state public-projects__state--error" role="alert"><strong>Projects are temporarily unavailable.</strong><span>{state.error}</span><Link to="/">Return home <FiArrowUpRight aria-hidden="true" /></Link></div>}
        {state.status === "ready" && state.items.length === 0 && <div className="public-projects__state"><strong>Nothing published yet.</strong><span>Projects will appear here as they are ready to share.</span></div>}
        {state.status === "ready" && state.items.length > 0 && <section className="public-projects__grid" aria-label="Published projects">{state.items.map((project) => <ProjectCard key={project.id} project={project} />)}</section>}
      </main>
    </div>
  );
}
