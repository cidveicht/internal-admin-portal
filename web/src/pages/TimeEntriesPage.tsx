import { useEffect, useState } from 'react';
import { PageHeader } from '../components/PageHeader';
import { Pagination } from '../components/Pagination';
import { Spinner } from '../components/Spinner';
import { ErrorBox } from '../components/ErrorBox';
import { EmptyState } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { Field } from '../components/Field';
import { useFetch } from '../lib/useFetch';
import { useAuth, hasRole } from '../lib/auth';
import { api } from '../lib/api';
import { useToast } from '../lib/toast';
import { describeError } from '../lib/errorMessages';
import { formatDate, formatHours } from '../lib/format';

interface Entry {
  id: number;
  worked_on: string;
  hours: string;
  description: string;
  billable: boolean;
  user_name: string;
  client_name: string;
  engagement_id: number;
  engagement_title: string;
}

interface List {
  items: Entry[];
  page: number;
  pageSize: number;
  total: number;
}

interface Engagement {
  id: number;
  title: string;
  client_name: string;
}

export function TimeEntriesPage() {
  const { user } = useAuth();
  const canCreate = hasRole(user, 'admin', 'manager', 'analyst');

  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [creating, setCreating] = useState(false);

  const { data, loading, error, reload } = useFetch<List>(
    '/api/v1/time-entries',
    { page, pageSize: 25 },
  );

  return (
    <div>
      <PageHeader
        title="Time entries"
        description="Hours logged against engagements. You'll see your own entries here unless you're a manager or admin."
        actions={canCreate ? (
          <button type="button" className="btn-primary" onClick={() => setCreating(true)}>Log time</button>
        ) : undefined}
      />

      <div className="card">
        {loading && <div className="p-6"><Spinner /></div>}
        {error && <div className="p-4"><ErrorBox error={error} /></div>}
        {data && data.items.length === 0 && !loading && (
          <EmptyState
            title="No time entries"
            description={canCreate ? 'Log your first hours with the button above.' : 'Nothing has been logged yet.'}
          />
        )}
        {data && data.items.length > 0 && (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">User</th>
                  <th scope="col">Client</th>
                  <th scope="col">Engagement</th>
                  <th scope="col" className="text-right">Hours</th>
                  <th scope="col">Billable</th>
                  <th scope="col">Description</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {data.items.map(e => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap font-mono text-xs">{formatDate(e.worked_on)}</td>
                    <td>{e.user_name}</td>
                    <td>{e.client_name}</td>
                    <td className="max-w-[14rem] truncate">{e.engagement_title}</td>
                    <td className="text-right font-mono">{formatHours(e.hours)}</td>
                    <td>{e.billable ? 'Yes' : 'No'}</td>
                    <td className="max-w-[20rem] truncate text-ink-500">{e.description}</td>
                    <td>
                      <button
                        type="button"
                        className="text-sm text-accent-600 hover:underline"
                        onClick={() => setEditing(e)}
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
        <TimeEntryModal
          mode="create"
          onClose={() => setCreating(false)}
          onSaved={() => { setCreating(false); reload(); }}
        />
      )}
      {editing && (
        <TimeEntryModal
          mode="edit"
          entry={editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); reload(); }}
        />
      )}
    </div>
  );
}

interface TimeEntryModalProps {
  mode: 'create' | 'edit';
  entry?: Entry;
  onClose: () => void;
  onSaved: () => void;
}

function TimeEntryModal({ mode, entry, onClose, onSaved }: TimeEntryModalProps) {
  const { show } = useToast();
  const { data: engagements } = useFetch<{ items: Engagement[] }>(
    '/api/v1/engagements', { pageSize: 200 },
  );

  // Form state. Re-opening the edit modal used to keep the previous entry's
  // description on screen (1.4.0 bug); we now key the effect on entry.id so
  // the fields re-sync when the prop changes.
  const [engagementId, setEngagementId] = useState(entry?.engagement_id?.toString() ?? '');
  const [workedOn, setWorkedOn] = useState(entry?.worked_on ?? new Date().toISOString().slice(0, 10));
  const [hours, setHours] = useState(entry?.hours ?? '1');
  const [description, setDescription] = useState(entry?.description ?? '');
  const [billable, setBillable] = useState(entry?.billable ?? true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!entry) return;
    setEngagementId(entry.engagement_id.toString());
    setWorkedOn(entry.worked_on);
    setHours(entry.hours);
    setDescription(entry.description);
    setBillable(entry.billable);
  }, [entry?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit() {
    setBusy(true);
    try {
      const body = {
        engagement_id: Number(engagementId),
        worked_on: workedOn,
        hours: Number(hours),
        description: description.trim(),
        billable,
      };
      if (mode === 'create') {
        await api('/api/v1/time-entries', { method: 'POST', body });
        show('success', 'Time logged');
      } else {
        await api(`/api/v1/time-entries/${entry!.id}`, { method: 'PATCH', body });
        show('success', 'Entry updated');
      }
      onSaved();
    } catch (err) {
      show('error', describeError(err));
    } finally {
      setBusy(false);
    }
  }

  const canSubmit = !!engagementId && !!description.trim() && !!hours && Number(hours) > 0;

  return (
    <Modal
      open
      title={mode === 'create' ? 'Log time' : 'Edit time entry'}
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
      <div className="space-y-3">
        <Field label="Engagement">
          <select className="select" value={engagementId} onChange={e => setEngagementId(e.target.value)}>
            <option value="">Select…</option>
            {engagements?.items.map(e => (
              <option key={e.id} value={e.id}>
                {e.client_name} — {e.title}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date">
            <input type="date" className="input" value={workedOn} onChange={e => setWorkedOn(e.target.value)} />
          </Field>
          <Field label="Hours">
            <input
              type="number" min="0.25" max="24" step="0.25"
              className="input"
              value={hours}
              onChange={e => setHours(e.target.value)}
            />
          </Field>
        </div>
        <Field label="Description">
          <textarea
            className="textarea" rows={3}
            value={description}
            onChange={e => setDescription(e.target.value)}
          />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={billable} onChange={e => setBillable(e.target.checked)} />
          Billable
        </label>
      </div>
    </Modal>
  );
}
