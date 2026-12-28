import { useEffect, useState } from "react";
import { FiArrowUpRight, FiExternalLink, FiImage } from "react-icons/fi";
import { Link } from "react-router-dom";
import { apiBaseUrl, apiConfigurationError } from "../../admin/api/config.js";

function resolveMediaUrl(url) {
  if (!url) return "";
  return /^https?:\/\//i.test(url) ? url : `${apiBaseUrl.replace(/\/api\/v1$/, "")}${url}`;
}

export default function Projects() {
  const [state, setState] = useState({ status: apiConfigurationError ? "ready" : "loading", items: [], error: "" });

  useEffect(() => {
    if (apiConfigurationError) return undefined;
    let active = true;
    fetch(`${apiBaseUrl}/projects?limit=12`, { credentials: "include" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok || body.success !== true) throw new Error(body.error?.message || "Projects could not be loaded.");
        return body.data.items;
      })
      .then((items) => active && setState({ status: "ready", items, error: "" }))
      .catch((error) => active && setState({ status: "error", items: [], error: error.message }));
    return () => { active = false; };
  }, []);

  return (
    <section id="projects" aria-labelledby="projects-title" className="section-shell border-t border-white/70 py-10 md:py-16">
      <div className="mx-auto max-w-[1440px] px-6 md:px-12 lg:px-20">
        <div className="mb-8 max-w-2xl">
          <p className="section-kicker">SELECTED WORK</p>
          <h2 id="projects-title" className="section-heading mt-4 text-3xl font-semibold tracking-[-0.04em] text-slate-950 md:text-5xl">Projects and practical work</h2>
          <p className="mt-5 text-base leading-8 text-slate-600 md:text-lg">Explore selected work, the tools behind it and the thinking that shaped each project.</p>
        </div>

        {state.status === "loading" && <p className="public-project-state">Loading projects…</p>}
        {state.status === "error" && <p role="status" className="public-project-state public-project-state--error">{state.error}</p>}
        {state.status === "ready" && state.items.length === 0 && <p className="public-project-state">Projects will appear here as they are published.</p>}

        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {state.items.map((project) => (
            <article key={project.id} className="public-project-card glass-card overflow-hidden p-0">
              <Link to={`/projects/${encodeURIComponent(project.slug)}`} className="public-project-card__visual group block" aria-label={`View ${project.title}`}>
                {project.thumbnail ? (
                  <img src={resolveMediaUrl(project.thumbnail.url)} alt={project.thumbnail.altText || project.title} loading="lazy" />
                ) : (
                  <div className="public-project-card__placeholder"><FiImage aria-hidden="true" /><span>Project preview</span></div>
                )}
                <span className="public-project-card__overlay">View project <FiArrowUpRight aria-hidden="true" /></span>
              </Link>
              <div className="p-6">
                <p className="section-kicker">{project.category || "Portfolio project"}</p>
                <h3 className="mt-2 text-xl font-semibold text-slate-950">{project.title}</h3>
                <p className="mt-3 text-sm leading-6 text-slate-600">{project.summary}</p>
                <div className="mt-4 flex flex-wrap gap-2" aria-label="Tools used">
                  {project.technologies.map((technology) => <span key={technology} className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">{technology}</span>)}
                </div>
                <div className="mt-5 flex items-center justify-between gap-4">
                  <Link to={`/projects/${encodeURIComponent(project.slug)}`} className="admin-text-link">View details <FiArrowUpRight aria-hidden="true" /></Link>
                  <div className="flex gap-3">
                    {project.githubUrl && <a href={project.githubUrl} target="_blank" rel="noreferrer" className="text-slate-400 transition-colors hover:text-blue-600" aria-label={`${project.title} repository`}><FiExternalLink aria-hidden="true" /></a>}
                    {project.liveDemoUrl && <a href={project.liveDemoUrl} target="_blank" rel="noreferrer" className="text-slate-400 transition-colors hover:text-blue-600" aria-label={`${project.title} live demo`}><FiArrowUpRight aria-hidden="true" /></a>}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
        <div className="mt-10 flex justify-center">
          <Link to="/projects" className="inline-flex min-h-12 items-center gap-3 rounded-full border border-slate-300 bg-white px-6 text-sm font-bold text-slate-700 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-blue-300 hover:text-blue-700 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600">
            List all Projects <FiArrowUpRight aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
