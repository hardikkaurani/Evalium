import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FolderPlus, ShieldCheck } from 'lucide-react';
import { Button, ErrorNotice, Field, Modal } from './ui';
import { client, unwrap, type RecordData } from '../services/client';

const NAME_MAX = 255;
const DESCRIPTION_MAX = 2000;

interface CreateProjectModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (project: RecordData) => void;
}

export function CreateProjectModal({ open, onClose, onCreated }: CreateProjectModalProps) {
  const cache = useQueryClient();
  const formId = useId();
  const nameInputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [touchedName, setTouchedName] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const mutation = useMutation({
    mutationFn: async (payload: { name: string; description?: string }) =>
      unwrap((await client.post('/projects', payload)).data) as RecordData,
    onSuccess: async (created) => {
      await cache.invalidateQueries();
      onCreated(created);
      onClose();
    },
  });

  useEffect(() => {
    if (!open) {
      setName('');
      setDescription('');
      setTouchedName(false);
      setSubmitAttempted(false);
      mutation.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const trimmedName = name.trim();
  const nameError =
    (touchedName || submitAttempted) && !trimmedName
      ? 'Project name is required.'
      : trimmedName.length > NAME_MAX
        ? `Project name must be ${NAME_MAX} characters or fewer.`
        : null;

  const descriptionError =
    description.length > DESCRIPTION_MAX
      ? `Description must be ${DESCRIPTION_MAX} characters or fewer.`
      : null;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (mutation.isPending) return;
    setSubmitAttempted(true);
    setTouchedName(true);

    if (!trimmedName || trimmedName.length > NAME_MAX) {
      nameInputRef.current?.focus();
      return;
    }
    if (description.length > DESCRIPTION_MAX) {
      return;
    }

    const payload: { name: string; description?: string } = { name: trimmedName };
    const trimmedDescription = description.trim();
    if (trimmedDescription) {
      payload.description = trimmedDescription;
    }
    mutation.mutate(payload);
  };

  return (
    <Modal
      open={open}
      close={onClose}
      preventClose={mutation.isPending}
      size="md"
      icon={<FolderPlus size={19} strokeWidth={1.8} />}
      title="Create project"
      subtitle="Organize datasets, judge rubrics, and evaluation runs within an isolated workspace boundary."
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
            {mutation.isPending ? 'Creating project…' : 'Create project'}
          </Button>
        </>
      }
    >
      {open && (
        <form id={formId} onSubmit={handleSubmit} className="form-stack" noValidate>
          {mutation.error !== null && <ErrorNotice error={mutation.error} />}

          <Field
            label="Project name"
            required
            meta={`${trimmedName.length}/${NAME_MAX}`}
            error={nameError}
            hint="Use a clear identifier for the model, pipeline, or benchmark suite."
          >
            {(id, describedBy) => (
              <input
                ref={nameInputRef}
                id={id}
                className="control"
                type="text"
                autoFocus
                required
                maxLength={NAME_MAX}
                disabled={mutation.isPending}
                aria-invalid={nameError ? 'true' : undefined}
                aria-describedby={describedBy}
                placeholder="e.g. Customer Support RAG v2"
                value={name}
                onBlur={() => setTouchedName(true)}
                onChange={(e) => {
                  setName(e.target.value);
                  if (mutation.error) mutation.reset();
                }}
              />
            )}
          </Field>

          <Field
            label="Description"
            optional
            meta={`${description.length}/${DESCRIPTION_MAX}`}
            error={descriptionError}
            hint="Document target models, evaluation criteria, or release gate thresholds."
          >
            {(id, describedBy) => (
              <textarea
                id={id}
                className="control"
                rows={3}
                maxLength={DESCRIPTION_MAX}
                disabled={mutation.isPending}
                aria-invalid={descriptionError ? 'true' : undefined}
                aria-describedby={describedBy}
                placeholder="Describe the evaluation scope, reference datasets, or governance goals…"
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  if (mutation.error) mutation.reset();
                }}
              />
            )}
          </Field>

          <div className="modal-scope-note">
            <ShieldCheck size={16} aria-hidden="true" />
            <span>
              Projects inherit the active workspace scope and are immediately ready for dataset
              imports and G-Eval runs.
            </span>
          </div>
        </form>
      )}
    </Modal>
  );
}
