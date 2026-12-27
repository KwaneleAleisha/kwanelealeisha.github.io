import { FiAlertCircle, FiCheckCircle, FiLoader } from "react-icons/fi";

export function PageHeader({ eyebrow, title, description, action }) {
  return <div className="admin-page-header"><div><p className="admin-eyebrow">{eyebrow}</p><h1>{title}</h1>{description && <p className="admin-page-description">{description}</p>}</div>{action}</div>;
}

export function LoadingState({ label = "Loading…" }) { return <div className="admin-panel admin-state"><FiLoader className="admin-spinner" /><span>{label}</span></div>; }
export function EmptyState({ title, description, action }) { return <div className="admin-panel admin-state"><div className="admin-empty-icon"><FiFolderIcon /></div><h2>{title}</h2><p>{description}</p>{action}</div>; }
function FiFolderIcon() { return <span aria-hidden="true">✦</span>; }
export function ErrorState({ message, onRetry }) { return <div className="admin-panel admin-state admin-state--error"><FiAlertCircle /><h2>Something went wrong</h2><p>{message}</p>{onRetry && <button type="button" className="admin-button admin-button--secondary" onClick={onRetry}>Try again</button>}</div>; }
export function Notice({ children, tone = "error" }) { return <div className={`admin-notice admin-notice--${tone}`} role={tone === "error" ? "alert" : "status"}>{tone === "success" ? <FiCheckCircle /> : <FiAlertCircle />}{children}</div>; }
export function StatusBadge({ status }) { return <span className={`admin-status admin-status--${status}`}>{status}</span>; }
export function ConfirmButton({ children, onConfirm, className = "admin-button admin-button--danger", ...props }) {
  function handleClick() { if (window.confirm("Are you sure you want to continue?")) onConfirm(); }
  return <button type="button" className={className} onClick={handleClick} {...props}>{children}</button>;
}
