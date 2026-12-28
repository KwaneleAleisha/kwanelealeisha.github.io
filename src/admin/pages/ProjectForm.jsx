import { useEffect, useState } from "react";
import { FiArrowLeft, FiCheck, FiPlus, FiX } from "react-icons/fi";
import { Link, useNavigate, useParams } from "react-router-dom";
import { mediaApi, projectsApi } from "../api/client";
import { mapProjectPayload } from "../api/project-payload";
import { ErrorState, LoadingState, Notice, PageHeader } from "../components/AdminUI";
import { apiBaseUrl } from "../api/config.js";

const emptyForm = { title: "", summary: "", description: "", purpose: "", significance: "", category: "", technologies: [], githubUrl: "", liveDemoUrl: "", featured: false, displayOrder: 0, slug: "" };
const fields = [
  ["title", "Title", "text", true], ["summary", "Summary", "text", true], ["description", "Description", "textarea", true],
  ["purpose", "Purpose", "textarea", true], ["significance", "Significance", "textarea", true], ["category", "Category", "text", true],
  ["githubUrl", "GitHub URL", "url", false], ["liveDemoUrl", "Live demo URL", "url", false],
];

function toForm(project) { return { title: project.title || "", summary: project.summary || "", description: project.description || "", purpose: project.purpose || "", significance: project.significance || "", category: project.category || "", technologies: [...(project.technologies || [])], githubUrl: project.githubUrl || "", liveDemoUrl: project.liveDemoUrl || "", featured: Boolean(project.featured), displayOrder: project.displayOrder ?? 0, slug: project.slug || "", status: project.status || "draft", deletedAt: project.deletedAt || null, images: project.images || [], videos: project.videos || [] }; }
function errorMessage(error) { return error.details?.length ? `${error.message} ${error.details.map((detail) => `${detail.field || "Field"}: ${detail.message}`).join("; ")}` : error.message; }

export default function ProjectForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const [form, setForm] = useState(emptyForm);
  const [technology, setTechnology] = useState("");
  const [state, setState] = useState({ status: editing ? "loading" : "ready", error: "" });
  const [saving, setSaving] = useState(false);
  const [mediaItems, setMediaItems] = useState([]);
  const [selectedMedia, setSelectedMedia] = useState([]);
  const readOnly = editing && Boolean(form.deletedAt);
  useEffect(() => { let active = true; Promise.all([editing ? projectsApi.get(id) : Promise.resolve(null), mediaApi.list()]).then(([project, media]) => { if (!active) return; if (project) setForm(toForm(project)); setMediaItems(media); setSelectedMedia(media.filter((item) => item.project_id === id).sort((a, b) => a.display_order - b.display_order)); setState({ status: "ready", error: "" }); }).catch((error) => active && setState({ status: "error", error: error.message })); return () => { active = false; }; }, [editing, id]);
  function update(field, value) { setForm((current) => ({ ...current, [field]: value })); }
  function addTechnology(event) { event.preventDefault(); const value = technology.trim(); if (!value || form.technologies.includes(value)) return; update("technologies", [...form.technologies, value]); setTechnology(""); }
  function removeTechnology(value) { update("technologies", form.technologies.filter((item) => item !== value)); }
  async function submit(event) {
    event.preventDefault(); setSaving(true); setState({ status: "ready", error: "" });
    if (readOnly) return;
    const payload = mapProjectPayload(form, editing);
    try { const project = editing ? await projectsApi.update(id, payload) : await projectsApi.create(payload); await Promise.all(mediaItems.filter((item) => item.project_id === project.id && !selectedMedia.some((selected) => selected.id === item.id)).map((item) => mediaApi.associate(item.id, { projectId: null }))); await Promise.all(selectedMedia.map((item, index) => mediaApi.associate(item.id, { projectId: project.id, displayOrder: index, thumbnail: index === 0, altText: item.alt_text || item.original_filename }))); navigate("/admin/projects", { replace: true, state: { notice: `${project.title} saved successfully.` } }); } catch (error) { setState({ status: "ready", error: errorMessage(error) }); } finally { setSaving(false); }
  }
  async function changePublication(publish) {
    setSaving(true); setState({ status: "ready", error: "" });
    try { const project = publish ? await projectsApi.publish(id) : await projectsApi.unpublish(id); setForm(toForm(project)); } catch (error) { setState({ status: "ready", error: errorMessage(error) }); } finally { setSaving(false); }
  }
  async function changeArchive(archive) {
    setSaving(true); setState({ status: "ready", error: "" });
    try { const project = archive ? await projectsApi.archive(id) : await projectsApi.unarchive(id); setForm(toForm(project)); } catch (error) { setState({ status: "ready", error: errorMessage(error) }); } finally { setSaving(false); }
  }
  async function permanentlyDelete() {
    if (!window.confirm("Permanently delete this project and its project-owned media? This cannot be undone.")) return;
    setSaving(true); try { await projectsApi.permanentDelete(id); navigate("/admin/trash", { replace: true, state: { notice: "Project permanently deleted." } }); } catch (error) { setState({ status: "ready", error: errorMessage(error) }); setSaving(false); }
  }
  if (state.status === "loading") return <LoadingState label="Loading project…" />;
  if (state.status === "error") return <ErrorState message={state.error} />;
  return <div>
    <Link to="/admin/projects" className="admin-back-link"><FiArrowLeft /> Back to projects</Link>
    <PageHeader eyebrow={readOnly ? "Deleted project" : editing ? "Edit project" : "New project"} title={editing ? form.title || "Edit project" : "Create a project"} description={readOnly ? "This project is in the trash and is read-only. Restore it from Trash before editing." : editing ? "Update the content without changing its publication status." : "Capture the project clearly before deciding when to publish it."} />
    {state.error && <Notice>{state.error}</Notice>}
    <form className="admin-form admin-panel" onSubmit={submit}>
      <div className="admin-form-grid">{fields.map(([name, label, type, required]) => <label className={type === "textarea" ? "admin-field admin-field--wide" : "admin-field"} key={name}><span>{label}{required && <b> *</b>}</span>{type === "textarea" ? <textarea disabled={readOnly} required={required} rows={name === "description" ? 5 : 3} value={form[name]} onChange={(event) => update(name, event.target.value)} /> : <input disabled={readOnly} required={required} type={type} value={form[name]} onChange={(event) => update(name, event.target.value)} />}</label>)}</div>
      {editing && <label className="admin-field"><span>Slug</span><input disabled={readOnly} value={form.slug} onChange={(event) => update("slug", event.target.value)} /><small>Changing the slug changes the public URL.</small></label>}
      <div className="admin-field admin-field--wide"><span>Technologies *</span><div className="admin-tag-input"><input disabled={readOnly} value={technology} onChange={(event) => setTechnology(event.target.value)} placeholder="Add a technology" onKeyDown={(event) => { if (event.key === "Enter") addTechnology(event); }} /><button disabled={readOnly} type="button" className="admin-button admin-button--secondary" onClick={addTechnology}><FiPlus /> Add</button></div><div className="admin-tags">{form.technologies.map((item) => <span key={item}>{item}{!readOnly && <button type="button" onClick={() => removeTechnology(item)} aria-label={`Remove ${item}`}><FiX /></button>}</span>)}</div></div>
      <div className="admin-form-row"><label className="admin-field admin-field--compact"><span>Display order</span><input disabled={readOnly} type="number" min="0" step="1" value={form.displayOrder} onChange={(event) => update("displayOrder", event.target.value)} /></label><label className="admin-checkbox"><input disabled={readOnly} type="checkbox" checked={form.featured} onChange={(event) => update("featured", event.target.checked)} /><span><strong>Featured project</strong><small>Highlight this project in public ordering.</small></span></label></div>
      <section className="admin-panel admin-media-note"><h2>Project media</h2><p>Select existing uploaded media. The first selected image becomes the featured image; ordering follows the selection order.</p><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{mediaItems.map((item) => { const selected = selectedMedia.some((current) => current.id === item.id); return <button type="button" key={item.id} disabled={readOnly} className={`admin-panel ${selected ? "admin-nav-link--active" : ""}`} onClick={() => setSelectedMedia((current) => selected ? current.filter((value) => value.id !== item.id) : [...current, item])}>{item.media_type === "image" ? <img src={`${apiBaseUrl.replace(/\/api\/v1$/, "")}/api/v1/media/${item.id}`} alt="" className="h-24 w-full object-cover" /> : <span>Video</span>}<small>{item.original_filename}</small>{selected && <strong> Selected #{selectedMedia.findIndex((value) => value.id === item.id) + 1}</strong>}</button>; })}</div></section>
      <div className="admin-form-actions"><Link to="/admin/projects" className="admin-button admin-button--secondary">Back to projects</Link>{readOnly && <><button type="button" className="admin-button admin-button--secondary" disabled={saving} onClick={() => projectsApi.restore(id).then((project) => { setForm(toForm(project)); setState({ status: "ready", error: "Project restored from trash." }); }).catch((error) => setState({ status: "ready", error: errorMessage(error) }))}>Restore from trash</button><button type="button" className="admin-button admin-button--secondary" disabled={saving} onClick={permanentlyDelete}>Permanently delete</button></>}{editing && !readOnly && (form.status === "published" ? <button type="button" className="admin-button admin-button--secondary" disabled={saving} onClick={() => changePublication(false)}>Unpublish</button> : form.status === "archived" ? <button type="button" className="admin-button admin-button--secondary" disabled={saving} onClick={() => changeArchive(false)}>Restore archive</button> : <><button type="button" className="admin-button admin-button--secondary" disabled={saving} onClick={() => changePublication(true)}>Publish</button><button type="button" className="admin-button admin-button--secondary" disabled={saving} onClick={() => changeArchive(true)}>Archive</button></>)}{!readOnly && <button type="submit" className="admin-button admin-button--primary" disabled={saving || form.technologies.length === 0}>{saving ? "Saving…" : <><FiCheck /> {editing ? "Save changes" : "Create draft"}</>}</button>}</div>
    </form>
    {editing && (form.images || form.videos) && <section className="admin-panel admin-media-note"><h2>Linked media</h2><p>Existing media references are preserved. Media upload, replacement and reordering are managed separately.</p><div>{(form.images || []).length} image{(form.images || []).length === 1 ? "" : "s"} · {(form.videos || []).length} video{(form.videos || []).length === 1 ? "" : "s"}</div></section>}
  </div>;
}
