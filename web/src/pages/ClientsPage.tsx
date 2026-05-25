import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader';
import { Pagination } from '../components/Pagination';
import { Spinner } from '../components/Spinner';
import { ErrorBox } from '../components/ErrorBox';
import { EmptyState } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { Field } from '../components/Field';
import { useFetch } from '../lib/useFetch';
import { useAuth, hasRole } from '../lib/auth';
import { api, downloadAuthed } from '../lib/api';
import { useToast } from '../lib/toast';
import { describeError } from '../lib/errorMessages';
import { useDebouncedValue } from '../lib/useDebouncedValue';
import { formatDate } from '../lib/format';

interface Client {
  id: number;
  name: string;
  contact_name: string | null;
  contact_email: string | null;
  is_archived: boolean;
  created_at: string;
}

interface ClientList {
  items: Client[];
  page: number;
  pageSize: number;
  total: number;
}

export function ClientsPage() {
  const { user } = useAuth();
  const { show } = useToast();
  const canEdit = hasRole(user, 'admin', 'manager');

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [archived, setArchived] = useState<'true' | 'false' | ''>('false');
  const [creating, setCreating] = useState(false);
  const [exporting, setExporting] = useState(false);

  const { data, loading, error, reload } = useFetch<ClientList>(
    '/api/v1/clients',
    { page, pageSize: 25, q: debouncedSearch || undefined, archived: archived || undefined },
  );

  async function exportCsv() {
    if (exporting) return;
    setExporting(true);
    try {
      await downloadAuthed('/api/v1/clients/export.csv', undefined, 'clients.csv');
    } catch (err) {
      show('error', describeError(err));
    } finally {
      setExporting(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Clients"
        description="The firm's clients and primary contacts."
        actions={
          <>
            <button type="button" className="btn-outline" onClick={exportCsv} disabled={exporting}>
              {exporting ? 'Exporting…' : 'Export CSV'}
            </button>
            {canEdit && (
              <button type="button" className="btn-primary" onClick={() => setCreating(true)}>
                New client
              </button>
            )}
          </>
        }
      />

      <div className="card p-3 mb-3 flex flex-wrap gap-3">
        <input
          type="search"
          className="input flex-1 min-w-[14rem]"
          placeholder="Search by name…"
          value={search}
          onChange={e => { setSearch(e.target.value); setPage(1); }}
          aria-label="Search clients"
        />
        <select
          className="select w-auto"
          value={archived}
          onChange={e => { setArchived(e.target.value as 'true' | 'false' | ''); setPage(1); }}
          aria-label="Filter by archived state"
        >
          <option value="false">Active only</option>
          <option value="true">Archived only</option>
          <option value="">All</option>
        </select>
      </div>

      <div className="card">
        {loading && <div className="p-6"><Spinner /></div>}
        {error && <div className="p-4"><ErrorBox error={error} /></div>}
        {data && data.items.length === 0 && !loading && (
          <EmptyState
            title="No clients match"
            description={canEdit ? "Once you add a client they'll appear here." : 'Try clearing your filters.'}
            action={canEdit ? <button type="button" className="btn-primary" onClick={() => setCreating(true)}>New client</button> : undefined}
          />
        )}
        {data && data.items.length > 0 && (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Contact</th>
                  <th scope="col">Email</th>
                  <th scope="col">Status</th>
                  <th scope="col">Created</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map(c => (
                  <tr key={c.id}>
                    <td>
                      <Link to={`/clients/${c.id}`} className="text-accent-600 hover:underline">
                        {c.name}
                      </Link>
                    </td>
                    <td>{c.contact_name ?? '—'}</td>
                    <td className="text-ink-500">{c.contact_email ?? '—'}</td>
                    <td>
                      {c.is_archived
                        ? <span className="badge bg-ink-100 text-ink-700">Archived</span>
                        : <span className="badge bg-emerald-100 text-emerald-800">Active</span>}
                    </td>
                    <td className="font-mono text-xs text-ink-700">{formatDate(c.created_at)}</td>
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
        <CreateClientModal
          onClose={() => setCreating(false)}
          onCreated={() => { setCreating(false); reload(); show('success', 'Client created'); }}
        />
      )}
    </div>
  );
}

function CreateClientModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const { show } = useToast();
  const [name, setName] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!name.trim()) return;
    setBusy(true);
    try {
      await api('/api/v1/clients', {
        method: 'POST',
        body: {
          name: name.trim(),
          contact_name: contactName.trim() || null,
          contact_email: contactEmail.trim() || null,
          notes: notes.trim() || null,
        },
      });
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
      title="New client"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="btn-primary" onClick={submit} disabled={busy || !name.trim()}>
            {busy ? 'Saving…' : 'Create'}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Name">
          <input className="input" value={name} onChange={e => setName(e.target.value)} />
        </Field>
        <Field label="Contact name">
          <input className="input" value={contactName} onChange={e => setContactName(e.target.value)} />
        </Field>
        <Field label="Contact email">
          <input type="email" className="input" value={contactEmail} onChange={e => setContactEmail(e.target.value)} />
        </Field>
        <Field label="Notes">
          <textarea className="textarea" rows={3} value={notes} onChange={e => setNotes(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
