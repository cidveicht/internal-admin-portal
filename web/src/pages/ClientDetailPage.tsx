import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader';
import { Spinner } from '../components/Spinner';
import { ErrorBox } from '../components/ErrorBox';
import { useFetch } from '../lib/useFetch';
import { useAuth, hasRole } from '../lib/auth';
import { api } from '../lib/api';
import { useToast } from '../lib/toast';
import { describeError } from '../lib/errorMessages';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { Field } from '../components/Field';
import { formatDate } from '../lib/format';
import { StatusBadge } from '../components/StatusBadge';

interface Client {
  id: number;
  name: string;
  contact_name: string | null;
  contact_email: string | null;
  notes: string | null;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

interface Engagement {
  id: number;
  title: string;
  status: 'active' | 'on_hold' | 'closed';
  starts_on: string;
  ends_on: string | null;
  hours_logged: number;
  manager_name: string;
}

export function ClientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { show } = useToast();
  const canEdit = hasRole(user, 'admin', 'manager');
  const canDelete = hasRole(user, 'admin');

  const numericId = id && /^\d+$/.test(id) ? Number(id) : null;

  const { data: client, loading, error, reload } = useFetch<Client>(
    numericId ? `/api/v1/clients/${numericId}` : '/api/v1/clients/0',
  );
  const { data: engagements } = useFetch<{ items: Engagement[] }>(
    '/api/v1/engagements',
    numericId ? { client_id: numericId, include_archived: 'true', pageSize: 50 } : undefined,
  );

  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  if (loading) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  if (!client) return null;

  async function archive() {
    if (!client) return;
    try {
      await api(`/api/v1/clients/${client.id}`, {
        method: 'PATCH',
        body: { is_archived: !client.is_archived },
      });
      show('success', client.is_archived ? 'Client unarchived' : 'Client archived');
      reload();
    } catch (err) {
      show('error', describeError(err));
    }
  }

  async function remove() {
    if (!client) return;
    setBusy(true);
    try {
      await api(`/api/v1/clients/${client.id}`, { method: 'DELETE' });
      show('success', 'Client deleted');
      navigate('/clients');
    } catch (err) {
      show('error', describeError(err));
      setConfirmDelete(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        title={client.name}
        description={client.contact_name ? `Primary contact: ${client.contact_name}` : 'No contact set'}
        actions={
          <>
            {canEdit && (
              <button type="button" className="btn-outline" onClick={() => setEditing(true)}>Edit</button>
            )}
            {canEdit && (
              <button type="button" className="btn-outline" onClick={archive}>
                {client.is_archived ? 'Unarchive' : 'Archive'}
              </button>
            )}
            {canDelete && (
              <button type="button" className="btn-danger" onClick={() => setConfirmDelete(true)}>Delete</button>
            )}
          </>
        }
      />

      <div className="grid lg:grid-cols-3 gap-4">
        <section className="card p-4 space-y-3 lg:col-span-1">
          <div>
            <p className="label">Email</p>
            <p className="text-sm">{client.contact_email ?? '—'}</p>
          </div>
          <div>
            <p className="label">Status</p>
            <p className="text-sm">{client.is_archived ? 'Archived' : 'Active'}</p>
          </div>
          <div>
            <p className="label">Created</p>
            <p className="text-sm font-mono text-ink-700">{formatDate(client.created_at)}</p>
          </div>
          {client.notes && (
            <div>
              <p className="label">Notes</p>
              <p className="text-sm whitespace-pre-wrap">{client.notes}</p>
            </div>
          )}
        </section>

        <section className="card lg:col-span-2">
          <header className="flex items-center justify-between border-b border-ink-200 px-4 py-3">
            <h2 className="text-sm font-semibold">Engagements</h2>
            {canEdit && (
              <Link to={`/engagements?client_id=${client.id}`} className="text-sm text-accent-600 hover:underline">
                Add engagement →
              </Link>
            )}
          </header>
          {engagements && engagements.items.length === 0 ? (
            <p className="p-6 text-sm text-ink-500">No engagements yet.</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Title</th>
                  <th scope="col">Status</th>
                  <th scope="col">Manager</th>
                  <th scope="col">Start</th>
                  <th scope="col" className="text-right">Hours</th>
                </tr>
              </thead>
              <tbody>
                {engagements?.items.map(e => (
                  <tr key={e.id}>
                    <td>
                      <Link to={`/engagements/${e.id}`} className="text-accent-600 hover:underline">{e.title}</Link>
                    </td>
                    <td><StatusBadge value={e.status} /></td>
                    <td>{e.manager_name}</td>
                    <td className="font-mono text-xs">{formatDate(e.starts_on)}</td>
                    <td className="text-right font-mono">{Number(e.hours_logged).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      {editing && (
        <EditClientModal
          client={client}
          onClose={() => setEditing(false)}
          onSaved={() => { setEditing(false); reload(); show('success', 'Client updated'); }}
        />
      )}

      <ConfirmDialog
        open={confirmDelete}
        title="Delete client"
        message="This permanently removes the client. Engagements attached to this client will block deletion — archive them first if you want to keep history."
        confirmLabel="Delete"
        destructive
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
        busy={busy}
      />
    </div>
  );
}

function EditClientModal({
  client, onClose, onSaved,
}: { client: Client; onClose: () => void; onSaved: () => void }) {
  const { show } = useToast();
  const [name, setName] = useState(client.name);
  const [cn, setCn] = useState(client.contact_name ?? '');
  const [ce, setCe] = useState(client.contact_email ?? '');
  const [notes, setNotes] = useState(client.notes ?? '');
  const [busy, setBusy] = useState(false);

  // Re-sync only when the underlying record changes (id), not when the parent
  // happens to refetch and pass a new but equivalent prop. The previous
  // implementation listed every editable field in the deps and would clobber
  // the user's in-flight typing if the list page reloaded.
  useEffect(() => {
    setName(client.name);
    setCn(client.contact_name ?? '');
    setCe(client.contact_email ?? '');
    setNotes(client.notes ?? '');
  }, [client.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function save() {
    setBusy(true);
    try {
      await api(`/api/v1/clients/${client.id}`, {
        method: 'PATCH',
        body: {
          name: name.trim(),
          contact_name: cn.trim() || null,
          contact_email: ce.trim() || null,
          notes: notes.trim() || null,
        },
      });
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
      title="Edit client"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="btn-primary" onClick={save} disabled={busy || !name.trim()}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Name">
          <input className="input" value={name} onChange={e => setName(e.target.value)} />
        </Field>
        <Field label="Contact name">
          <input className="input" value={cn} onChange={e => setCn(e.target.value)} />
        </Field>
        <Field label="Contact email">
          <input type="email" className="input" value={ce} onChange={e => setCe(e.target.value)} />
        </Field>
        <Field label="Notes">
          <textarea className="textarea" rows={4} value={notes} onChange={e => setNotes(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
