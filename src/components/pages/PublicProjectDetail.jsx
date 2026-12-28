import { useEffect, useState } from "react";
import { FiArrowLeft, FiArrowUpRight, FiChevronLeft, FiChevronRight, FiExternalLink, FiX } from "react-icons/fi";
import { Link, useParams } from "react-router-dom";
import { apiBaseUrl, apiConfigurationError } from "../../admin/api/config.js";

function resolveMediaUrl(url) {
  if (!url) return "";
  return /^https?:\/\//i.test(url) ? url : `${apiBaseUrl.replace(/\/api\/v1$/, "")}${url}`;
}

function VideoMedia({ video }) {
  const source = resolveMediaUrl(video.embedUrl);
  if (video.provider === "r2") {
    return <video controls preload="metadata" className="public-project-video" src={source}>{video.title}</video>;
  }
  return <iframe className="public-project-video" src={source} title={video.title || "Project video"} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />;
}

export default function PublicProjectDetail() {
  const { slug } = useParams();
  const [state, setState] = useState({ status: apiConfigurationError ? "error" : "loading", project: null, error: apiConfigurationError || "" });
  const [activeImage, setActiveImage] = useState(-1);

  useEffect(() => {
    if (apiConfigurationError || !slug) return undefined;
    let active = true;
    fetch(`${apiBaseUrl}/projects/${encodeURIComponent(slug)}`, { credentials: "include" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok || body.success !== true) throw new Error(body.error?.message || "This project could not be loaded.");
        return body.data;
      })
      .then((project) => active && setState({ status: "ready", project, error: "" }))
      .catch((error) => active && setState({ status: "error", project: null, error: error.message }));
    return () => { active = false; };
  }, [slug]);

  useEffect(() => {
    if (activeImage < 0) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setActiveImage(-1);
      if (event.key === "ArrowRight") setActiveImage((current) => (current + 1) % (state.project?.images?.length || 1));
      if (event.key === "ArrowLeft") setActiveImage((current) => (current - 1 + (state.project?.images?.length || 1)) % (state.project?.images?.length || 1));
    };
    document.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKeyDown); document.body.style.overflow = ""; };
  }, [activeImage, state.project?.images?.length]);

  if (state.status === "loading") return <div className="public-project-page public-project-page--state">Loading project…</div>;
  if (state.status === "error") return <div className="public-project-page public-project-page--state"><p>{state.error}</p><Link to="/#projects" className="admin-text-link">Back to projects <FiArrowLeft /></Link></div>;

  const project = state.project;
  const images = project.images || [];
  const primaryImage = project.thumbnail || images[0];

  return (
    <div className="public-project-page">
      <header className="public-project-header glass-navbar">
        <div className="mx-auto flex w-full max-w-[1180px] items-center justify-between px-6 py-5 md:px-10">
          <Link to="/#projects" className="admin-back-link"><FiArrowLeft aria-hidden="true" /> All projects</Link>
          <span className="section-kicker">{project.category || "Project"}</span>
        </div>
      </header>
      <main className="mx-auto max-w-[1180px] px-6 py-12 md:px-10 md:py-20">
        <section className={`public-project-hero ${primaryImage ? "" : "public-project-hero--fallback"}`} style={{ "--project-hero-image": primaryImage ? `url("${resolveMediaUrl(primaryImage.url)}")` : "none" }}>
          <div className="public-project-hero__content">
            <p className="section-kicker">{project.featured ? "FEATURED PROJECT" : "PROJECT DETAIL"}</p>
            <h1 className="public-project-title">{project.title}</h1>
            <p className="public-project-summary">{project.summary}</p>
            <div className="mt-6 flex flex-wrap gap-2">{project.technologies.map((technology) => <span key={technology} className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700">{technology}</span>)}</div>
            <div className="mt-8 flex flex-wrap gap-3">
              {project.githubUrl && <a href={project.githubUrl} target="_blank" rel="noreferrer" className="button-glass">Repository <FiExternalLink aria-hidden="true" /></a>}
              {project.liveDemoUrl && <a href={project.liveDemoUrl} target="_blank" rel="noreferrer" className="button-primary">View live demo <FiArrowUpRight aria-hidden="true" /></a>}
            </div>
          </div>
          <div className="public-project-hero__meta"><span>{project.category || "Portfolio project"}</span><span>{images.length} image{images.length === 1 ? "" : "s"} · {project.videos?.length || 0} video{project.videos?.length === 1 ? "" : "s"}</span></div>
        </section>

        <div className="public-project-copy-grid">
          <article><h2>About the project</h2><p>{project.description}</p></article>
          {project.purpose && <article><h2>Purpose</h2><p>{project.purpose}</p></article>}
          {project.significance && <article><h2>Why it matters</h2><p>{project.significance}</p></article>}
        </div>

        {images.length > 0 && <section className="public-project-media-section" aria-labelledby="gallery-title"><div className="public-project-section-heading"><div><p className="section-kicker">THE DETAILS</p><h2 id="gallery-title">Project gallery</h2></div><span>{images.length} image{images.length === 1 ? "" : "s"}</span></div><div className="public-project-gallery">{images.map((image, index) => <button type="button" key={image.id} className={`public-project-gallery__item ${image.isThumbnail ? "public-project-gallery__item--featured" : ""}`} onClick={() => setActiveImage(index)} aria-label={`Open image ${index + 1} of ${images.length}`}><img src={resolveMediaUrl(image.url)} alt={image.altText || `${project.title} gallery image ${index + 1}`} loading="lazy" /><span>{image.isThumbnail ? "Primary thumbnail" : `Image ${index + 1}`}</span></button>)}</div></section>}

        {project.videos?.length > 0 && <section className="public-project-media-section" aria-labelledby="videos-title"><div className="public-project-section-heading"><div><p className="section-kicker">WATCH</p><h2 id="videos-title">Project videos</h2></div></div><div className="public-project-videos">{project.videos.map((video) => <article key={video.id}><VideoMedia video={video} /><h3>{video.title || "Project demonstration"}</h3></article>)}</div></section>}
      </main>

      {activeImage >= 0 && images[activeImage] && <div className="public-lightbox" role="dialog" aria-modal="true" aria-label="Project image gallery" onClick={() => setActiveImage(-1)}><button type="button" className="public-lightbox__close" onClick={() => setActiveImage(-1)} aria-label="Close gallery"><FiX /></button><button type="button" className="public-lightbox__nav public-lightbox__nav--left" onClick={(event) => { event.stopPropagation(); setActiveImage((activeImage - 1 + images.length) % images.length); }} aria-label="Previous image"><FiChevronLeft /></button><img src={resolveMediaUrl(images[activeImage].url)} alt={images[activeImage].altText || `${project.title} gallery image ${activeImage + 1}`} onClick={(event) => event.stopPropagation()} /><button type="button" className="public-lightbox__nav public-lightbox__nav--right" onClick={(event) => { event.stopPropagation(); setActiveImage((activeImage + 1) % images.length); }} aria-label="Next image"><FiChevronRight /></button><p>{activeImage + 1} / {images.length}</p></div>}
    </div>
  );
}
