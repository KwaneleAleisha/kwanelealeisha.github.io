import { useEffect, useMemo, useRef, useState } from "react";
import {
  FiArrowLeft,
  FiArrowUpRight,
  FiChevronLeft,
  FiChevronRight,
  FiExternalLink,
  FiGithub,
  FiX,
} from "react-icons/fi";
import { Link, useParams } from "react-router-dom";
import { apiBaseUrl, apiConfigurationError } from "../../admin/api/config.js";
import "./PublicProjectDetail.css";

function resolveMediaUrl(url) {
  if (!url || typeof url !== "string") return "";
  if (/^https?:\/\//i.test(url)) return url;

  const apiOrigin = apiBaseUrl.replace(/\/api\/v1\/?$/, "");
  return `${apiOrigin}${url.startsWith("/") ? url : `/${url}`}`;
}

function getSafeVideoSource(video) {
  if (!video?.embedUrl || typeof video.embedUrl !== "string") return "";

  if (video.provider === "r2") {
    return resolveMediaUrl(video.embedUrl);
  }

  try {
    const parsed = new URL(video.embedUrl);
    const allowedHosts = new Set([
      "www.youtube-nocookie.com",
      "www.youtube.com",
      "player.vimeo.com",
    ]);

    return parsed.protocol === "https:" && allowedHosts.has(parsed.hostname)
      ? parsed.toString()
      : "";
  } catch {
    return "";
  }
}

function VideoPlayer({ video }) {
  const source = getSafeVideoSource(video);

  if (!source) {
    return (
      <div className="project-detail__video-unavailable">
        <span>Video unavailable</span>
      </div>
    );
  }

  if (video.provider === "r2") {
    return (
      <video
        className="project-detail__video-frame"
        controls
        preload="metadata"
        playsInline
        src={source}
      >
        Your browser does not support HTML video.
      </video>
    );
  }

  return (
    <iframe
      className="project-detail__video-frame"
      src={source}
      title={video.title || "Project demonstration"}
      loading="lazy"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
      referrerPolicy="strict-origin-when-cross-origin"
      allowFullScreen
    />
  );
}

function LoadingState() {
  return (
    <main className="project-detail project-detail--state" aria-live="polite">
      <div className="project-detail__state-mark" aria-hidden="true" />
      <p>Loading project</p>
    </main>
  );
}

function ErrorState({ title, message }) {
  return (
    <main className="project-detail project-detail--state">
      <span className="project-detail__state-eyebrow">PROJECT</span>
      <h1>{title}</h1>
      <p>{message}</p>
      <Link to="/#projects" className="project-detail__back-link">
        <FiArrowLeft aria-hidden="true" />
        Back to projects
      </Link>
    </main>
  );
}

export default function PublicProjectDetail() {
  const { slug } = useParams();
  const [state, setState] = useState({
    status: apiConfigurationError ? "error" : "loading",
    project: null,
    error: apiConfigurationError || "",
    slug: "",
  });
  const [activeImageIndex, setActiveImageIndex] = useState(-1);

  const closeButtonRef = useRef(null);
  const previousButtonRef = useRef(null);
  const nextButtonRef = useRef(null);
  const lastFocusedElementRef = useRef(null);
  const touchStartXRef = useRef(null);

  useEffect(() => {
    if (apiConfigurationError || !slug) return undefined;

    const controller = new AbortController();

    fetch(`${apiBaseUrl}/projects/${encodeURIComponent(slug)}`, {
      credentials: "include",
      signal: controller.signal,
    })
      .then(async (response) => {
        const body = await response.json().catch(() => null);

        if (!response.ok || body?.success !== true || !body.data) {
          const error = new Error(
            body?.error?.message ||
              (response.status === 404
                ? "This project may be unpublished or the address may have changed."
                : "We could not load this project. Please try again."),
          );
          error.status = response.status;
          throw error;
        }

        return body.data;
      })
      .then((project) => {
        if (!controller.signal.aborted) {
          setState({ status: "ready", project, error: "", slug });
        }
      })
      .catch((error) => {
        if (error.name !== "AbortError") {
          setState({
            status: error.status === 404 ? "not-found" : "error",
            project: null,
            error: error.message,
            slug,
          });
        }
      });

    return () => controller.abort();
  }, [slug]);

  const project = state.project;

  const orderedImages = useMemo(() => {
    return [...(project?.images || [])].sort(
      (a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0),
    );
  }, [project]);

  const thumbnail =
    project?.thumbnail ||
    orderedImages.find((image) => image.isThumbnail) ||
    orderedImages[0] ||
    null;

  const galleryImages = orderedImages.filter(
    (image) =>
      image.id !== thumbnail?.id &&
      image.isThumbnail !== true,
  );

  const viewerImages = useMemo(
    () => (thumbnail ? [thumbnail, ...galleryImages] : galleryImages),
    [thumbnail, galleryImages],
  );

  const videos = useMemo(
    () =>
      [...(project?.videos || [])].sort(
        (a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0),
      ),
    [project],
  );

  useEffect(() => {
    if (activeImageIndex < 0) {
      lastFocusedElementRef.current?.focus?.();
      return undefined;
    }

    const previousOverflow = document.body.style.overflow;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setActiveImageIndex(-1);
        return;
      }

      if (event.key === "ArrowRight" && viewerImages.length > 1) {
        setActiveImageIndex((current) => (current + 1) % viewerImages.length);
      }

      if (event.key === "ArrowLeft" && viewerImages.length > 1) {
        setActiveImageIndex(
          (current) => (current - 1 + viewerImages.length) % viewerImages.length,
        );
      }

      if (event.key === "Tab") {
        const focusable = [
          closeButtonRef.current,
          previousButtonRef.current,
          nextButtonRef.current,
        ].filter(Boolean);

        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    const frame = window.requestAnimationFrame(() => {
      closeButtonRef.current?.focus();
    });

    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [activeImageIndex, viewerImages.length]);

  function openViewer(index, event) {
    lastFocusedElementRef.current = event.currentTarget;
    setActiveImageIndex(index);
  }

  function closeViewer() {
    setActiveImageIndex(-1);
  }

  function moveViewer(direction) {
    if (viewerImages.length < 2) return;

    setActiveImageIndex(
      (current) => (current + direction + viewerImages.length) % viewerImages.length,
    );
  }

  function handleTouchStart(event) {
    touchStartXRef.current = event.changedTouches[0]?.clientX ?? null;
  }

  function handleTouchEnd(event) {
    if (touchStartXRef.current === null) return;

    const endX = event.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const distance = endX - touchStartXRef.current;

    if (Math.abs(distance) > 50) {
      moveViewer(distance < 0 ? 1 : -1);
    }

    touchStartXRef.current = null;
  }

  if (state.status === "loading" || state.slug !== slug) {
    return <LoadingState />;
  }

  if (state.status === "not-found") {
    return (
      <ErrorState
        title="Project not found"
        message={state.error || "This project is not available."}
      />
    );
  }

  if (state.status === "error") {
    return (
      <ErrorState
        title="Something went wrong"
        message={state.error || "We could not load this project."}
      />
    );
  }

  if (!project) {
    return <ErrorState title="Project unavailable" message="Please try again later." />;
  }

  const heroImageUrl = thumbnail ? resolveMediaUrl(thumbnail.url) : "";
  const imageCount = orderedImages.length;
  const videoCount = videos.length;
  const technologies = Array.isArray(project.technologies)
    ? project.technologies.filter(Boolean)
    : [];

  return (
    <div className="project-detail">
      <header className="project-detail__header">
        <nav className="project-detail__nav" aria-label="Project navigation">
          <Link to="/#projects" className="project-detail__back-link">
            <FiArrowLeft aria-hidden="true" />
            <span>All projects</span>
          </Link>

          <Link to="/" className="project-detail__wordmark" aria-label="Kwanele Aleisha home">
            Kwanele Aleisha<span>.</span>
          </Link>

          <span className="project-detail__nav-category">
            {project.category || "Project"}
          </span>
        </nav>
      </header>

      <main className="project-detail__main">
        <section className="project-detail__intro" aria-labelledby="project-title">
          <div className="project-detail__intro-copy">
            <div className="project-detail__eyebrow">
              <span className="project-detail__eyebrow-dot" />
              <span>{project.category || "Selected project"}</span>
              {project.featured && <span className="project-detail__featured">Featured</span>}
            </div>

            <h1 id="project-title" className="project-detail__title">
              {project.title}
            </h1>

            {project.summary && (
              <p className="project-detail__summary">{project.summary}</p>
            )}

            <div className="project-detail__actions">
              {project.liveDemoUrl && (
                <a
                  href={project.liveDemoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="project-detail__action project-detail__action--primary"
                >
                  Explore project
                  <FiArrowUpRight aria-hidden="true" />
                </a>
              )}

              {project.githubUrl && (
                <a
                  href={project.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="project-detail__action project-detail__action--secondary"
                >
                  <FiGithub aria-hidden="true" />
                  Source code
                  <FiExternalLink aria-hidden="true" />
                </a>
              )}
            </div>
          </div>

          <div className="project-detail__intro-meta" aria-label="Project media information">
            <div>
              <span className="project-detail__meta-value">
                {String(imageCount).padStart(2, "0")}
              </span>
              <span className="project-detail__meta-label">Images</span>
            </div>
            <div>
              <span className="project-detail__meta-value">
                {String(videoCount).padStart(2, "0")}
              </span>
              <span className="project-detail__meta-label">Videos</span>
            </div>
          </div>
        </section>

        {thumbnail && heroImageUrl ? (
          <section className="project-detail__cover" aria-label="Primary project image">
            <button
              type="button"
              className="project-detail__cover-button"
              onClick={(event) => openViewer(0, event)}
              aria-label={`View primary image for ${project.title}`}
            >
              <img
                className="project-detail__cover-image"
                src={heroImageUrl}
                alt={thumbnail.altText || `${project.title} primary screenshot`}
                fetchPriority="high"
                decoding="async"
              />
              <span className="project-detail__cover-hint">
                View image <FiArrowUpRight aria-hidden="true" />
              </span>
            </button>
            <div className="project-detail__cover-caption">
              <span>01 / Project overview</span>
              <span>Primary visual</span>
            </div>
          </section>
        ) : (
          <section className="project-detail__cover project-detail__cover--empty">
            <div className="project-detail__cover-placeholder">
              <span>{project.category || "Project"}</span>
              <strong>{project.title}</strong>
            </div>
            <div className="project-detail__cover-caption">
              <span>Project overview</span>
              <span>Visual preview unavailable</span>
            </div>
          </section>
        )}

        <section className="project-detail__overview" aria-labelledby="overview-heading">
          <div className="project-detail__section-index">
            <span>01</span>
            <span>The overview</span>
          </div>

          <div className="project-detail__overview-content">
            <h2 id="overview-heading">A closer look at the thinking behind the work.</h2>

            {project.description && (
              <div className="project-detail__description">
                {project.description.split(/\n{2,}/).map((paragraph, index) => (
                  <p key={`${index}-${paragraph.slice(0, 24)}`}>{paragraph}</p>
                ))}
              </div>
            )}

            {(project.purpose || project.significance) && (
              <div className="project-detail__insights">
                {project.purpose && (
                  <article className="project-detail__insight">
                    <span>Purpose</span>
                    <p>{project.purpose}</p>
                  </article>
                )}

                {project.significance && (
                  <article className="project-detail__insight">
                    <span>Significance</span>
                    <p>{project.significance}</p>
                  </article>
                )}
              </div>
            )}
          </div>
        </section>

        {galleryImages.length > 0 && (
          <section className="project-detail__gallery-section" aria-labelledby="gallery-heading">
            <div className="project-detail__section-heading">
              <div>
                <span className="project-detail__section-kicker">02 / Visual details</span>
                <h2 id="gallery-heading">Inside the project.</h2>
                <p>A closer look at the interface, details and experience.</p>
              </div>
              <span className="project-detail__section-count">
                {String(galleryImages.length).padStart(2, "0")} images
              </span>
            </div>

            <div className="project-detail__gallery">
              {galleryImages.map((image, index) => {
                const viewerIndex = thumbnail ? index + 1 : index;

                return (
                  <button
                    type="button"
                    key={image.id}
                    className="project-detail__gallery-item"
                    onClick={(event) => openViewer(viewerIndex, event)}
                    aria-label={`View gallery image ${index + 1} of ${galleryImages.length}`}
                  >
                    <span className="project-detail__gallery-image-wrap">
                      <img
                        src={resolveMediaUrl(image.url)}
                        alt={image.altText || `${project.title} screenshot ${index + 1}`}
                        loading="lazy"
                        decoding="async"
                      />
                    </span>
                    <span className="project-detail__gallery-caption">
                      <span>Image {String(index + 1).padStart(2, "0")}</span>
                      <FiArrowUpRight aria-hidden="true" />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {technologies.length > 0 && (
          <section className="project-detail__technology" aria-labelledby="technology-heading">
            <div className="project-detail__section-index">
              <span>{galleryImages.length > 0 ? "03" : "02"}</span>
              <span>Technology</span>
            </div>

            <div className="project-detail__technology-content">
              <div>
                <span className="project-detail__section-kicker">The toolkit</span>
                <h2 id="technology-heading">Built with the right tools.</h2>
              </div>

              <ul className="project-detail__technology-list">
                {technologies.map((technology) => (
                  <li key={technology}>{technology}</li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {videos.length > 0 && (
          <section className="project-detail__video-section" aria-labelledby="video-heading">
            <div className="project-detail__section-heading">
              <div>
                <span className="project-detail__section-kicker">Demonstrations</span>
                <h2 id="video-heading">See it in action.</h2>
                <p>Watch the project experience in motion.</p>
              </div>
              <span className="project-detail__section-count">
                {String(videos.length).padStart(2, "0")} videos
              </span>
            </div>

            <div className="project-detail__videos">
              {videos.map((video, index) => (
                <article className="project-detail__video-card" key={video.id}>
                  <div className="project-detail__video-wrap">
                    <VideoPlayer video={video} />
                  </div>
                  <div className="project-detail__video-caption">
                    <span>VIDEO {String(index + 1).padStart(2, "0")}</span>
                    <h3>{video.title || "Project demonstration"}</h3>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        <footer className="project-detail__footer">
          <Link to="/#projects" className="project-detail__footer-link">
            <FiArrowLeft aria-hidden="true" />
            Explore more projects
          </Link>
          <span>Kwanele Aleisha · Portfolio</span>
        </footer>
      </main>

      {activeImageIndex >= 0 && viewerImages[activeImageIndex] && (
        <div
          className="project-detail__lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`${project.title} image viewer`}
          onClick={(event) => {
            if (event.target === event.currentTarget) closeViewer();
          }}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <button
            ref={closeButtonRef}
            type="button"
            className="project-detail__lightbox-close"
            onClick={closeViewer}
            aria-label="Close image viewer"
          >
            <FiX aria-hidden="true" />
          </button>

          {viewerImages.length > 1 && (
            <button
              ref={previousButtonRef}
              type="button"
              className="project-detail__lightbox-nav project-detail__lightbox-nav--previous"
              onClick={() => moveViewer(-1)}
              aria-label="Previous image"
            >
              <FiChevronLeft aria-hidden="true" />
            </button>
          )}

          <div className="project-detail__lightbox-stage">
            <img
              src={resolveMediaUrl(viewerImages[activeImageIndex].url)}
              alt={
                viewerImages[activeImageIndex].altText ||
                `${project.title} image ${activeImageIndex + 1}`
              }
            />
            <div className="project-detail__lightbox-info">
              <span>
                {String(activeImageIndex + 1).padStart(2, "0")} /{" "}
                {String(viewerImages.length).padStart(2, "0")}
              </span>
              <span>{viewerImages[activeImageIndex].altText || project.title}</span>
            </div>
          </div>

          {viewerImages.length > 1 && (
            <button
              ref={nextButtonRef}
              type="button"
              className="project-detail__lightbox-nav project-detail__lightbox-nav--next"
              onClick={() => moveViewer(1)}
              aria-label="Next image"
            >
              <FiChevronRight aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
