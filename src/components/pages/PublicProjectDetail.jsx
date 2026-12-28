import { useEffect, useMemo, useRef, useState } from "react";
import { FiArrowLeft, FiArrowUpRight, FiChevronLeft, FiChevronRight, FiExternalLink, FiGithub, FiImage, FiX } from "react-icons/fi";
import { Link, useParams } from "react-router-dom";
import { apiBaseUrl, apiConfigurationError } from "../../admin/api/config.js";
import "./PublicProjectDetail.css";

function mediaUrl(value) {
  if (!value || typeof value !== "string") return "";
  if (/^https?:\/\//i.test(value)) return value;
  return `${apiBaseUrl.replace(/\/api\/v1\/?$/, "")}${value.startsWith("/") ? value : `/${value}`}`;
}

function safeVideoUrl(video) {
  if (!video?.embedUrl || typeof video.embedUrl !== "string") return "";
  if (video.provider === "r2") return mediaUrl(video.embedUrl);
  try {
    const parsed = new URL(video.embedUrl);
    const hosts = ["www.youtube-nocookie.com", "www.youtube.com", "player.vimeo.com"];
    return parsed.protocol === "https:" && hosts.includes(parsed.hostname) ? parsed.toString() : "";
  } catch {
    return "";
  }
}

function StateScreen({ title, message, loading = false }) {
  return <main className="project-detail project-detail--state" aria-live="polite">{loading ? <span className="project-detail__loader" aria-hidden="true" /> : <span className="project-detail__state-label">PROJECT</span>}<h1>{title}</h1>{message && <p>{message}</p>}{!loading && <Link to="/projects" className="project-detail__state-link"><FiArrowLeft aria-hidden="true" /> Back to projects</Link>}</main>;
}

function VideoFrame({ video }) {
  const source = safeVideoUrl(video);
  if (!source) return <div className="project-detail__video-empty">Video unavailable</div>;
  if (video.provider === "r2") return <video className="project-detail__video-frame" controls preload="metadata" playsInline src={source}>Your browser does not support video playback.</video>;
  return <iframe className="project-detail__video-frame" src={source} title={video.title || "Project demonstration"} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />;
}

export default function PublicProjectDetail() {
  const { slug } = useParams();
  const [state, setState] = useState({ status: apiConfigurationError ? "error" : "loading", project: null, error: apiConfigurationError || "", slug: "" });
  const [viewerIndex, setViewerIndex] = useState(-1);
  const closeRef = useRef(null);
  const lastFocusRef = useRef(null);
  const touchStartRef = useRef(null);

  useEffect(() => {
    if (apiConfigurationError || !slug) return undefined;
    const controller = new AbortController();
    fetch(`${apiBaseUrl}/projects/${encodeURIComponent(slug)}`, { credentials: "include", signal: controller.signal })
      .then(async (response) => {
        const body = await response.json().catch(() => null);
        if (!response.ok || body?.success !== true || !body.data) {
          const error = new Error(body?.error?.message || (response.status === 404 ? "This project is not available." : "We could not load this project."));
          error.status = response.status;
          throw error;
        }
        return body.data;
      })
      .then((project) => setState({ status: "ready", project, error: "", slug }))
      .catch((error) => { if (error.name !== "AbortError") setState({ status: error.status === 404 ? "not-found" : "error", project: null, error: error.message, slug }); });
    return () => controller.abort();
  }, [slug]);

  const project = state.project;
  const images = useMemo(() => [...(project?.images || [])].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)), [project]);
  const thumbnail = project?.thumbnail || images.find((image) => image.isThumbnail) || images[0] || null;
  const gallery = images.filter((image) => image.id !== thumbnail?.id);
  const viewerImages = thumbnail ? [thumbnail, ...gallery] : gallery;
  const videos = useMemo(() => [...(project?.videos || [])].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)), [project]);
  const technologies = Array.isArray(project?.technologies) ? project.technologies.filter(Boolean) : [];

  useEffect(() => {
    if (viewerIndex < 0) { lastFocusRef.current?.focus?.(); return undefined; }
    const previousOverflow = document.body.style.overflow;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setViewerIndex(-1);
      if (event.key === "ArrowLeft" && viewerImages.length > 1) setViewerIndex((current) => (current - 1 + viewerImages.length) % viewerImages.length);
      if (event.key === "ArrowRight" && viewerImages.length > 1) setViewerIndex((current) => (current + 1) % viewerImages.length);
    };
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);
    const frame = window.requestAnimationFrame(() => closeRef.current?.focus());
    return () => { window.cancelAnimationFrame(frame); document.body.style.overflow = previousOverflow; document.removeEventListener("keydown", onKeyDown); };
  }, [viewerIndex, viewerImages.length]);

  function openViewer(index, event) { lastFocusRef.current = event.currentTarget; setViewerIndex(index); }
  function moveViewer(direction) { if (viewerImages.length > 1) setViewerIndex((current) => (current + direction + viewerImages.length) % viewerImages.length); }
  function touchStart(event) { touchStartRef.current = event.changedTouches[0]?.clientX ?? null; }
  function touchEnd(event) { if (touchStartRef.current === null) return; const distance = (event.changedTouches[0]?.clientX ?? touchStartRef.current) - touchStartRef.current; if (Math.abs(distance) > 45) moveViewer(distance < 0 ? 1 : -1); touchStartRef.current = null; }

  if (state.status === "loading" || state.slug !== slug) return <StateScreen title="Loading project" loading />;
  if (state.status === "not-found") return <StateScreen title="Project not found" message={state.error || "This project may be unpublished or the link may have changed."} />;
  if (state.status === "error") return <StateScreen title="Something went wrong" message={state.error || "We could not load this project."} />;
  if (!project) return <StateScreen title="Project unavailable" message="Please try again later." />;

  const heroUrl = thumbnail ? mediaUrl(thumbnail.url) : "";

  return <div className="project-detail">
    <header className="project-detail__header"><nav className="project-detail__nav" aria-label="Project navigation"><Link to="/projects" className="project-detail__back"><FiArrowLeft aria-hidden="true" /><span>Back to projects</span></Link><Link to="/" className="project-detail__brand" aria-label="Kwanele Aleisha home">Kwanele Aleisha<span>.</span></Link><span className="project-detail__category">{project.category || "Project"}</span></nav></header>
    <main className="project-detail__main mx-auto w-[calc(100%-2rem)] max-w-[1180px]">
      <section className={`project-detail__hero ${heroUrl ? "" : "project-detail__hero--empty"}`} aria-labelledby="project-title">
        {heroUrl ? <button className="project-detail__hero-image" type="button" onClick={(event) => openViewer(0, event)} aria-label={`Open primary image for ${project.title}`}><img src={heroUrl} alt={thumbnail.altText || `${project.title} primary screenshot`} fetchPriority="high" decoding="async" /></button> : <div className="project-detail__hero-fallback"><FiImage aria-hidden="true" /><span>Visual preview coming soon</span></div>}
        <div className="project-detail__hero-shade" aria-hidden="true" />
        <div className="project-detail__hero-content"><div className="project-detail__hero-copy"><div className="project-detail__eyebrow">{project.featured ? "Featured project" : project.category || "Portfolio project"}</div><h1 id="project-title">{project.title}</h1>{project.summary && <p className="project-detail__summary">{project.summary}</p>}<div className="project-detail__actions">{project.liveDemoUrl && <a className="project-detail__button project-detail__button--primary" href={project.liveDemoUrl} target="_blank" rel="noopener noreferrer">View live project <FiArrowUpRight aria-hidden="true" /></a>}{project.githubUrl && <a className="project-detail__button project-detail__button--quiet" href={project.githubUrl} target="_blank" rel="noopener noreferrer"><FiGithub aria-hidden="true" /> Source code <FiExternalLink aria-hidden="true" /></a>}</div></div><div className="project-detail__stats" aria-label="Project media summary"><div><strong>{String(images.length).padStart(2, "0")}</strong><span>Images</span></div><div><strong>{String(videos.length).padStart(2, "0")}</strong><span>Videos</span></div></div></div>
        <div className="project-detail__hero-caption"><span>{project.category || "Project showcase"}</span><button type="button" onClick={(event) => openViewer(0, event)} disabled={!thumbnail}>View primary image <FiArrowUpRight aria-hidden="true" /></button></div>
      </section>
      <section className="project-detail__story" aria-labelledby="overview-heading"><div className="project-detail__rail"><span>01</span><span>Project story</span></div><div className="project-detail__story-body"><h2 id="overview-heading">The thinking behind the work.</h2>{project.description && <div className="project-detail__description">{project.description.split(/\n{2,}/).map((paragraph, index) => <p key={`${index}-${paragraph.slice(0, 20)}`}>{paragraph}</p>)}</div>}{(project.purpose || project.significance) && <div className="project-detail__insights">{project.purpose && <article><span>Purpose</span><p>{project.purpose}</p></article>}{project.significance && <article><span>Significance</span><p>{project.significance}</p></article>}</div>}</div></section>
      {technologies.length > 0 && <section className="project-detail__tools" aria-labelledby="tools-heading"><div><span className="project-detail__section-label">The toolkit</span><h2 id="tools-heading">Made with thoughtful choices.</h2></div><ul>{technologies.map((technology) => <li key={technology}>{technology}</li>)}</ul></section>}
      {gallery.length > 0 && <section className="project-detail__section" aria-labelledby="gallery-heading"><div className="project-detail__section-heading"><div><span className="project-detail__section-label">A closer look</span><h2 id="gallery-heading">Inside the project.</h2><p>Explore the interface, details and experience.</p></div><span>{String(gallery.length).padStart(2, "0")} images</span></div><div className="project-detail__gallery">{gallery.map((image, index) => <button type="button" key={image.id} onClick={(event) => openViewer(thumbnail ? index + 1 : index, event)} aria-label={`Open image ${index + 1} of ${gallery.length}`}><img src={mediaUrl(image.url)} alt={image.altText || `${project.title} screenshot ${index + 1}`} loading="lazy" decoding="async" /><span>View image <FiArrowUpRight aria-hidden="true" /></span></button>)}</div></section>}
      {videos.length > 0 && <section className="project-detail__section" aria-labelledby="videos-heading"><div className="project-detail__section-heading"><div><span className="project-detail__section-label">Demonstrations</span><h2 id="videos-heading">See it in action.</h2><p>Watch the project experience in motion.</p></div><span>{String(videos.length).padStart(2, "0")} videos</span></div><div className="project-detail__videos">{videos.map((video, index) => <article key={video.id}><div><VideoFrame video={video} /></div><small>VIDEO {String(index + 1).padStart(2, "0")} · {video.provider || "Project video"}</small><h3>{video.title || "Project demonstration"}</h3></article>)}</div></section>}
      <footer className="project-detail__footer"><Link to="/projects"><FiArrowLeft aria-hidden="true" /> Explore more projects</Link><span>Kwanele Aleisha · Portfolio</span></footer>
    </main>
    {viewerIndex >= 0 && viewerImages[viewerIndex] && <div className="project-detail__viewer" role="dialog" aria-modal="true" aria-label={`${project.title} image viewer`} onTouchStart={touchStart} onTouchEnd={touchEnd} onClick={(event) => { if (event.target === event.currentTarget) setViewerIndex(-1); }}><button ref={closeRef} type="button" className="project-detail__viewer-close" onClick={() => setViewerIndex(-1)} aria-label="Close image viewer"><FiX /></button>{viewerImages.length > 1 && <button type="button" className="project-detail__viewer-arrow project-detail__viewer-arrow--left" onClick={() => moveViewer(-1)} aria-label="Previous image"><FiChevronLeft /></button>}<figure><img src={mediaUrl(viewerImages[viewerIndex].url)} alt={viewerImages[viewerIndex].altText || `${project.title} image ${viewerIndex + 1}`} /><figcaption><span>{viewerIndex + 1} of {viewerImages.length}</span><span>{viewerImages[viewerIndex].altText || project.title}</span></figcaption></figure>{viewerImages.length > 1 && <button type="button" className="project-detail__viewer-arrow project-detail__viewer-arrow--right" onClick={() => moveViewer(1)} aria-label="Next image"><FiChevronRight /></button>}</div>}
  </div>;
}
