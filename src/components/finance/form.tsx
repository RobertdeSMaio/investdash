import { Pencil, Trash2, X } from "lucide-react";
import { useEffect, useId } from "react";

export const CONTROL =
  "w-full rounded-lg bg-[var(--bg-tertiary)] border border-[var(--border)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-emerald-500";

export const PRIMARY_BUTTON =
  "inline-flex items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black font-semibold text-sm px-4 py-2 rounded-lg transition";
export const GHOST_BUTTON =
  "inline-flex items-center justify-center gap-1.5 border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 text-xs px-3 py-1.5 rounded-lg transition";

export function Modal({
  title,
  submitLabel = "Salvar",
  error,
  onClose,
  onSubmit,
  wide = false,
  children,
}: {
  title: string;
  submitLabel?: string;
  error?: string;
  onClose: () => void;
  onSubmit: () => void;
  wide?: boolean;
  children: React.ReactNode;
}) {
  const titleId = useId();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`bg-[var(--bg-secondary)] border border-[var(--border)] rounded-2xl w-full ${wide ? "max-w-2xl" : "max-w-md"} max-h-[90vh] overflow-y-auto shadow-2xl`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border)]">
          <h2 id={titleId} className="font-semibold text-[var(--text-primary)]">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Fechar" className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition">
            <X size={18} />
          </button>
        </div>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
          className="p-5 flex flex-col gap-4"
        >
          {children}
          {error && <p role="alert" className="text-xs text-red-400 text-center">{error}</p>}
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} className="flex-1 py-2.5 rounded-lg border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition text-sm">
              Cancelar
            </button>
            <button type="submit" className="flex-1 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-semibold transition text-sm">
              {submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function Field({
  label,
  hint,
  onChange,
  ...rest
}: { label: string; hint?: string; onChange: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange">) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1 min-w-0">
      <label htmlFor={id} className="text-xs font-medium text-[var(--text-secondary)]">{label}</label>
      <input id={id} autoComplete="off" className={CONTROL} onChange={(e) => onChange(e.target.value)} {...rest} />
      {hint && <p className="text-[11px] text-[var(--text-muted)]">{hint}</p>}
    </div>
  );
}

export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1 min-w-0">
      <label htmlFor={id} className="text-xs font-medium text-[var(--text-secondary)]">{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)} className={CONTROL}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>{l}</option>
        ))}
      </select>
    </div>
  );
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex rounded-lg border border-[var(--border)] overflow-hidden" role="group" aria-label={label}>
      {options.map(([v, l]) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          aria-pressed={value === v}
          className={`flex-1 text-xs px-3 py-2 transition ${value === v ? "bg-emerald-500/15 text-emerald-400" : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

export function RowActions({ name, onEdit, onRemove }: { name: string; onEdit: () => void; onRemove: () => void }) {
  return (
    <div className="flex justify-end gap-1">
      <button onClick={onEdit} aria-label={`Editar ${name}`} className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] transition">
        <Pencil size={14} />
      </button>
      <button
        onClick={() => confirm(`Remover "${name}"?`) && onRemove()}
        aria-label={`Remover ${name}`}
        className="p-1.5 rounded text-[var(--text-muted)] hover:text-red-400 transition"
      >
        <Trash2 size={14} />
      </button>
    </div>
  );
}

export const TH = "py-2.5 px-3 font-medium first:pl-0 last:pr-0";
export const TD = "py-2.5 px-3 first:pl-0 last:pr-0";
