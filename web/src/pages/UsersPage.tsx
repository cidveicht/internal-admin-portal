import { useEffect, useState } from 'react';
import { PageHeader } from '../components/PageHeader';
import { Pagination } from '../components/Pagination';
import { Spinner } from '../components/Spinner';
import { ErrorBox } from '../components/ErrorBox';
import { EmptyState } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { Field } from '../components/Field';
import { useFetch } from '../lib/useFetch';
import { api } from '../lib/api';
import { useToast } from '../lib/toast';
import { describeError } from '../lib/errorMessages';
import { RoleBadge } from '../components/StatusBadge';
import { formatDate } from '../lib/format';
import { useAuth } from '../lib/auth';

interface User {
  id: number;
  email: string;
  full_name: string;
  role: 'admin' | 'manager' | 'analyst' | 'viewer';
  is_active: boolean;
  created_at: string;
}

export function UsersPage() {
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);

  const { data, loading, error, reload } = useFetch<{
    items: User[]; page: number; pageSize: number; total: number;
  }>('/api/v1/users', { page, pageSize: 25 });

  return (
    <div>
      <PageHeader
        title="Users"
        description="Manage who has access to the portal."
        actions={<button type="button" className="btn-primary" onClick={() => setCreating(true)}>New user</button>}
      />

      <div className="card">
        {loading && <div className="p-6"><Spinner /></div>}
        {error && <div className="p-4"><ErrorBox error={error} /></div>}
        {data && data.items.length === 0 && !loading && (
          <EmptyState title="No users" />
        )}
        {data && data.items.length > 0 && (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Email</th>
                  <th scope="col">Role</th>
                  <th scope="col">Status</th>
                  <th scope="col">Joined</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {data.items.map(u => (
                  <tr key={u.id}>
                    <td>{u.full_name}</td>
                    <td className="font-mono text-xs">{u.email}</td>
                    <td><RoleBadge value={u.role} /></td>
                    <td>{u.is_active
                      ? <span className="badge bg-emerald-100 text-emerald-800">Active</span>
                      : <span className="badge bg-ink-100 text-ink-700">Inactive</span>}</td>
                    <td className="font-mono text-xs">{formatDate(u.created_at)}</td>
                    <td>
                      <button
                        type="button"
                        className="text-sm text-accent-600 hover:underline"
                        onClick={() => setEditing(u)}
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && data.total > 0 && (
          <div className="px-3">
            <Pagination
              page={data.page}
              pageSize={data.pageSize}
              total={data.total}
              onPageChange={setPage}
            />
          </div>
        )}
      </div>

      {creating && (
        <CreateUserModal
          onClose={() => setCreating(false)}
          onCreated={() => { setCreating(false); reload(); }}
        />
      )}
      {editing && (
        <EditUserModal
          user={editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); reload(); }}
        />
      )}
    </div>
  );
}

function CreateUserModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const { show } = useToast();
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<User['role']>('viewer');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const passwordTooShort = password.length > 0 && password.length < 8;
  const canSubmit = !!email.trim() && !!fullName.trim() && password.length >= 8;

  async function submit() {
    setBusy(true);
    try {
      await api('/api/v1/users', {
        method: 'POST',
        body: { email: email.trim(), full_name: fullName.trim(), role, password },
      });
      show('success', 'User created');
      onCreated();
    } catch (err) {
      show('error', describeError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title="New user"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="btn-primary" onClick={submit} disabled={busy || !canSubmit}>
            {busy ? 'Saving…' : 'Create'}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Full name">
          <input className="input" value={fullName} onChange={e => setFullName(e.target.value)} />
        </Field>
        <Field label="Email">
          <input type="email" className="input" value={email} onChange={e => setEmail(e.target.value)} />
        </Field>
        <Field label="Role">
          <select className="select" value={role} onChange={e => setRole(e.target.value as User['role'])}>
            <option value="admin">Admin</option>
            <option value="manager">Manager</option>
            <option value="analyst">Analyst</option>
            <option value="viewer">Viewer</option>
          </select>
        </Field>
        <Field
          label="Initial password"
          hint="Send this to the user securely. They should change it on first sign-in."
          error={passwordTooShort ? 'Password must be at least 8 characters.' : undefined}
        >
          <input
            type="text"
            className="input font-mono"
            value={password}
            onChange={e => setPassword(e.target.value)}
            autoComplete="new-password"
          />
        </Field>
      </div>
    </Modal>
  );
}

function EditUserModal({
  user, onClose, onSaved,
}: { user: User; onClose: () => void; onSaved: () => void }) {
  const { show } = useToast();
  const { user: me } = useAuth();
  const [fullName, setFullName] = useState(user.full_name);
  const [role, setRole] = useState<User['role']>(user.role);
  const [active, setActive] = useState(user.is_active);
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setFullName(user.full_name);
    setRole(user.role);
    setActive(user.is_active);
    setNewPassword('');
  }, [user.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const isSelf = me?.id === user.id;
  const passwordTooShort = newPassword.length > 0 && newPassword.length < 8;
  const canSubmit = !!fullName.trim() && !passwordTooShort;

  async function submit() {
    setBusy(true);
    try {
      const body: Record<string, unknown> = {
        full_name: fullName.trim(),
        role,
        is_active: active,
      };
      if (newPassword) body.password = newPassword;
      await api(`/api/v1/users/${user.id}`, { method: 'PATCH', body });
      show('success', 'User updated');
      onSaved();
    } catch (err) {
      show('error', describeError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title="Edit user"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="btn-primary" onClick={submit} disabled={busy || !canSubmit}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </>
      }
    >
      <p className="text-xs text-ink-500 mb-3">Editing <span className="font-medium text-ink-900">{user.full_name}</span> ({user.email})</p>
      <div className="space-y-3">
        <Field label="Full name">
          <input className="input" value={fullName} onChange={e => setFullName(e.target.value)} />
        </Field>
        <Field
          label="Role"
          hint={isSelf ? 'You can\u2019t change your own role.' : undefined}
        >
          <select
            className="select"
            value={role}
            onChange={e => setRole(e.target.value as User['role'])}
            disabled={isSelf}
          >
            <option value="admin">Admin</option>
            <option value="manager">Manager</option>
            <option value="analyst">Analyst</option>
            <option value="viewer">Viewer</option>
          </select>
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={active}
            onChange={e => setActive(e.target.checked)}
            disabled={isSelf}
          />
          Active
          {isSelf && <span className="text-xs text-ink-500">(you can\u2019t deactivate your own account)</span>}
        </label>
        <Field
          label="New password"
          hint="Optional. Leave blank to keep the current password."
          error={passwordTooShort ? 'Password must be at least 8 characters.' : undefined}
        >
          <input
            type="text"
            className="input font-mono"
            value={newPassword}
            onChange={e => setNewPassword(e.target.value)}
            autoComplete="new-password"
            placeholder="Leave blank to keep current"
          />
        </Field>
      </div>
    </Modal>
  );
}
