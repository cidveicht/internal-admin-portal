import { useState } from 'react';
import { PageHeader } from '../components/PageHeader';
import { Pagination } from '../components/Pagination';
import { Spinner } from '../components/Spinner';
import { ErrorBox } from '../components/ErrorBox';
import { EmptyState } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { Field } from '../components/Field';
import { useFetch } from '../lib/useFetch';
import { useDebouncedValue } from '../lib/useDebouncedValue';
import { formatDateTime } from '../lib/format';

interface Entry {
  // audit_log.id is BIGSERIAL so node-postgres returns it as a string by default.
  // Strings are perfectly serviceable as React keys; we just don't do arithmetic
  // on them.
  id: string | number;
  action: string;
  target_type: string | null;
  target_id: string | null;
  payload: Record<string, unknown> | null;
  ip: string | null;
  created_at: string;
  actor_role: string | null;
  actor_id: number | null;
  actor_name: string | null;
  actor_email: string | null;
}

export function AuditPage() {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const debouncedAction = useDebouncedValue(action, 250);
  const [targetType, setTargetType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [showing, setShowing] = useState<Entry | null>(null);

  const { data, loading, error } = useFetch<{
    items: Entry[]; page: number; pageSize: number; total: number;
  }>('/api/v1/audit', {
    page, pageSize: 50,
    action: debouncedAction || undefined,
    target_type: targetType || undefined,
    from: from || undefined,
    to: to || undefined,
  });

  function clearFilters() {
    setAction('');
    setTargetType('');
    setFrom('');
    setTo('');
    setPage(1);
  }

  return (
    <div>
      <PageHeader
        title="Audit log"
        description="Every change made through the portal is recorded here. The log is append-only — entries cannot be edited or deleted."
        actions={
          <button type="button" className="text-sm text-ink-500 hover:text-ink-900 underline" onClick={clearFilters}>
            Clear filters
          </button>
        }
      />

      <div className="card p-3 mb-3 flex flex-wrap gap-3 items-end">
        <Field label="Action contains" hint="e.g. clients, http.post">
          <input
            className="input"
            value={action}
            onChange={e => { setAction(e.target.value); setPage(1); }}
            placeholder="e.g. http.post.clients"
          />
        </Field>
        <Field label="Target type">
          <select
            className="select"
            value={targetType}
            onChange={e => { setTargetType(e.target.value); setPage(1); }}
          >
            <option value="">Any</option>
            <option value="auth">auth</option>
            <option value="clients">clients</option>
            <option value="engagements">engagements</option>
            <option value="time-entries">time-entries</option>
            <option value="users">users</option>
          </select>
        </Field>
        <Field label="From">
          <input type="date" className="input" value={from} onChange={e => { setFrom(e.target.value); setPage(1); }} />
        </Field>
        <Field label="To">
          <input type="date" className="input" value={to} onChange={e => { setTo(e.target.value); setPage(1); }} />
        </Field>
      </div>

      <div className="card">
        {loading && <div className="p-6"><Spinner /></div>}
        {error && <div className="p-4"><ErrorBox error={error} /></div>}
        {data && data.items.length === 0 && !loading && (
          <EmptyState title="No audit entries match" />
        )}
        {data && data.items.length > 0 && (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Actor</th>
                  <th scope="col">Action</th>
                  <th scope="col">Target</th>
                  <th scope="col">IP</th>
                  <th scope="col"><span className="sr-only">Payload</span></th>
                </tr>
              </thead>
              <tbody>
                {data.items.map(e => (
                  <tr key={String(e.id)}>
                    <td className="whitespace-nowrap font-mono text-xs">{formatDateTime(e.created_at)}</td>
                    <td>
                      {e.actor_name ?? <span className="text-ink-500">deleted user</span>}
                      {e.actor_role && <span className="text-ink-500"> ({e.actor_role})</span>}
                    </td>
                    <td className="font-mono text-xs">{e.action}</td>
                    <td className="font-mono text-xs">
                      {e.target_type ?? '—'}
                      {e.target_id ? ` / ${e.target_id}` : ''}
                    </td>
                    <td className="font-mono text-xs text-ink-500">{e.ip ?? '—'}</td>
                    <td>
                      <button type="button" className="text-sm text-accent-600 hover:underline" onClick={() => setShowing(e)}>
                        View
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

      {showing && (
        <Modal
          open
          title={`Audit entry #${showing.id}`}
          onClose={() => setShowing(null)}
          footer={<button type="button" className="btn-primary" onClick={() => setShowing(null)}>Close</button>}
        >
          <dl className="space-y-2 text-sm">
            <div>
              <dt className="label">Action</dt>
              <dd className="font-mono">{showing.action}</dd>
            </div>
            <div>
              <dt className="label">Actor</dt>
              <dd>
                {showing.actor_name ?? '—'}{' '}
                {showing.actor_email && <span className="text-ink-500">({showing.actor_email})</span>}
              </dd>
            </div>
            <div>
              <dt className="label">Target</dt>
              <dd className="font-mono">
                {showing.target_type ?? '—'}
                {showing.target_id ? ' / ' + showing.target_id : ''}
              </dd>
            </div>
            <div>
              <dt className="label">Payload (sensitive keys redacted)</dt>
              <dd>
                {showing.payload && Object.keys(showing.payload).length > 0 ? (
                  <pre className="bg-ink-100 rounded p-3 text-xs font-mono overflow-x-auto whitespace-pre-wrap">
                    {JSON.stringify(showing.payload, null, 2)}
                  </pre>
                ) : (
                  <p className="text-sm text-ink-500">(no payload)</p>
                )}
              </dd>
            </div>
          </dl>
        </Modal>
      )}
    </div>
  );
}
