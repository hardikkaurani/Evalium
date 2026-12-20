import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { AlertCircle, ArrowRight, Box, CheckCircle2, Loader2, X } from 'lucide-react';
import { errorMessage, redactText, type RecordData } from '../services/client';
export function Button({
  children,
  variant = '',
  className = '',
  busy,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: string; busy?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      disabled={props.disabled || busy}
      className={`button ${variant} ${className}`}
      aria-busy={busy || undefined}
    >
      {busy && <Loader2 size={15} className="spin" />}
      {children}
    </button>
  );
}
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="actions">{actions}</div>}
    </div>
  );
}
export function Panel({
  title,
  description,
  actions,
  children,
}: {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="panel">
      {title && (
        <div className="panel-head">
          <div>
            <h2>{title}</h2>
            {description && <p>{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}
export function Loading() {
  return (
    <div className="loading" role="status">
      <Loader2 size={18} className="spin" />
      Loading…
    </div>
  );
}
export function ErrorNotice({ error, retry }: { error: unknown; retry?: () => void }) {
  return (
    <div className="notice error" role="alert">
      <AlertCircle size={18} />
      <span>{errorMessage(error)}</span>
      {retry && <Button onClick={retry}>Retry</Button>}
    </div>
  );
}
export function Empty({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Box size={24} />
      </div>
      <h2>{title}</h2>
      <p>{description}</p>
      {action}
    </div>
  );
}
export function Status({ value }: { value: unknown }) {
  const label = String(value ?? 'Unavailable')
    .replace(/_/g, ' ')
    .toLowerCase();
  const tone =
    /completed|active|success|healthy|passed/.test(label) && !/inactive/.test(label)
      ? 'success'
      : /failed|error|revoked/.test(label)
        ? 'danger'
        : /pending|running|queued/.test(label)
          ? 'pending'
          : '';
  return <span className={`badge ${tone}`}>{label.charAt(0).toUpperCase() + label.slice(1)}</span>;
}
export function Field({
  label,
  children,
  hint,
  error,
  required,
  optional,
  meta,
}: {
  label: string;
  children: (id: string, describedBy?: string) => ReactNode;
  hint?: string;
  error?: string | null;
  required?: boolean;
  optional?: boolean;
  meta?: string;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;
  return (
    <div className="field">
      <div className="field-label-row">
        <div style={{ display: 'inline-flex', alignItems: 'baseline', flexWrap: 'wrap' }}>
          <label htmlFor={id}>{label}</label>
          {required && (
            <span aria-hidden="true" style={{ color: 'var(--danger)', marginLeft: 4 }}>
              *
            </span>
          )}
          {optional && (
            <span className="field-meta" style={{ marginLeft: 6 }}>
              (optional)
            </span>
          )}
        </div>
        {meta && <span className="field-meta mono">{meta}</span>}
      </div>
      {children(id, describedBy)}
      {error && (
        <div id={errorId} className="field-error" role="alert">
          <AlertCircle size={13} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
      {hint && <small id={hintId}>{hint}</small>}
    </div>
  );
}
export function Modal({
  title,
  subtitle,
  icon,
  iconTone = 'accent',
  size = 'md',
  preventClose = false,
  open,
  close,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  iconTone?: 'accent' | 'danger';
  size?: 'md' | 'lg';
  preventClose?: boolean;
  open: boolean;
  close: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const subtitleId = subtitle ? `${id}-subtitle` : undefined;
  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) {
      dialog?.close();
      return;
    }
    const previous = document.activeElement as HTMLElement | null;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      previous?.focus();
    };
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={`modal ${size === 'lg' ? 'modal-lg' : ''}`}
      aria-labelledby={id}
      aria-describedby={subtitleId}
      onKeyDown={(event) => {
        if (event.key !== 'Tab') return;
        const controls = Array.from(
          event.currentTarget.querySelectorAll<HTMLElement>(
            'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]'
          )
        ).filter((node) => node.getClientRects().length > 0);
        const first = controls[0],
          last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }}
      onCancel={(e) => {
        e.preventDefault();
        if (!preventClose) close();
      }}
    >
      <div className="modal-header">
        <div className="modal-title-group">
          {icon && (
            <div
              className={`modal-icon-badge ${iconTone === 'danger' ? 'danger' : ''}`}
              aria-hidden="true"
            >
              {icon}
            </div>
          )}
          <div>
            <h2 id={id}>{title}</h2>
            {subtitle && (
              <p id={subtitleId} className="modal-subtitle">
                {subtitle}
              </p>
            )}
          </div>
        </div>
        <Button
          className="icon-button"
          variant="quiet"
          aria-label="Close dialog"
          disabled={preventClose}
          onClick={close}
        >
          <X size={18} />
        </Button>
      </div>
      <div className="modal-body">{children}</div>
      {footer && <div className="modal-footer">{footer}</div>}
    </dialog>
  );
}
export function ConfirmModal({
  open,
  onClose,
  onConfirm,
  title,
  subtitle,
  icon,
  variant = 'danger',
  confirmLabel,
  busyLabel,
  cancelLabel = 'Cancel',
  busy = false,
  error,
  children,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  variant?: 'danger' | 'primary';
  confirmLabel: string;
  busyLabel?: string;
  cancelLabel?: string;
  busy?: boolean;
  error?: unknown;
  children: ReactNode;
}) {
  return (
    <Modal
      open={open}
      close={() => {
        if (!busy) onClose();
      }}
      preventClose={busy}
      icon={icon}
      iconTone={variant === 'danger' ? 'danger' : 'accent'}
      title={title}
      subtitle={subtitle}
      footer={
        <>
          <Button
            onClick={() => {
              if (!busy) onClose();
            }}
            disabled={busy}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={variant}
            busy={busy}
            disabled={busy}
            onClick={() => {
              if (!busy) onConfirm();
            }}
          >
            {busy && busyLabel ? busyLabel : confirmLabel}
          </Button>
        </>
      }
    >
      <div className="form-stack">
        {Boolean(error) && <ErrorNotice error={error} />}
        {children}
      </div>
    </Modal>
  );
}
export type ToastItem = {
  id: number;
  title: string;
  description?: string;
};
export function Toast({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}) {
  if (!toasts.length) return null;
  return (
    <div className="toast-region" role="status" aria-live="polite" aria-atomic="false">
      {toasts.map((item) => (
        <div className="toast" key={item.id}>
          <CheckCircle2 size={18} className="toast-icon" aria-hidden="true" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="toast-title">{item.title}</div>
            {item.description && <div className="toast-description">{item.description}</div>}
          </div>
          <Button
            className="icon-button"
            variant="quiet"
            aria-label="Dismiss notification"
            onClick={() => onDismiss(item.id)}
          >
            <X size={15} />
          </Button>
        </div>
      ))}
    </div>
  );
}
export function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number')
    return value.toLocaleString(undefined, { maximumFractionDigits: 3 });
  if (Array.isArray(value)) return value.map(formatValue).join(', ') || '—';
  if (typeof value === 'object') return JSON.stringify(value);
  return redactText(String(value));
}
export function dateValue(value: unknown) {
  return typeof value !== 'string' || Number.isNaN(Date.parse(value))
    ? '—'
    : new Date(value).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
}
export type Column = { key: string; label: string; render?: (row: RecordData) => ReactNode };
export function DataTable({
  rows,
  columns,
  inspect,
}: {
  rows: RecordData[];
  columns: Column[];
  inspect?: (row: RecordData) => void;
}) {
  return (
    <div className="table-wrap" role="region" aria-label="Results table" tabIndex={0}>
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col">
                {c.label}
              </th>
            ))}
            {inspect && (
              <th scope="col">
                <span className="sr-only">Details</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.id ?? i}>
              {columns.map((c) => (
                <td key={c.key}>
                  {c.render ? (
                    c.render(row)
                  ) : c.key === 'status' ? (
                    <Status value={row[c.key]} />
                  ) : c.key.endsWith('_at') ? (
                    dateValue(row[c.key])
                  ) : (
                    formatValue(row[c.key])
                  )}
                </td>
              ))}
              {inspect && (
                <td>
                  <Button
                    variant="quiet"
                    onClick={() => inspect(row)}
                    aria-label={`View ${row.name ?? `record ${i + 1}`}`}
                  >
                    <ArrowRight size={16} />
                  </Button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function RecordDetails({ record }: { record: RecordData }) {
  return (
    <dl className="detail-grid">
      {Object.entries(record)
        .filter(([key]) => !/secret|token|password|api_key|key_hash/i.test(key))
        .map(([key, value]) => (
          <div key={key}>
            <dt>{key.replace(/_/g, ' ')}</dt>
            <dd>
              {typeof value === 'object' && value !== null ? (
                <pre>
                  {JSON.stringify(
                    value,
                    (key, item) =>
                      /secret|token|password|api_key|key_hash|authorization/i.test(key)
                        ? '[redacted]'
                        : item,
                    2
                  )}
                </pre>
              ) : (
                formatValue(value)
              )}
            </dd>
          </div>
        ))}
    </dl>
  );
}
