import { useEffect, useRef, useState } from "react";
import { FiArrowDown, FiArrowLeft, FiArrowUp, FiCheck, FiImage, FiLink, FiPlus, FiTrash2, FiX } from "react-icons/fi";
import { Link, useNavigate, useParams } from "react-router-dom";
import { mediaApi, projectsApi } from "../api/client";
import { mapProjectPayload } from "../api/project-payload";
import { ErrorState, LoadingState, Notice, PageHeader } from "../components/AdminUI";
import { apiBaseUrl } from "../api/config.js";

const emptyForm = { title: "", summary: "", description: "", purpose: "", significance: "", category: "", technologies: [], githubUrl: "", liveDemoUrl: "", featured: false, displayOrder: 0, slug: "", videoLinks: [], images: [], videos: [], thumbnail: null };
const fields = [
  ["title", "Title", "text", true], ["summary", "Summary", "text", true], ["description", "Description", "textarea", true],
  ["purpose", "Purpose", "textarea", true], ["significance", "Significance", "textarea", true], ["category", "Category", "text", true],
  ["githubUrl", "GitHub URL", "url", false], ["liveDemoUrl", "Live demo URL", "url", false],
];

function toForm(project) {
  return {
    title: project.title || "", summary: project.summary || "", description: project.description || "", purpose: project.purpose || "", significance: project.significance || "", category: project.category || "",
    technologies: [...(project.technologies || [])], githubUrl: project.githubUrl || "", liveDemoUrl: project.liveDemoUrl || "", featured: Boolean(project.featured), displayOrder: project.displayOrder ?? 0, slug: project.slug || "",
    status: project.status || "draft", deletedAt: project.deletedAt || null, images: project.images || [], videos: project.videos || [],
    videoLinks: (project.videos || []).filter((video) => video.url).map((video) => ({ url: video.url, title: video.title || "" })), thumbnail: project.thumbnail || null,
  };
}

function errorMessage(error) { return error.details?.length ? `${error.message} ${error.details.map((detail) => `${detail.field || "Field"}: ${detail.message}`).join("; ")}` : error.message; }
function mediaUrl(id) { return `${apiBaseUrl.replace(/\/api\/v1$/, "")}/api/v1/media/${id}`; }
function isVideoUrl(value) { try { const url = new URL(value); const host = url.hostname.toLowerCase().replace(/^www\./, ""); return url.protocol === "https:" && (host === "youtu.be" || host === "youtube.com" || host === "m.youtube.com" || host === "vimeo.com"); } catch { return false; } }

export default function ProjectForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const [form, setForm] = useState(emptyForm);
  const [technology, setTechnology] = useState("");
  const [videoDraft, setVideoDraft] = useState({ url: "", title: "" });
  const [state, setState] = useState({ status: editing ? "loading" : "ready", error: "" });
  const [saving, setSaving] = useState(false);
  const [mediaItems, setMediaItems] = useState([]);
  const [galleryItems, setGalleryItems] = useState([]);
  const [thumbnailId, setThumbnailId] = useState("");
  const previewUrls = useRef(new Set());
  const readOnly = editing && Boolean(form.deletedAt);

  useEffect(() => {
    let active = true;
    Promise.all([editing ? projectsApi.get(id) : Promise.resolve(null), mediaApi.list()]).then(([project, media]) => {
      if (!active) return;
      if (project) setForm(toForm(project));
      setMediaItems(media);
      const currentImages = media.filter((item) => item.project_id === id && item.media_type === "image").sort((a, b) => a.display_order - b.display_order);
      setGalleryItems(currentImages);
      setThumbnailId(currentImages.find((item) => item.is_thumbnail)?.id || project?.thumbnail?.id || "");
      setState({ status: "ready", error: "" });
    }).catch((error) => active && setState({ status: "error", error: error.message }));
    return () => { active = false; };
  }, [editing, id]);

  useEffect(() => () => { previewUrls.current.forEach((url) => URL.revokeObjectURL(url)); }, []);
  function update(field, value) { setForm((current) => ({ ...current, [field]: value })); }
  function addTechnology(event) { event.preventDefault(); const value = technology.trim(); if (!value || form.technologies.includes(value)) return; update("technologies", [...form.technologies, value]); setTechnology(""); }
  function removeTechnology(value) { update("technologies", form.technologies.filter((item) => item !== value)); }
  function addVideo(event) {
    event.preventDefault();
    if (!isVideoUrl(videoDraft.url)) { setState({ status: "ready", error: "Add a valid HTTPS YouTube or Vimeo link." }); return; }
    update("videoLinks", [...form.videoLinks, { url: videoDraft.url.trim(), title: videoDraft.title.trim() }]);
    setVideoDraft({ url: "", title: "" });
    setState({ status: "ready", error: "" });
  }
  function removeVideo(index) { update("videoLinks", form.videoLinks.filter((_, itemIndex) => itemIndex !== index)); }
  function moveVideo(index, direction) { const next = [...form.videoLinks]; const target = index + direction; if (target < 0 || target >= next.length) return; [next[index], next[target]] = [next[target], next[index]]; update("videoLinks", next); }
  function removeGalleryItem(item) { if (item.pending) { URL.revokeObjectURL(item.preview); previewUrls.current.delete(item.preview); } setGalleryItems((current) => current.filter((value) => value.id !== item.id)); if (thumbnailId === item.id) setThumbnailId(""); }
  function moveGalleryItem(index, direction) { const next = [...galleryItems]; const target = index + direction; if (target < 0 || target >= next.length) return; [next[index], next[target]] = [next[target], next[index]]; setGalleryItems(next); }
  function updateGalleryAltText(id, altText) { setGalleryItems((current) => current.map((item) => item.id === id ? { ...item, alt_text: altText } : item)); }
  function addImageFiles(event) {
    const files = [...event.target.files];
    const invalid = files.find((file) => !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type) || file.size <= 0 || file.size > 25 * 1024 * 1024);
    if (invalid) { setState({ status: "ready", error: "Images must be JPEG, PNG, WebP, or GIF files up to 25 MB." }); event.target.value = ""; return; }
    const pending = files.map((file) => { const preview = URL.createObjectURL(file); previewUrls.current.add(preview); return { id: `pending-${crypto.randomUUID()}`, pending: true, file, preview, original_filename: file.name, alt_text: "", media_type: "image", display_order: galleryItems.length, is_thumbnail: 0 }; });
    setGalleryItems((current) => [...current, ...pending]);
    setState({ status: "ready", error: "" });
    event.target.value = "";
  }
  async function persistMedia(projectId) {
    const pending = galleryItems.filter((item) => item.pending);
    let uploaded = [];
    if (pending.length > 0) { const uploadForm = new FormData(); pending.forEach((item) => uploadForm.append("file", item.file)); uploaded = await mediaApi.upload(uploadForm); if (uploaded.length !== pending.length) throw new Error("Some images could not be uploaded."); }
    const uploadedByPendingId = new Map(pending.map((item, index) => [item.id, uploaded[index]]));
    const resolved = galleryItems.map((item) => item.pending ? uploadedByPendingId.get(item.id) : item).filter(Boolean);
    const previous = mediaItems.filter((item) => item.project_id === projectId && item.media_type === "image");
    const retainedIds = new Set(resolved.map((item) => item.id));
    await Promise.all(previous.filter((item) => !retainedIds.has(item.id)).map((item) => mediaApi.associate(item.id, { projectId: null })));
    const resolvedThumbnailId = thumbnailId.startsWith("pending-") ? uploadedByPendingId.get(thumbnailId)?.id : thumbnailId;
    await Promise.all(resolved.map((item, index) => mediaApi.associate(item.id, { projectId: projectId, displayOrder: index, thumbnail: item.id === resolvedThumbnailId, altText: item.alt_text || item.original_filename })));
  }
  async function submit(event) {
    event.preventDefault(); if (readOnly || saving) return; setSaving(true); setState({ status: "ready", error: "" });
    try { const project = editing ? await projectsApi.update(id, mapProjectPayload(form, true)) : await projectsApi.create(mapProjectPayload(form, false)); await persistMedia(project.id); navigate("/admin/projects", { replace: true, state: { notice: `${project.title} saved successfully.` } }); }
    catch (error) { setState({ status: "ready", error: errorMessage(error) }); } finally { setSaving(false); }
  }
  async function changePublication(publish) { setSaving(true); setState({ status: "ready", error: "" }); try { const project = publish ? await projectsApi.publish(id) : await projectsApi.unpublish(id); setForm(toForm(project)); } catch (error) { setState({ status: "ready", error: errorMessage(error) }); } finally { setSaving(false); } }
  async function changeArchive(archive) { setSaving(true); setState({ status: "ready", error: "" }); try { const project = archive ? await projectsApi.archive(id) : await projectsApi.unarchive(id); setForm(toForm(project)); } catch (error) { setState({ status: "ready", error: errorMessage(error) }); } finally { setSaving(false); } }
  async function permanentlyDelete() { if (!window.confirm("Permanently delete this project and its project-owned media? This cannot be undone.")) return; setSaving(true); try { await projectsApi.permanentDelete(id); navigate("/admin/trash", { replace: true, state: { notice: "Project permanently deleted." } }); } catch (error) { setState({ status: "ready", error: errorMessage(error) }); setSaving(false); } }
  if (state.status === "loading") return <LoadingState label="Loading project…" />;
  if (state.status === "error") return <ErrorState message={state.error} />;
  return <div>
    <Link to="/admin/projects" className="admin-back-link"><FiArrowLeft /> Back to projects</Link>
    <PageHeader eyebrow={readOnly ? "Deleted project" : editing ? "Edit project" : "New project"} title={editing ? form.title || "Edit project" : "Create a project"} description={readOnly ? "This project is in the trash and is read-only. Restore it from Trash before editing." : "Information, images, and video demonstrations belong to one project."} />
    {state.error && <Notice>{state.error}</Notice>}
    <form className="admin-form admin-panel" onSubmit={submit}>
      <section><h2 className="admin-section-heading">Project information</h2><div className="admin-form-grid">{fields.map(([name, label, type, required]) => <label className={type === "textarea" ? "admin-field admin-field--wide" : "admin-field"} key={name}><span>{label}{required && <b> *</b>}</span>{type === "textarea" ? <textarea disabled={readOnly} required={required} rows={name === "description" ? 5 : 3} value={form[name]} onChange={(event) => update(name, event.target.value)} /> : <input disabled={readOnly} required={required} type={type} value={form[name]} onChange={(event) => update(name, event.target.value)} />}</label>)}</div>{editing && <label className="admin-field"><span>Slug</span><input disabled={readOnly} value={form.slug} onChange={(event) => update("slug", event.target.value)} /><small>Changing the slug changes the public URL.</small></label>}<div className="admin-field admin-field--wide"><span>Technologies *</span><div className="admin-tag-input"><input disabled={readOnly} value={technology} onChange={(event) => setTechnology(event.target.value)} placeholder="Add a technology" onKeyDown={(event) => { if (event.key === "Enter") addTechnology(event); }} /><button disabled={readOnly} type="button" className="admin-button admin-button--secondary" onClick={addTechnology}><FiPlus /> Add</button></div><div className="admin-tags">{form.technologies.map((item) => <span key={item}>{item}{!readOnly && <button type="button" onClick={() => removeTechnology(item)} aria-label={`Remove ${item}`}><FiX /></button>}</span>)}</div></div></section>
      <section className="admin-form-section"><h2 className="admin-section-heading"><FiImage /> Project images</h2><p className="admin-section-copy">Choose one primary thumbnail and arrange any number of gallery images. Nothing is made primary automatically.</p><div className="admin-media-toolbar"><label className="admin-button admin-button--secondary"><FiPlus /> Add images<input disabled={readOnly} type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={addImageFiles} /></label><span>{galleryItems.length} image{galleryItems.length === 1 ? "" : "s"} selected</span></div>{galleryItems.length === 0 ? <div className="admin-media-empty">No project images yet. Add a thumbnail or gallery images from your device.</div> : <div className="admin-media-grid">{galleryItems.map((item, index) => <article className={`admin-media-card ${thumbnailId === item.id ? "admin-media-card--featured" : ""}`} key={item.id}><img src={item.pending ? item.preview : mediaUrl(item.id)} alt={item.alt_text || item.original_filename} /><div className="admin-media-card-body"><strong>{thumbnailId === item.id ? "Primary thumbnail" : item.original_filename}</strong><div className="admin-row-actions"><button type="button" className="admin-icon-button" disabled={readOnly || index === 0} onClick={() => moveGalleryItem(index, -1)} aria-label="Move image earlier"><FiArrowUp /></button><button type="button" className="admin-icon-button" disabled={readOnly || index === galleryItems.length - 1} onClick={() => moveGalleryItem(index, 1)} aria-label="Move image later"><FiArrowDown /></button><button type="button" className="admin-button admin-button--secondary" disabled={readOnly} onClick={() => setThumbnailId(item.id)}>{thumbnailId === item.id ? "Primary" : "Set thumbnail"}</button><button type="button" className="admin-icon-button admin-icon-button--danger" disabled={readOnly} onClick={() => removeGalleryItem(item)} aria-label="Remove image"><FiTrash2 /></button></div></div></article>)}</div>}{form.images.length > 0 && <p className="admin-section-copy">This project also has {form.images.length} legacy image{form.images.length === 1 ? "" : "s"} already stored. They remain preserved.</p>}</section>
      <section className="admin-form-section"><h2 className="admin-section-heading"><FiLink /> Video links</h2><p className="admin-section-copy">Add YouTube or Vimeo links. Videos are embedded with provider-safe URLs; video files are not required.</p><div className="admin-form-grid"><label className="admin-field"><span>Video URL</span><input disabled={readOnly} type="url" value={videoDraft.url} onChange={(event) => setVideoDraft((current) => ({ ...current, url: event.target.value }))} placeholder="https://youtu.be/..." /></label><label className="admin-field"><span>Title</span><input disabled={readOnly} value={videoDraft.title} onChange={(event) => setVideoDraft((current) => ({ ...current, title: event.target.value }))} placeholder="Project walkthrough" /></label></div><button type="button" disabled={readOnly} className="admin-button admin-button--secondary" onClick={addVideo}><FiPlus /> Add video link</button>{form.videoLinks.length > 0 && <div className="admin-video-list">{form.videoLinks.map((video, index) => <div className="admin-video-row" key={`${video.url}-${index}`}><div><strong>{video.title || "Untitled video"}</strong><small>{video.url}</small></div><div className="admin-row-actions"><button type="button" className="admin-icon-button" disabled={readOnly || index === 0} onClick={() => moveVideo(index, -1)} aria-label="Move video earlier"><FiArrowUp /></button><button type="button" className="admin-icon-button" disabled={readOnly || index === form.videoLinks.length - 1} onClick={() => moveVideo(index, 1)} aria-label="Move video later"><FiArrowDown /></button><button type="button" className="admin-icon-button admin-icon-button--danger" disabled={readOnly} onClick={() => removeVideo(index)} aria-label="Remove video link"><FiTrash2 /></button></div></div>)}</div>}{form.videos.filter((video) => !video.url).length > 0 && <p className="admin-section-copy">Legacy embedded videos remain preserved and publicly compatible.</p>}</section>
      <section className="admin-form-section"><h2 className="admin-section-heading">Publishing settings</h2><div className="admin-form-row"><label className="admin-field admin-field--compact"><span>Display order</span><input disabled={readOnly} type="number" min="0" step="1" value={form.displayOrder} onChange={(event) => update("displayOrder", event.target.value)} /></label><label className="admin-checkbox"><input disabled={readOnly} type="checkbox" checked={form.featured} onChange={(event) => update("featured", event.target.checked)} /><span><strong>Featured project</strong><small>Highlight this project in public ordering.</small></span></label></div></section>
      <div className="admin-form-actions"><Link to="/admin/projects" className="admin-button admin-button--secondary">Back to projects</Link>{readOnly && <><button type="button" className="admin-button admin-button--secondary" disabled={saving} onClick={() => projectsApi.restore(id).then((project) => { setForm(toForm(project)); setState({ status: "ready", error: "Project restored from trash." }); }).catch((error) => setState({ status: "ready", error: errorMessage(error) }))}>Restore from trash</button><button type="button" className="admin-button admin-button--secondary" disabled={saving} onClick={permanentlyDelete}>Permanently delete</button></>}{editing && !readOnly && (form.status === "published" ? <button type="button" className="admin-button admin-button--secondary" disabled={saving} onClick={() => changePublication(false)}>Unpublish</button> : form.status === "archived" ? <button type="button" className="admin-button admin-button--secondary" disabled={saving} onClick={() => changeArchive(false)}>Restore archive</button> : <><button type="button" className="admin-button admin-button--secondary" disabled={saving} onClick={() => changePublication(true)}>Publish</button><button type="button" className="admin-button admin-button--secondary" disabled={saving} onClick={() => changeArchive(true)}>Archive</button></>)}{!readOnly && <button type="submit" className="admin-button admin-button--primary" disabled={saving || form.technologies.length === 0}>{saving ? "Saving…" : <><FiCheck /> {editing ? "Save changes" : "Create draft"}</>}</button>}</div>
    </form>
    {form.images.length > 0 && <section className="admin-panel admin-media-note"><h2>Existing project gallery</h2><p>These legacy images remain attached and are preserved during edits.</p><div className="admin-media-grid">{form.images.map((image) => <article className={`admin-media-card ${image.isThumbnail ? "admin-media-card--featured" : ""}`} key={image.id}><img src={`${apiBaseUrl.replace(/\/api\/v1$/, "")}${image.url}`} alt={image.altText || form.title} /><div className="admin-media-card-body"><strong>{image.isThumbnail ? "Primary thumbnail" : "Gallery image"}</strong></div></article>)}</div></section>}
    {galleryItems.length > 0 && <section className="admin-panel admin-media-note"><h2>Image accessibility</h2><div className="admin-form-grid">{galleryItems.map((item) => <label className="admin-field" key={`alt-${item.id}`}><span>Alt text — {item.original_filename}</span><input disabled={readOnly} value={item.alt_text || ""} onChange={(event) => updateGalleryAltText(item.id, event.target.value)} placeholder="Describe this image" /></label>)}</div></section>}
  </div>;
}
