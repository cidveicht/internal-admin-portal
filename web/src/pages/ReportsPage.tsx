import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader';
import { Pagination } from '../components/Pagination';
import { Spinner } from '../components/Spinner';
import { ErrorBox } from '../components/ErrorBox';
import { EmptyState } from '../components/EmptyState';
import { Field } from '../components/Field';
import { useFetch } from '../lib/useFetch';
import { downloadAuthed } from '../lib/api';
import { useToast } from '../lib/toast';
import { describeError } from '../lib/errorMessages';
import { formatDate, formatHours } from '../lib/format';

interface Row {
  time_entry_id: number;
  worked_on: string;
  hours: string;
  billable: boolean;
  description: string;
  user_name: string;
  user_role: string;
  engagement_title: string;
  client_name: string;
}

interface Result {
  items: Row[];
  page: number;
  pageSize: number;
  total: number;
  summary: { total_hours: number; billable_hours: number };
}

interface ClientOpt { id: number; name: string }
interface UserOpt { id: number; full_name: string; role: string }
interface EngagementOpt { id: number; title: string; client_name: string }

// Keys we recognise from the URL. Anything else is ignored, which stops stray
// params (e.g. analytics tags) from being echoed to the API and polluting the
// useFetch cache key.
const FILTER_KEYS = [
  'client_id', 'engagement_id', 'user_id', 'role',
  'from', 'to', 'billable', 'sort', 'direction', 'page',
] as const;

/**
 * The report builder is the only page the analyst team uses every day, so the
 * filter state is mirrored to the URL: a report you've built can be sent to a
 * colleague and arrive at the same view.
 */
export function ReportsPage() {
  const [params, setParams] = useSearchParams();
  const { show } = useToast();
  const [exportingCsv, setExportingCsv] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const filters = useMemo(() => {
    const obj: Record<string, string> = {};
    for (const key of FILTER_KEYS) {
      const v = params.get(key);
      if (v != null && v !== '') obj[key] = v;
    }
    return obj;
  }, [params]);

  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value === null || value === '') next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };

  const page = parseInt(filters.page ?? '1', 10);

  const { data, loading, error } = useFetch<Result>('/api/v1/reports/run', {
    ...filters,
    page,
    pageSize: 50,
  });

  const { data: clients } = useFetch<{ items: ClientOpt[] }>(
    '/api/v1/clients', { pageSize: 200, archived: 'false' },
  );
  const { data: users } = useFetch<{ items: UserOpt[] }>(
    '/api/v1/users', { pageSize: 200 },
  );
  const { data: engagements } = useFetch<{ items: EngagementOpt[] }>(
    '/api/v1/engagements', { pageSize: 200, include_archived: 'true' },
  );

  async function exportFile(ext: 'csv' | 'pdf') {
    const setBusy = ext === 'csv' ? setExportingCsv : setExportingPdf;
    if ((ext === 'csv' ? exportingCsv : exportingPdf)) return;
    setBusy(true);
    try {
      const url = `/api/v1/reports/run.${ext}`;
      const filename = `report-${new Date().toISOString().slice(0, 10)}.${ext}`;
      await downloadAuthed(url, filters, filename);
    } catch (err) {
      show('error', describeError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Reports"
        description="Build a filtered view of time entries across clients, engagements, and users. Export to CSV or PDF when you're ready."
        actions={
          <>
            <button type="button" className="btn-outline" onClick={() => exportFile('csv')} disabled={exportingCsv}>
              {exportingCsv ? 'Exporting…' : 'Export CSV'}
            </button>
            <button type="button" className="btn-outline" onClick={() => exportFile('pdf')} disabled={exportingPdf}>
              {exportingPdf ? 'Exporting…' : 'Export PDF'}
            </button>
          </>
        }
      />

      <div className="card p-4 mb-3">
        <div className="grid md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2">
            <Field label="Client">
              <select className="select" value={filters.client_id ?? ''} onChange={e => set('client_id', e.target.value || null)}>
                <option value="">All clients</option>
                {clients?.items.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </Field>
          </div>
          <div className="lg:col-span-2">
            <Field label="Engagement">
              <select className="select" value={filters.engagement_id ?? ''} onChange={e => set('engagement_id', e.target.value || null)}>
                <option value="">All engagements</option>
                {engagements?.items.map(e => (
                  <option key={e.id} value={e.id}>{e.client_name} — {e.title}</option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="User">
            <select className="select" value={filters.user_id ?? ''} onChange={e => set('user_id', e.target.value || null)}>
              <option value="">All users</option>
              {users?.items.map(u => (
                <option key={u.id} value={u.id}>{u.full_name}</option>
              ))}
            </select>
          </Field>
          <Field label="Role">
            <select className="select" value={filters.role ?? ''} onChange={e => set('role', e.target.value || null)}>
              <option value="">Any</option>
              <option value="admin">Admin</option>
              <option value="manager">Manager</option>
              <option value="analyst">Analyst</option>
              <option value="viewer">Viewer</option>
            </select>
          </Field>
          <Field label="From">
            <input type="date" className="input" value={filters.from ?? ''} onChange={e => set('from', e.target.value || null)} />
          </Field>
          <Field label="To">
            <input type="date" className="input" value={filters.to ?? ''} onChange={e => set('to', e.target.value || null)} />
          </Field>
          <Field label="Billable">
            <select className="select" value={filters.billable ?? ''} onChange={e => set('billable', e.target.value || null)}>
              <option value="">Both</option>
              <option value="true">Billable only</option>
              <option value="false">Non-billable only</option>
            </select>
          </Field>
          <Field label="Sort">
            <select className="select" value={filters.sort ?? 'worked_on'} onChange={e => set('sort', e.target.value)}>
              <option value="worked_on">Date</option>
              <option value="hours">Hours</option>
              <option value="client_name">Client</option>
              <option value="user_name">User</option>
            </select>
          </Field>
        </div>
        <div className="mt-3 flex justify-between items-center">
          <p className="text-xs text-ink-500">
            {data && (
              <>
                Total hours <strong className="text-ink-900">{formatHours(data.summary.total_hours)}</strong>
                {' \u2022 '}
                Billable <strong className="text-ink-900">{formatHours(data.summary.billable_hours)}</strong>
              </>
            )}
          </p>
          <button
            type="button"
            className="text-sm text-ink-500 hover:text-ink-900 underline"
            onClick={() => setParams(new URLSearchParams())}
          >
            Reset filters
          </button>
        </div>
      </div>

      <div className="card">
        {loading && <div className="p-6"><Spinner /></div>}
        {error && <div className="p-4"><ErrorBox error={error} /></div>}
        {data && data.items.length === 0 && !loading && (
          <EmptyState title="No matching entries" description="Adjust your filters and try again." />
        )}
        {data && data.items.length > 0 && (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Client</th>
                  <th scope="col">Engagement</th>
                  <th scope="col">User</th>
                  <th scope="col" className="text-right">Hours</th>
                  <th scope="col">Billable</th>
                  <th scope="col">Description</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map(r => (
                  <tr key={r.time_entry_id}>
                    <td className="whitespace-nowrap font-mono text-xs">{formatDate(r.worked_on)}</td>
                    <td>{r.client_name}</td>
                    <td className="max-w-[14rem] truncate">{r.engagement_title}</td>
                    <td>{r.user_name}</td>
                    <td className="text-right font-mono">{formatHours(r.hours)}</td>
                    <td>{r.billable ? 'Yes' : 'No'}</td>
                    <td className="max-w-[24rem] truncate text-ink-500">{r.description}</td>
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
              onPageChange={(p) => set('page', String(p))}
            />
          </div>
        )}
      </div>
    </div>
  );
}
