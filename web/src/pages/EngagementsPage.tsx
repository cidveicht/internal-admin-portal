import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader';
import { Pagination } from '../components/Pagination';
import { Spinner } from '../components/Spinner';
import { ErrorBox } from '../components/ErrorBox';
import { EmptyState } from '../components/EmptyState';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { Field } from '../components/Field';
import { useFetch } from '../lib/useFetch';
import { useAuth, hasRole } from '../lib/auth';
import { api } from '../lib/api';
import { useToast } from '../lib/toast';
import { describeError } from '../lib/errorMessages';
import { formatDate } from '../lib/format';

interface Engagement {
  id: number;
  title: string;
  status: 'active' | 'on_hold' | 'closed';
  starts_on: string;
  ends_on: string | null;
  budget_hours: number | null;
  hours_logged: number;
  client_id: number;
  client_name: string;
  manager_id: number;
  manager_name: string;
}

interface List {
  items: Engagement[];
  page: number;
  pageSize: number;
  total: number;
}

export function EngagementsPage() {
  const { user } = useAuth();
  const canEdit = hasRole(user, 'admin', 'manager');
  const [params, setParams] = useSearchParams();
  const page = parseInt(params.get('page') ?? '1', 10);
  const status = params.get('status') ?? '';
  const includeClosed = params.get('include_archived') === 'true';
  const presetClientId = params.get('client_id') ?? '';

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params);
    if (value === null || value === '') next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.delete('page');
    setParams(next);
  }

  const { data, loading, error, reload } = useFetch<List>(
    '/api/v1/engagements',
    {
      page,
      pageSize: 25,
      status: status || undefined,
      include_archived: includeClosed ? 'true' : undefined,
      client_id: presetClientId ? Number(presetClientId) : undefined,
    },
  );

  const [creating, setCreating] = useState(false);

  return (
    <div>
      <PageHeader
        title="Engagements"
        description="Each engagement is one piece of work for a single client."
        actions={canEdit ? (
          <button type="button" className="btn-primary" onClick={() => setCreating(true)}>New engagement</button>
        ) : undefined}
      />

      <div className="card p-3 mb-3 flex flex-wrap gap-3 items-center">
        <select
          className="select w-auto"
          value={status}
          onChange={(e) => setParam('status', e.target.value || null)}
          aria-label="Filter by status"
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="on_hold">On hold</option>
          <option value="closed">Closed</option>
        </select>
        <label className="flex items-center gap-2 text-sm text-ink-700">
          <input
            type="checkbox"
            checked={includeClosed}
            onChange={(e) => setParam('include_archived', e.target.checked ? 'true' : null)}
          />
          Include closed
        </label>
      </div>

      <div className="card">
        {loading && <div className="p-6"><Spinner /></div>}
        {error && <div className="p-4"><ErrorBox error={error} /></div>}
        {data && data.items.length === 0 && !loading && (
          <EmptyState title="No engagements match" description="Try clearing the filters." />
        )}
        {data && data.items.length > 0 && (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Title</th>
                  <th scope="col">Client</th>
                  <th scope="col">Status</th>
                  <th scope="col">Manager</th>
                  <th scope="col">Start</th>
                  <th scope="col">End</th>
                  <th scope="col" className="text-right">Hours / Budget</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map(e => {
                  const budget = e.budget_hours == null ? null : Number(e.budget_hours);
                  const logged = Number(e.hours_logged) || 0;
                  const overBudget = budget != null && budget > 0 && logged > budget;
                  return (
                    <tr key={e.id}>
                      <td>
                        <Link to={`/engagements/${e.id}`} className="text-accent-600 hover:underline">{e.title}</Link>
                      </td>
                      <td>
                        <Link to={`/clients/${e.client_id}`} className="hover:underline">{e.client_name}</Link>
                      </td>
                      <td><StatusBadge value={e.status} /></td>
                      <td>{e.manager_name}</td>
                      <td className="font-mono text-xs">{formatDate(e.starts_on)}</td>
                      <td className="font-mono text-xs">{formatDate(e.ends_on)}</td>
                      <td className={'text-right font-mono ' + (overBudget ? 'text-red-700' : '')}>
                        {logged.toFixed(2)}
                        {budget != null ? ` / ${budget.toFixed(0)}` : ''}
                      </td>
                    </tr>
                  );
                })}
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
              onPageChange={(p) => setParam('page', String(p))}
            />
          </div>
        )}
      </div>

      {creating && (
        <CreateEngagementModal
          presetClientId={presetClientId ? Number(presetClientId) : null}
          onClose={() => setCreating(false)}
          onCreated={() => { setCreating(false); reload(); }}
        />
      )}
    </div>
  );
}

function CreateEngagementModal({
  presetClientId, onClose, onCreated,
}: { presetClientId: number | null; onClose: () => void; onCreated: () => void }) {
  const { show } = useToast();
  const { data: clients } = useFetch<{ items: { id: number; name: string }[] }>(
    '/api/v1/clients', { pageSize: 200, archived: 'false' },
  );
  const { data: managers } = useFetch<{
    items: { id: number; full_name: string; role: string; is_active: boolean }[];
  }>('/api/v1/users', { pageSize: 200 });

  const [clientId, setClientId] = useState(presetClientId?.toString() ?? '');
  const [managerId, setManagerId] = useState('');
  const [title, setTitle] = useState('');
  const [startsOn, setStartsOn] = useState(new Date().toISOString().slice(0, 10));
  const [endsOn, setEndsOn] = useState('');
  const [budget, setBudget] = useState('');
  const [busy, setBusy] = useState(false);

  const dateInvalid = !!endsOn && endsOn < startsOn;

  async function submit() {
    setBusy(true);
    try {
      await api('/api/v1/engagements', {
        method: 'POST',
        body: {
          client_id: Number(clientId),
          manager_id: Number(managerId),
          title: title.trim(),
          starts_on: startsOn,
          ends_on: endsOn || null,
          budget_hours: budget ? Number(budget) : null,
        },
      });
      show('success', 'Engagement created');
      onCreated();
    } catch (err) {
      show('error', describeError(err));
    } finally {
      setBusy(false);
    }
  }

  // Only active managers / admins can lead an engagement. Filter on the
  // client side -- the user list is small and saves a server-side filter we
  // don't otherwise need.
  const eligibleManagers = managers?.items.filter(
    m => m.is_active && (m.role === 'admin' || m.role === 'manager'),
  ) ?? [];

  const canSubmit = !!clientId && !!managerId && !!title.trim() && !!startsOn && !dateInvalid;

  return (
    <Modal
      open
      title="New engagement"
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
        <Field label="Client">
          <select className="select" value={clientId} onChange={e => setClientId(e.target.value)}>
            <option value="">Select…</option>
            {clients?.items.map(c => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Manager">
          <select className="select" value={managerId} onChange={e => setManagerId(e.target.value)}>
            <option value="">Select…</option>
            {eligibleManagers.map(m => (
              <option key={m.id} value={m.id}>{m.full_name}</option>
            ))}
          </select>
        </Field>
        <Field label="Title">
          <input className="input" value={title} onChange={e => setTitle(e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Starts on">
            <input type="date" className="input" value={startsOn} onChange={e => setStartsOn(e.target.value)} />
          </Field>
          <Field
            label="Ends on"
            error={dateInvalid ? 'End date must be on or after the start date.' : undefined}
          >
            <input type="date" className="input" value={endsOn} onChange={e => setEndsOn(e.target.value)} />
          </Field>
        </div>
        <Field label="Budget hours" hint="Optional. Leave blank if unbudgeted.">
          <input type="number" min="0" step="0.5" className="input" value={budget} onChange={e => setBudget(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
