import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import {
  Button,
  ConfirmModal,
  ErrorNotice,
  Field,
  Loading,
  PageHeader,
  Panel,
  RecordDetails,
} from '../components/ui';
import { useConnection } from '../context/ConnectionContext';
import { ThemeControl, useProject } from '../layouts/WorkspaceShell';
import { API_URL, client, DEMO_MODE, getRecord, unwrap } from '../services/client';
export function WorkspaceSettingsPage() {
  const { project, pushToast } = useProject();
  const cache = useQueryClient();
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(String(project?.name ?? ''));
  const [description, setDescription] = useState(String(project?.description ?? ''));
  const [submitAttempted, setSubmitAttempted] = useState(false);

  useEffect(() => {
    setName(String(project?.name ?? ''));
    setDescription(String(project?.description ?? ''));
    setSubmitAttempted(false);
  }, [project?.id, project?.name, project?.description]);

  const trimmedName = name.trim();
  const nameError =
    submitAttempted && !trimmedName
      ? 'Project name is required.'
      : trimmedName.length > 255
        ? 'Project name must be 255 characters or fewer.'
        : null;
  const descriptionError =
    description.length > 2000 ? 'Description must be 2000 characters or fewer.' : null;

  const mutation = useMutation({
    mutationFn: () =>
      client.patch(`/projects/${project?.id}`, {
        name: trimmedName,
        description: description.trim(),
      }),
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: ['projects'] });
      pushToast('Project updated', `"${trimmedName}" settings have been saved.`);
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (mutation.isPending) return;
    setSubmitAttempted(true);
    if (!trimmedName || trimmedName.length > 255) {
      nameRef.current?.focus();
      return;
    }
    if (description.length > 2000) return;
    mutation.mutate();
  };

  return (
    <div className="page form-width">
      <PageHeader
        title="Workspace settings"
        description="Manage the active project and your workspace preferences."
      />
      <section className="form-section">
        <div>
          <h2>Appearance</h2>
          <p>Choose a theme or follow your system setting.</p>
        </div>
        <ThemeControl />
      </section>
      {project && (
        <form onSubmit={handleSubmit} className="form-section" noValidate>
          <div>
            <h2>Project details</h2>
            <p>Changes apply to the active project.</p>
          </div>
          <div className="form-stack">
            {mutation.error && <ErrorNotice error={mutation.error} />}{' '}
            <Field
              label="Project name"
              required
              meta={`${trimmedName.length}/255`}
              error={nameError}
            >
              {(id, describedBy) => (
                <input
                  ref={nameRef}
                  id={id}
                  className="control"
                  required
                  maxLength={255}
                  disabled={mutation.isPending}
                  aria-invalid={nameError ? 'true' : undefined}
                  aria-describedby={describedBy}
                  placeholder="e.g. Customer Support RAG v2"
                  value={name}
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
              meta={`${description.length}/2000`}
              error={descriptionError}
            >
              {(id, describedBy) => (
                <textarea
                  id={id}
                  rows={3}
                  className="control"
                  maxLength={2000}
                  disabled={mutation.isPending}
                  aria-invalid={descriptionError ? 'true' : undefined}
                  aria-describedby={describedBy}
                  placeholder="Describe the project scope or governance goals…"
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    if (mutation.error) mutation.reset();
                  }}
                />
              )}
            </Field>
            <div>
              <Button
                type="submit"
                variant="primary"
                busy={mutation.isPending}
                disabled={DEMO_MODE || mutation.isPending}
              >
                {mutation.isPending ? 'Saving changes…' : 'Save changes'}
              </Button>
            </div>
          </div>
        </form>
      )}
      <section className="form-section">
        <div>
          <h2>Administration</h2>
          <p>These pages require the appropriate organization permissions.</p>
        </div>
        <div className="actions">
          <Link className="button" to="/settings/members">
            Members & access
          </Link>
          <Link className="button" to="/settings/audit">
            Audit log
          </Link>
          <Link className="button" to="/settings/billing">
            Billing
          </Link>
          <Link className="button" to="/settings/keys">
            API keys & webhooks
          </Link>
          <Link className="button" to="/settings/system">
            System status
          </Link>
        </div>
      </section>
    </div>
  );
}
export function ConnectionPage() {
  const { connect, disconnect } = useConnection();
  const { pushToast } = useProject();
  const currentPwdRef = useRef<HTMLInputElement>(null);
  const newPwdRef = useRef<HTMLInputElement>(null);
  const deletePwdRef = useRef<HTMLInputElement>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwdSubmitAttempted, setPwdSubmitAttempted] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteSubmitAttempted, setDeleteSubmitAttempted] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);

  const query = useQuery({
    queryKey: ['connection'],
    queryFn: ({ signal }) => getRecord('/connection', signal),
    enabled: !DEMO_MODE,
  });

  const passwordMutation = useMutation({
    mutationFn: async () => {
      const res = await client.post('/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
      });
      const data = unwrap(res.data) as { api_key?: string } | null;
      if (data?.api_key) {
        await connect(data.api_key);
      }
    },
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      setPwdSubmitAttempted(false);
      pushToast('Password updated', 'Your password was updated and your session key was rotated.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => client.delete('/auth/account', { data: { password: deletePassword } }),
    onSuccess: () => {
      setConfirmDeleteAccount(false);
      disconnect();
    },
  });

  const currentPwdError =
    pwdSubmitAttempted && !currentPassword ? 'Current password is required.' : null;
  const newPwdError =
    pwdSubmitAttempted && newPassword.length < 8
      ? 'New password must be at least 8 characters.'
      : null;
  const deletePwdError =
    deleteSubmitAttempted && !deletePassword ? 'Confirm your current password to continue.' : null;

  const handlePasswordChange = (event: FormEvent) => {
    event.preventDefault();
    if (passwordMutation.isPending) return;
    setPwdSubmitAttempted(true);
    if (!currentPassword) {
      currentPwdRef.current?.focus();
      return;
    }
    if (newPassword.length < 8) {
      newPwdRef.current?.focus();
      return;
    }
    passwordMutation.mutate();
  };

  const handleDeleteAccount = (event: FormEvent) => {
    event.preventDefault();
    if (deleteMutation.isPending) return;
    setDeleteSubmitAttempted(true);
    if (!deletePassword) {
      deletePwdRef.current?.focus();
      return;
    }
    deleteMutation.reset();
    setConfirmDeleteAccount(true);
  };

  return (
    <div className="page form-width">
      <PageHeader
        title="Connection settings"
        description="Manage your active workspace session, password, and account lifecycle."
      />
      <Panel title="Current connection">
        <div className="panel-body form-stack">
          <div>
            <span className="muted">API endpoint</span>
            <pre>{API_URL}</pre>
          </div>
          {DEMO_MODE ? (
            <p>Read-only demo mode. No API key is in use.</p>
          ) : query.isPending ? (
            <Loading />
          ) : query.error ? (
            <ErrorNotice error={query.error} />
          ) : (
            <RecordDetails record={query.data} />
          )}
          <p className="muted">
            The API key is kept for this browser session. Disconnecting revokes it on the server and
            clears cached workspace data.
          </p>
          <div>
            <Button variant="danger" onClick={disconnect}>
              Disconnect workspace
            </Button>
          </div>
        </div>
      </Panel>
      {!DEMO_MODE && (
        <>
          <Panel title="Change password">
            <form className="panel-body form-stack" onSubmit={handlePasswordChange} noValidate>
              {passwordMutation.error !== null && <ErrorNotice error={passwordMutation.error} />}
              <Field label="Current password" required error={currentPwdError}>
                {(id, describedBy) => (
                  <input
                    ref={currentPwdRef}
                    id={id}
                    className="control"
                    type="password"
                    autoComplete="current-password"
                    required
                    disabled={passwordMutation.isPending}
                    aria-invalid={currentPwdError ? 'true' : undefined}
                    aria-describedby={describedBy}
                    value={currentPassword}
                    onChange={(e) => {
                      setCurrentPassword(e.target.value);
                      if (passwordMutation.error) passwordMutation.reset();
                    }}
                  />
                )}
              </Field>
              <Field
                label="New password"
                required
                error={newPwdError}
                hint="Minimum 8 characters."
              >
                {(id, describedBy) => (
                  <input
                    ref={newPwdRef}
                    id={id}
                    className="control"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    disabled={passwordMutation.isPending}
                    aria-invalid={newPwdError ? 'true' : undefined}
                    aria-describedby={describedBy}
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (passwordMutation.error) passwordMutation.reset();
                    }}
                  />
                )}
              </Field>
              <div>
                <Button
                  type="submit"
                  variant="primary"
                  busy={passwordMutation.isPending}
                  disabled={passwordMutation.isPending}
                >
                  {passwordMutation.isPending ? 'Updating password…' : 'Update password'}
                </Button>
              </div>
            </form>
          </Panel>
          <Panel title="Delete account">
            <form className="panel-body form-stack" onSubmit={handleDeleteAccount} noValidate>
              <p className="muted">
                Deactivates your email/password login and revokes all active session keys.
              </p>
              <Field label="Confirm password" required error={deletePwdError}>
                {(id, describedBy) => (
                  <input
                    ref={deletePwdRef}
                    id={id}
                    className="control"
                    type="password"
                    autoComplete="current-password"
                    required
                    disabled={deleteMutation.isPending}
                    aria-invalid={deletePwdError ? 'true' : undefined}
                    aria-describedby={describedBy}
                    value={deletePassword}
                    onChange={(e) => {
                      setDeletePassword(e.target.value);
                      if (deleteMutation.error) deleteMutation.reset();
                    }}
                  />
                )}
              </Field>
              <div>
                <Button variant="danger" type="submit" disabled={deleteMutation.isPending}>
                  Delete account
                </Button>
              </div>
            </form>
          </Panel>
          <ConfirmModal
            open={confirmDeleteAccount}
            onClose={() => {
              if (!deleteMutation.isPending) {
                deleteMutation.reset();
                setConfirmDeleteAccount(false);
              }
            }}
            onConfirm={() => {
              if (!deleteMutation.isPending) deleteMutation.mutate();
            }}
            icon={<Trash2 size={19} strokeWidth={1.8} />}
            title="Delete your account?"
            subtitle="This permanently deactivates your login and revokes active keys."
            confirmLabel="Delete account"
            busyLabel="Deleting account…"
            busy={deleteMutation.isPending}
            error={deleteMutation.error}
          >
            <p>
              Your email/password login will be deactivated and all active workspace session keys
              will be revoked immediately.
            </p>
          </ConfirmModal>
        </>
      )}
    </div>
  );
}
export function SystemPage() {
  const query = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => getRecord('/health', signal),
    enabled: !DEMO_MODE,
  });
  return (
    <div className="page">
      <PageHeader
        title="System status"
        description="Status reported by the connected backend. Server configuration is managed by your administrator."
      />
      {DEMO_MODE ? (
        <div className="notice">System health is unavailable in demo mode.</div>
      ) : query.isPending ? (
        <Loading />
      ) : query.error ? (
        <ErrorNotice error={query.error} retry={() => void query.refetch()} />
      ) : (
        <Panel title="Service health">
          <div className="panel-body">
            <RecordDetails record={query.data} />
          </div>
        </Panel>
      )}
    </div>
  );
}
export function DeveloperGuide() {
  return (
    <div className="page form-width">
      <PageHeader
        title="Developer guide"
        description="Connect your existing evaluation pipeline to Evalium."
      />
      <Panel title="A repeatable evaluation workflow">
        <div className="panel-body form-stack">
          <div>
            <h3>1. Create a project and import a dataset</h3>
            <p className="muted">
              Include a prompt, candidate response, and reference answer for each test case. Select
              a specific dataset version when creating an evaluation.
            </p>
          </div>
          <div>
            <h3>2. Configure the provider on your server</h3>
            <p className="muted">
              Keep provider credentials in backend environment variables. The Providers page lists
              registered capabilities; it does not verify credentials.
            </p>
          </div>
          <div>
            <h3>3. Run an evaluation and inspect results</h3>
            <p className="muted">
              Choose a registered judge and provider. Review individual scores and reasoning
              alongside the original inputs. Failed or incomplete runs remain visible.
            </p>
          </div>
        </div>
      </Panel>
      <Panel title="API access">
        <div className="panel-body form-stack">
          <p>
            Send your workspace key in the X-API-Key header. Never embed credentials in source code
            or URLs.
          </p>
          <pre>{'curl "$EVALFORGE_API_URL/projects" \\\n  -H "X-API-Key: $EVALFORGE_API_KEY"'}</pre>
          <p className="muted">
            Registration and password reset are not supported by this API-key deployment.
            Administrators provision keys using the server bootstrap command.
          </p>
          <a
            className="table-link"
            href="https://github.com/hardikkaurani/Evalium"
            target="_blank"
            rel="noreferrer"
          >
            Repository and API documentation
          </a>
        </div>
      </Panel>
    </div>
  );
}
