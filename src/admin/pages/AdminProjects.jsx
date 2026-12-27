import { useCallback, useEffect, useState } from "react";
import { FiEdit3, FiEye, FiPlus, FiSearch, FiTrash2 } from "react-icons/fi";
import { Link, useLocation } from "react-router-dom";
import { projectsApi } from "../api/client";
import { ConfirmButton, EmptyState, ErrorState, LoadingState, Notice, PageHeader, StatusBadge } from "../components/AdminUI";

const initialFilters = { search: "", status: "", featured: "", category: "", sort: "createdAt", order: "desc", limit: 10, offset: 0 };

export default function AdminProjects({ trash = false }) {
  const [filters, setFilters] = useState({ ...initialFilters });
  const [draftSearch, setDraftSearch] = useState("");
  const [state, setState] = useState({ status: "loading", data: null, error: "" });
  const location = useLocation();
  const [notice, setNotice] = useState(() => location.state?.notice || "");
  const [pendingId, setPendingId] = useState("");
  const load = useCallback(() => {
    setState((current) => ({ ...current, status: "loading", error: "" }));
    projectsApi.list({ ...filters, deleted: trash ? "true" : "false" }).then((data) => setState({ status: "ready", data, error: "" })).catch((error) => setState({ status: "error", data: null, error: error.message }));
  }, [filters, trash]);
  useEffect(() => {
    let active = true;
    projectsApi.list({ ...filters, deleted: trash ? "true" : "false" }).then((data) => active && setState({ status: "ready", data, error: "" })).catch((error) => active && setState({ status: "error", data: null, error: error.message }));
    return () => { active = false; };
  }, [filters, trash]);
  function updateFilter(key, value) { setFilters((current) => ({ ...current, [key]: value, offset: 0 })); }
  function submitSearch(event) { event.preventDefault(); updateFilter("search", draftSearch.trim()); }
  async function deleteProject(id) { if (pendingId) return; setPendingId(id); try { await projectsApi.remove(id); setNotice("Project moved to trash."); load(); } catch (error) { setNotice(error.message); } finally { setPendingId(""); } }
  async function restoreProject(id) { if (pendingId) return; setPendingId(id); try { await projectsApi.restore(id); setNotice("Project restored."); load(); } catch (error) { setNotice(error.message); } finally { setPendingId(""); } }
  const items = state.data?.items || [];
  const pagination = state.data?.pagination;
  const categories = [...new Set(items.map((item) => item.category).filter(Boolean))];
  return <div>
    <PageHeader eyebrow={trash ? "Recovery" : "Content"} title={trash ? "Trash" : "Projects"} description={trash ? "Review soft-deleted projects and restore them without losing their media." : "Create, refine, publish and organise the work in the portfolio."} action={!trash && <Link to="/admin/projects/new" className="admin-button admin-button--primary"><FiPlus /> New project</Link>} />
    {notice && <Notice tone={notice.includes(".") && !notice.toLowerCase().includes("error") ? "success" : "error"}>{notice}</Notice>}
    <section className="admin-panel admin-toolbar"><form className="admin-search" onSubmit={submitSearch}><FiSearch /><input value={draftSearch} onChange={(event) => setDraftSearch(event.target.value)} placeholder="Search projects…" aria-label="Search projects" /><button className="admin-button admin-button--secondary" type="submit">Search</button></form><div className="admin-filter-row"><label><span>Status</span><select value={filters.status} onChange={(event) => updateFilter("status", event.target.value)}><option value="">All statuses</option><option value="draft">Draft</option><option value="published">Published</option></select></label><label><span>Featured</span><select value={filters.featured} onChange={(event) => updateFilter("featured", event.target.value)}><option value="">All</option><option value="true">Featured</option><option value="false">Standard</option></select></label><label><span>Sort</span><select value={filters.sort} onChange={(event) => updateFilter("sort", event.target.value)}><option value="createdAt">Created</option><option value="displayOrder">Display order</option><option value="title">Title</option><option value="featured">Featured</option></select></label><label><span>Order</span><select value={filters.order} onChange={(event) => updateFilter("order", event.target.value)}><option value="desc">Descending</option><option value="asc">Ascending</option></select></label>{categories.length > 0 && <label><span>Category</span><select value={filters.category} onChange={(event) => updateFilter("category", event.target.value)}><option value="">All categories</option>{categories.map((category) => <option key={category} value={category}>{category}</option>)}</select></label>}</div></section>
    {state.status === "loading" ? <LoadingState label="Loading projects…" /> : state.status === "error" ? <ErrorState message={state.error} onRetry={load} /> : items.length === 0 ? <EmptyState title={trash ? "Trash is empty" : "No projects found"} description={trash ? "Deleted projects will appear here for recovery." : "Try adjusting your filters or create a new project."} action={!trash && <Link to="/admin/projects/new" className="admin-button admin-button--primary"><FiPlus /> Create project</Link>} /> : <><div className="admin-table-wrap admin-panel"><table className="admin-table"><thead><tr><th>Project</th><th>Category</th><th>Status</th><th>Featured</th><th>Updated</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{items.map((project) => <tr key={project.id}><td><div className="admin-project-cell"><strong>{project.title}</strong><span>{project.slug}</span></div></td><td>{project.category || "—"}</td><td><StatusBadge status={project.status} /></td><td>{project.featured ? "Yes" : "No"}</td><td>{new Date(project.updatedAt).toLocaleDateString()}</td><td><div className="admin-row-actions"><Link to={`/admin/projects/${project.id}/edit`} className="admin-icon-button" aria-label={`${trash ? "View" : "Edit"} ${project.title}`}><>{trash ? <FiEye /> : <FiEdit3 />}</></Link>{trash ? <button type="button" className="admin-icon-button admin-icon-button--success" disabled={pendingId !== ""} onClick={() => restoreProject(project.id)} aria-label={`Restore ${project.title}`}>{pendingId === project.id ? "…" : <FiEye />}</button> : <ConfirmButton disabled={pendingId !== ""} onConfirm={() => deleteProject(project.id)} aria-label={`Move ${project.title} to trash`}><FiTrash2 /></ConfirmButton>}</div></td></tr>)}</tbody></table></div><div className="admin-pagination"><span>{items.length} project{items.length === 1 ? "" : "s"} shown</span><div><button type="button" className="admin-button admin-button--secondary" disabled={!pagination || pagination.offset === 0} onClick={() => setFilters((current) => ({ ...current, offset: Math.max(0, current.offset - current.limit) }))}>Previous</button><button type="button" className="admin-button admin-button--secondary" disabled={!pagination?.hasMore} onClick={() => setFilters((current) => ({ ...current, offset: current.offset + current.limit }))}>Next</button></div></div></>}
  </div>;
}
