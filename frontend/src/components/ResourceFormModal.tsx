import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, ErrorNotice, Field, Modal } from './ui';
import { client, getPage, unwrap, type RecordData } from '../services/client';
import { useProject } from '../layouts/WorkspaceShell';

export type ResourceFormField = {
  key: string;
  label: string;
  type?: 'textarea' | 'number' | 'json' | 'select' | 'email' | 'datasets';
  required?: boolean;
  maxLength?: number;
  placeholder?: string;
  hint?: string;
  initial?: string;
  options?: string[];
  rows?: number;
};

export type ResourceCreateConfig = {
  label: string;
  title?: string;
  subtitle?: string;
  icon?: ReactNode;
  submitLabel?: string;
  busyLabel?: string;
  successTitle?: string;
  endpoint?: string;
  fields: ResourceFormField[];
  extra?: RecordData;
};

interface ResourceFormModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (record: RecordData) => void;
  config: ResourceCreateConfig & { path: string };
}

function defaultMaxLength(field: ResourceFormField): number | undefined {
  if (field.maxLength !== undefined) return field.maxLength;
  if (field.type === 'textarea') return 2000;
  if (!field.type || field.type === 'email') return 255;
  return undefined;
}

function validateField(field: ResourceFormField, rawValue: string): string | null {
  const trimmed = rawValue.trim();

  if (field.type === 'datasets') {
    let selected: unknown = [];
    try {
      selected = JSON.parse(rawValue || '[]');
    } catch {
      selected = [];
    }
    if (field.required && (!Array.isArray(selected) || selected.length === 0)) {
      return `Select at least one ${field.label.toLowerCase().replace(/s$/, '')}.`;
    }
    return null;
  }

  if (field.type === 'json') {
    if (field.required && !trimmed) {
      return `${field.label} is required.`;
    }
    if (trimmed) {
      try {
        const parsed = JSON.parse(trimmed);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return `Enter a valid JSON object for ${field.label.toLowerCase()}.`;
        }
      } catch {
        return `Enter valid JSON in ${field.label.toLowerCase()}.`;
      }
    }
    return null;
  }

  if (field.type === 'number') {
    if (field.required && !trimmed) {
      return `${field.label} is required.`;
    }
    if (trimmed && !Number.isFinite(Number(trimmed))) {
      return 'Enter a valid number.';
    }
    return null;
  }

  if (field.type === 'email') {
    if (field.required && !trimmed) {
      return `${field.label} is required.`;
    }
    if (trimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      return 'Enter a valid email address.';
    }
  } else if (field.required && !trimmed) {
    return `${field.label} is required.`;
  }

  const maxLen = defaultMaxLength(field);
  if (maxLen !== undefined) {
    const length = field.type === 'textarea' ? rawValue.length : trimmed.length;
    if (length > maxLen) {
      return `${field.label} must be ${maxLen} characters or fewer.`;
    }
  }

  return null;
}

export function ResourceFormModal({ open, onClose, onCreated, config }: ResourceFormModalProps) {
  const cache = useQueryClient();
  const { projectId } = useProject();
  const formId = useId();
  const fieldRefs = useRef<Record<string, HTMLElement | null>>({});

  const initialValues = () =>
    Object.fromEntries(config.fields.map((f) => [f.key, f.initial ?? '']));

  const [values, setValues] = useState<Record<string, string>>(initialValues);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const hasDatasetsField = config.fields.some((f) => f.type === 'datasets');
  const datasetOptions = useQuery({
    queryKey: ['form-datasets', projectId],
    queryFn: ({ signal }) => getPage(`/datasets/?project_id=${projectId}&limit=100`, signal),
    enabled: open && hasDatasetsField,
  });

  const mutation = useMutation({
    mutationFn: async (data: RecordData) =>
      unwrap((await client.post(config.path, data)).data) as RecordData,
    onSuccess: async (created) => {
      await cache.invalidateQueries();
      onCreated(created ?? {});
      onClose();
    },
  });

  useEffect(() => {
    if (!open) {
      setValues(Object.fromEntries(config.fields.map((f) => [f.key, f.initial ?? ''])));
      setTouched({});
      setSubmitAttempted(false);
      mutation.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, config.path]);

  const getFieldError = (field: ResourceFormField): string | null => {
    if (!touched[field.key] && !submitAttempted) return null;
    return validateField(field, values[field.key] ?? '');
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (mutation.isPending) return;

    setSubmitAttempted(true);
    const allTouched: Record<string, boolean> = {};
    let firstInvalidKey: string | null = null;

    for (const field of config.fields) {
      allTouched[field.key] = true;
      const err = validateField(field, values[field.key] ?? '');
      if (err && !firstInvalidKey) {
        firstInvalidKey = field.key;
      }
    }
    setTouched(allTouched);

    if (firstInvalidKey) {
      fieldRefs.current[firstInvalidKey]?.focus();
      return;
    }

    const payload: RecordData = { ...config.extra };
    for (const field of config.fields) {
      const raw = values[field.key] ?? '';
      const trimmed = raw.trim();
      if (!trimmed && !field.required) continue;
      if (field.type === 'json' || field.type === 'datasets') {
        payload[field.key] = JSON.parse(trimmed);
      } else if (field.type === 'number') {
        payload[field.key] = Number(trimmed);
      } else {
        payload[field.key] = trimmed;
      }
    }

    mutation.mutate(payload);
  };

  const submitLabel = config.submitLabel ?? config.label;
  const busyLabel = config.busyLabel ?? 'Saving…';

  return (
    <Modal
      open={open}
      close={onClose}
      preventClose={mutation.isPending}
      size="md"
      icon={config.icon}
      title={config.title ?? config.label}
      subtitle={config.subtitle}
      footer={
        <>
          <Button onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            busy={mutation.isPending}
            disabled={mutation.isPending}
          >
            {mutation.isPending ? busyLabel : submitLabel}
          </Button>
        </>
      }
    >
      {open && (
        <form id={formId} onSubmit={handleSubmit} className="form-stack" noValidate>
          {mutation.error !== null && <ErrorNotice error={mutation.error} />}

          {config.fields.map((field, index) => {
            const val = values[field.key] ?? '';
            const maxLen = defaultMaxLength(field);
            const error = getFieldError(field);
            const showCounter =
              maxLen !== undefined &&
              field.type !== 'select' &&
              field.type !== 'datasets' &&
              field.type !== 'json' &&
              field.type !== 'number';
            const count = field.type === 'textarea' ? val.length : val.trim().length;

            const updateValue = (next: string) => {
              setValues((prev) => ({ ...prev, [field.key]: next }));
              if (mutation.error) mutation.reset();
            };

            return (
              <Field
                key={field.key}
                label={field.label}
                required={Boolean(field.required)}
                optional={!field.required && field.type !== 'select'}
                meta={showCounter ? `${count}/${maxLen}` : undefined}
                error={error}
                hint={field.hint}
              >
                {(id, describedBy) =>
                  field.type === 'datasets' ? (
                    <div className="form-stack">
                      {datasetOptions.error && <ErrorNotice error={datasetOptions.error} />}
                      <select
                        ref={(el) => {
                          fieldRefs.current[field.key] = el;
                        }}
                        multiple
                        id={id}
                        className="control"
                        required={field.required}
                        disabled={mutation.isPending || datasetOptions.isPending}
                        aria-invalid={error ? 'true' : undefined}
                        aria-describedby={describedBy}
                        value={(() => {
                          try {
                            const parsed = JSON.parse(val || '[]');
                            return Array.isArray(parsed) ? parsed : [];
                          } catch {
                            return [];
                          }
                        })()}
                        onBlur={() => setTouched((prev) => ({ ...prev, [field.key]: true }))}
                        onChange={(e) =>
                          updateValue(
                            JSON.stringify(Array.from(e.target.selectedOptions, (o) => o.value))
                          )
                        }
                      >
                        {datasetOptions.data?.items.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : field.type === 'textarea' || field.type === 'json' ? (
                    <textarea
                      ref={(el) => {
                        fieldRefs.current[field.key] = el;
                      }}
                      id={id}
                      className={`control ${field.type === 'json' ? 'mono' : ''}`}
                      rows={field.rows ?? (field.type === 'json' ? 4 : 3)}
                      required={field.required}
                      maxLength={maxLen}
                      disabled={mutation.isPending}
                      aria-invalid={error ? 'true' : undefined}
                      aria-describedby={describedBy}
                      placeholder={field.placeholder}
                      value={val}
                      onBlur={() => setTouched((prev) => ({ ...prev, [field.key]: true }))}
                      onChange={(e) => updateValue(e.target.value)}
                    />
                  ) : field.type === 'select' ? (
                    <select
                      ref={(el) => {
                        fieldRefs.current[field.key] = el;
                      }}
                      id={id}
                      className="control"
                      disabled={mutation.isPending}
                      aria-invalid={error ? 'true' : undefined}
                      aria-describedby={describedBy}
                      value={val}
                      onBlur={() => setTouched((prev) => ({ ...prev, [field.key]: true }))}
                      onChange={(e) => updateValue(e.target.value)}
                    >
                      {field.options?.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      ref={(el) => {
                        fieldRefs.current[field.key] = el;
                      }}
                      id={id}
                      className="control"
                      type={field.type ?? 'text'}
                      autoFocus={index === 0}
                      required={field.required}
                      maxLength={maxLen}
                      disabled={mutation.isPending}
                      aria-invalid={error ? 'true' : undefined}
                      aria-describedby={describedBy}
                      placeholder={field.placeholder}
                      value={val}
                      onBlur={() => setTouched((prev) => ({ ...prev, [field.key]: true }))}
                      onChange={(e) => updateValue(e.target.value)}
                    />
                  )
                }
              </Field>
            );
          })}
        </form>
      )}
    </Modal>
  );
}
