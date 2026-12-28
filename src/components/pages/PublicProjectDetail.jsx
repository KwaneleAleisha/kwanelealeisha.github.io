import { useEffect, useRef, useState } from "react";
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
  const closeButtonRef = useRef(null);
  const lastFocusedRef = useRef(null);
  const touchStartX = useRef(null);
  const [state, setState] = useState({ status: apiConfigurationError ? "error" : "loading", project: null, error: apiConfigurationError || "", slug: "" });
  const [activeImage, setActiveImage] = useState(-1);

  useEffect(() => {
    if (apiConfigurationError || !slug) return undefined;
    const controller = new AbortController();
    fetch(`${apiBaseUrl}/projects/${encodeURIComponent(slug)}`, { credentials: "include", signal: controller.signal })
      .then(async (response) => {
        const body = await response.json().catch(() => null);
        if (!response.ok || body?.success !== true) {
          const error = new Error(body?.error?.message || (response.status === 404 ? "Project not found." : "This project could not be loaded."));
          error.status = response.status;
          throw error;
        }
        return body.data;
      })
      .then((project) => setState({ status: "ready", project, error: "", slug }))
      .catch((error) => { if (error.name !== "AbortError") setState({ status: error.status === 404 ? "not-found" : "error", project: null, error: error.message, slug }); });
    return () => controller.abort();
  }, [slug]);

  const images = state.project?.images || [];

  useEffect(() => {
    if (activeImage < 0) {
      lastFocusedRef.current?.focus?.();
      return undefined;
    }

    const onKeyDown = (event) => {
      if (event.key === "Escape") setActiveImage(-1);
      if (event.key === "ArrowRight") setActiveImage((current) => (current + 1) % images.length);
      if (event.key === "ArrowLeft") setActiveImage((current) => (current - 1 + images.length) % images.length);
    };
    const frame = window.requestAnimationFrame(() => closeButtonRef.current?.focus());
    document.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";
    return () => { window.cancelAnimationFrame(frame); document.removeEventListener("keydown", onKeyDown); document.body.style.overflow = ""; };
  }, [activeImage, images.length]);

  function openGallery(index, event) {
    lastFocusedRef.current = event.currentTarget;
    setActiveImage(index);
  }

  function closeGallery() { setActiveImage(-1); }
  function moveImage(direction) { setActiveImage((current) => (current + direction + images.length) % images.length); }
  function handleTouchStart(event) { touchStartX.current = event.changedTouches[0]?.clientX ?? null; }
  function handleTouchEnd(event) {
    if (touchStartX.current === null) return;
    const delta = event.changedTouches[0].clientX - touchStartX.current;
    if (Math.abs(delta) > 45) moveImage(delta < 0 ? 1 : -1);
    touchStartX.current = null;
  }

  if (state.status === "loading" || state.slug !== slug) return <div className="public-project-page public-project-page--state">Loading project…</div>;
  if (state.status === "not-found") return <div className="public-project-page public-project-page--state"><div><p className="section-kicker">404</p><h1>Project not found</h1><p>This project may be unpublished or the link may have changed.</p></div><Link to="/#projects" className="admin-text-link"><FiArrowLeft /> Back to projects</Link></div>;
  if (state.status === "error") return <div className="public-project-page public-project-page--state"><p>{state.error}</p><Link to="/#projects" className="admin-text-link"><FiArrowLeft /> Back to projects</Link></div>;

  const project = state.project;
  const primaryImage = project.thumbnail || images[0];
  const heroImage = primaryImage ? resolveMediaUrl(primaryImage.url) : "";

  return (
    <div className="public-project-page">
      <header className="public-project-header glass-navbar">
        <div className="public-project-nav mx-auto flex w-full max-w-[1180px] items-center justify-between px-6 py-5 md:px-10">
          <Link to="/#projects" className="public-project-back"><FiArrowLeft aria-hidden="true" /> All projects</Link>
          <span className="public-project-nav-brand">Kwanele Aleisha <i>•</i> Projects</span>
          <span className="public-project-nav-category">{project.category || "Project"}</span>
        </div>
      </header>

      <main className="mx-auto max-w-[1240px] px-5 py-8 md:px-8 md:py-14 lg:px-10 lg:py-20">
        <section className={`public-project-hero ${heroImage ? "" : "public-project-hero--fallback"}`} style={{ "--project-hero-image": heroImage ? `url("${heroImage}")` : "none" }}>
          <div className="public-project-hero__content">
            <p className="public-project-hero__eyebrow">{project.featured ? "Featured project" : project.category || "Portfolio project"}</p>
            <h1 className="public-project-title">{project.title}</h1>
            <p className="public-project-summary">{project.summary}</p>
            <div className="public-project-actions">
              {project.liveDemoUrl && <a href={project.liveDemoUrl} target="_blank" rel="noreferrer" className="public-project-action public-project-action--primary">View live project <FiArrowUpRight aria-hidden="true" /></a>}
              {project.githubUrl && <a href={project.githubUrl} target="_blank" rel="noreferrer" className="public-project-action public-project-action--secondary">View source code <FiExternalLink aria-hidden="true" /></a>}
            </div>
          </div>
          <div className="public-project-hero__meta"><span>{project.category || "Project"}</span><span>{images.length} image{images.length === 1 ? "" : "s"} · {project.videos?.length || 0} video{project.videos?.length === 1 ? "" : "s"}</span></div>
        </section>

        <section className="public-project-story" aria-labelledby="overview-title">
          <div className="public-project-story__rail"><span>01</span><span>Project story</span></div>
          <div className="public-project-story__body">
            <h2 id="overview-title">Built with a clear point of view.</h2>
            <p className="public-project-story__lead">{project.description}</p>
            <div className="public-project-story__details">
              {project.purpose && <article><span>Purpose</span><p>{project.purpose}</p></article>}
              {project.significance && <article><span>Significance</span><p>{project.significance}</p></article>}
            </div>
          </div>
        </section>

        <section className="public-project-tech" aria-labelledby="technology-title"><div><p className="public-project-section-label">The toolkit</p><h2 id="technology-title">Made with thoughtful choices.</h2></div><div className="public-project-tech-list">{project.technologies.map((technology) => <span key={technology}>{technology}</span>)}</div></section>

        {images.length > 0 && <section className="public-project-media-section" aria-labelledby="gallery-title"><div className="public-project-section-heading"><div><p className="public-project-section-label">A closer look</p><h2 id="gallery-title">Project gallery</h2></div><span>{images.length} image{images.length === 1 ? "" : "s"}</span></div><div className="public-project-gallery">{images.map((image, index) => <button type="button" key={image.id} className={`public-project-gallery__item ${image.isThumbnail ? "public-project-gallery__item--featured" : ""}`} onClick={(event) => openGallery(index, event)} aria-label={`Open image ${index + 1} of ${images.length}`}><img src={resolveMediaUrl(image.url)} alt={image.altText || `${project.title} gallery image ${index + 1}`} loading={index === 0 ? "eager" : "lazy"} decoding="async" /></button>)}</div></section>}

        {project.videos?.length > 0 && <section className="public-project-media-section public-project-demonstrations" aria-labelledby="videos-title"><div className="public-project-section-heading"><div><p className="public-project-section-label">See it in motion</p><h2 id="videos-title">Demonstrations</h2></div></div><div className="public-project-videos">{project.videos.map((video) => <article key={video.id}><VideoMedia video={video} /><div className="public-project-video-caption"><h3>{video.title || "Project demonstration"}</h3><span>{video.provider === "r2" ? "Video" : `${video.provider} video`}</span></div></article>)}</div></section>}
      </main>

      {activeImage >= 0 && images[activeImage] && <div className="public-lightbox" role="dialog" aria-modal="true" aria-label="Project image gallery" onClick={(event) => { if (event.target === event.currentTarget) closeGallery(); }} onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}><button ref={closeButtonRef} type="button" className="public-lightbox__close" onClick={closeGallery} aria-label="Close gallery"><FiX /></button><button type="button" className="public-lightbox__nav public-lightbox__nav--left" onClick={() => moveImage(-1)} aria-label="Previous image"><FiChevronLeft /></button><div className="public-lightbox__stage"><img src={resolveMediaUrl(images[activeImage].url)} alt={images[activeImage].altText || `${project.title} gallery image ${activeImage + 1}`} /><p aria-live="polite">{activeImage + 1} of {images.length}</p></div><button type="button" className="public-lightbox__nav public-lightbox__nav--right" onClick={() => moveImage(1)} aria-label="Next image"><FiChevronRight /></button></div>}
    </div>
  );
}
