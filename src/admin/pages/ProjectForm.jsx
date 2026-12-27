import { useEffect, useState } from "react";
import { FiArrowLeft, FiCheck, FiPlus, FiX } from "react-icons/fi";
import { Link, useNavigate, useParams } from "react-router-dom";
import { projectsApi } from "../api/client";
import { ErrorState, LoadingState, Notice, PageHeader } from "../components/AdminUI";

const emptyForm = { title: "", summary: "", description: "", purpose: "", significance: "", category: "", technologies: [], githubUrl: "", liveDemoUrl: "", featured: false, displayOrder: 0, slug: "" };
const fields = [
  ["title", "Title", "text", true], ["summary", "Summary", "text", true], ["description", "Description", "textarea", true],
  ["purpose", "Purpose", "textarea", true], ["significance", "Significance", "textarea", true], ["category", "Category", "text", true],
  ["githubUrl", "GitHub URL", "url", false], ["liveDemoUrl", "Live demo URL", "url", false],
];

function toForm(project) { return { title: project.title || "", summary: project.summary || "", description: project.description || "", purpose: project.purpose || "", significance: project.significance || "", category: project.category || "", technologies: [...(project.technologies || [])], githubUrl: project.githubUrl || "", liveDemoUrl: project.liveDemoUrl || "", featured: Boolean(project.featured), displayOrder: project.displayOrder ?? 0, slug: project.slug || "", status: project.status || "draft", deletedAt: project.deletedAt || null, images: project.images || [], videos: project.videos || [] }; }

export default function ProjectForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const [form, setForm] = useState(emptyForm);
  const [technology, setTechnology] = useState("");
  const [state, setState] = useState({ status: editing ? "loading" : "ready", error: "" });
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (!editing) return undefined; let active = true; projectsApi.get(id).then((project) => active && setForm(toForm(project))).catch((error) => active && setState({ status: "error", error: error.message })); return () => { active = false; }; }, [editing, id]);
  function update(field, value) { setForm((current) => ({ ...current, [field]: value })); }
  function addTechnology(event) { event.preventDefault(); const value = technology.trim(); if (!value || form.technologies.includes(value)) return; update("technologies", [...form.technologies, value]); setTechnology(""); }
  function removeTechnology(value) { update("technologies", form.technologies.filter((item) => item !== value)); }
  async function submit(event) {
    event.preventDefault(); setSaving(true); setState({ status: "ready", error: "" });
    const payload = { ...form, displayOrder: Number(form.displayOrder), technologies: form.technologies, githubUrl: form.githubUrl || null, liveDemoUrl: form.liveDemoUrl || null };
    if (!editing) delete payload.slug;
    try { const project = editing ? await projectsApi.update(id, payload) : await projectsApi.create(payload); navigate(`/admin/projects/${project.id}/edit`, { replace: true, state: { saved: true } }); } catch (error) { setState({ status: "ready", error: error.message }); } finally { setSaving(false); }
  }
  async function changePublication(publish) {
    setSaving(true); setState({ status: "ready", error: "" });
    try { const project = publish ? await projectsApi.publish(id) : await projectsApi.unpublish(id); setForm(toForm(project)); } catch (error) { setState({ status: "ready", error: error.message }); } finally { setSaving(false); }
  }
  if (state.status === "loading") return <LoadingState label="Loading project…" />;
  if (state.status === "error") return <ErrorState message={state.error} />;
  return <div>
    <Link to="/admin/projects" className="admin-back-link"><FiArrowLeft /> Back to projects</Link>
    <PageHeader eyebrow={editing ? "Edit project" : "New project"} title={editing ? form.title || "Edit project" : "Create a project"} description={editing ? "Update the content without changing its publication status." : "Capture the project clearly before deciding when to publish it."} />
    {state.error && <Notice>{state.error}</Notice>}
    <form className="admin-form admin-panel" onSubmit={submit}>
      <div className="admin-form-grid">{fields.map(([name, label, type, required]) => <label className={type === "textarea" ? "admin-field admin-field--wide" : "admin-field"} key={name}><span>{label}{required && <b> *</b>}</span>{type === "textarea" ? <textarea required={required} rows={name === "description" ? 5 : 3} value={form[name]} onChange={(event) => update(name, event.target.value)} /> : <input required={required} type={type} value={form[name]} onChange={(event) => update(name, event.target.value)} />}</label>)}</div>
      {editing && <label className="admin-field"><span>Slug</span><input value={form.slug} onChange={(event) => update("slug", event.target.value)} /><small>Changing the slug changes the public URL.</small></label>}
      <div className="admin-field admin-field--wide"><span>Technologies *</span><div className="admin-tag-input"><input value={technology} onChange={(event) => setTechnology(event.target.value)} placeholder="Add a technology" onKeyDown={(event) => { if (event.key === "Enter") addTechnology(event); }} /><button type="button" className="admin-button admin-button--secondary" onClick={addTechnology}><FiPlus /> Add</button></div><div className="admin-tags">{form.technologies.map((item) => <span key={item}>{item}<button type="button" onClick={() => removeTechnology(item)} aria-label={`Remove ${item}`}><FiX /></button></span>)}</div></div>
      <div className="admin-form-row"><label className="admin-field admin-field--compact"><span>Display order</span><input type="number" min="0" step="1" value={form.displayOrder} onChange={(event) => update("displayOrder", event.target.value)} /></label><label className="admin-checkbox"><input type="checkbox" checked={form.featured} onChange={(event) => update("featured", event.target.checked)} /><span><strong>Featured project</strong><small>Highlight this project in public ordering.</small></span></label></div>
      <div className="admin-form-actions"><Link to="/admin/projects" className="admin-button admin-button--secondary">Cancel</Link>{editing && !form.deletedAt && (form.status === "published" ? <button type="button" className="admin-button admin-button--secondary" disabled={saving} onClick={() => changePublication(false)}>Unpublish</button> : <button type="button" className="admin-button admin-button--secondary" disabled={saving} onClick={() => changePublication(true)}>Publish</button>)}<button type="submit" className="admin-button admin-button--primary" disabled={saving || form.technologies.length === 0}>{saving ? "Saving…" : <><FiCheck /> {editing ? "Save changes" : "Create draft"}</>}</button></div>
    </form>
    {editing && (form.images || form.videos) && <section className="admin-panel admin-media-note"><h2>Linked media</h2><p>Existing media references are preserved. Media upload, replacement and reordering are managed separately.</p><div>{(form.images || []).length} image{(form.images || []).length === 1 ? "" : "s"} · {(form.videos || []).length} video{(form.videos || []).length === 1 ? "" : "s"}</div></section>}
  </div>;
}
