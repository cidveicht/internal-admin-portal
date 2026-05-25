import { Link, useParams } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader';
import { Spinner } from '../components/Spinner';
import { ErrorBox } from '../components/ErrorBox';
import { useFetch } from '../lib/useFetch';
import { StatusBadge } from '../components/StatusBadge';
import { formatDate, formatHours } from '../lib/format';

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
  created_at: string;
  updated_at: string;
}

interface TimeEntry {
  id: number;
  worked_on: string;
  hours: string;
  description: string;
  billable: boolean;
  user_name: string;
}

export function EngagementDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data, loading, error } = useFetch<Engagement>(`/api/v1/engagements/${id}`);
  const { data: timeEntries } = useFetch<{ items: TimeEntry[] }>(
    '/api/v1/time-entries',
    { engagement_id: Number(id), pageSize: 100 },
  );

  if (loading) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  if (!data) return null;

  // The server returns hours_logged as a number (cast to ::float) but
  // budget_hours travelled as a string for a long time before we set up the
  // pg type parsers. Be defensive: string truthiness once gave us a 100% red
  // bar against a zero budget.
  const budget = data.budget_hours == null ? null : Number(data.budget_hours);
  const logged = Number(data.hours_logged) || 0;
  const pct = budget && budget > 0 ? Math.min(100, (logged / budget) * 100) : 0;
  const overBudget = budget != null && budget > 0 && logged > budget;

  return (
    <div>
      <PageHeader
        title={data.title}
        description={
          <>
            <Link to={`/clients/${data.client_id}`} className="text-accent-600 hover:underline">
              {data.client_name}
            </Link>
            {' \u2022 '}
            Managed by {data.manager_name}
          </>
        }
      />

      <div className="grid lg:grid-cols-3 gap-4 mb-4">
        <div className="card p-4">
          <p className="label">Status</p>
          <p className="text-sm"><StatusBadge value={data.status} /></p>
        </div>
        <div className="card p-4">
          <p className="label">Dates</p>
          <p className="text-sm font-mono">
            {formatDate(data.starts_on)} → {formatDate(data.ends_on)}
          </p>
        </div>
        <div className="card p-4">
          <p className="label">Hours / Budget</p>
          <p className={'text-sm font-mono ' + (overBudget ? 'text-red-700' : '')}>
            {formatHours(logged)}
            {budget != null ? ` / ${budget.toFixed(0)}` : ' / —'}
          </p>
          {budget != null && budget > 0 && (
            <div className="mt-2 h-1.5 bg-ink-100 rounded overflow-hidden">
              <div
                className={'h-full ' + (overBudget ? 'bg-red-500' : 'bg-accent-500')}
                style={{ width: `${pct}%` }}
              />
            </div>
          )}
        </div>
      </div>

      <section className="card">
        <header className="flex items-center justify-between border-b border-ink-200 px-4 py-3">
          <h2 className="text-sm font-semibold">Time entries</h2>
        </header>
        {timeEntries && timeEntries.items.length === 0 ? (
          <p className="p-6 text-sm text-ink-500">Nothing logged on this engagement yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>User</th>
                  <th className="text-right">Hours</th>
                  <th>Billable</th>
                  <th>Description</th>
                </tr>
              </thead>
              <tbody>
                {timeEntries?.items.map(t => (
                  <tr key={t.id}>
                    <td className="whitespace-nowrap font-mono text-xs">{formatDate(t.worked_on)}</td>
                    <td>{t.user_name}</td>
                    <td className="text-right font-mono">{formatHours(t.hours)}</td>
                    <td>{t.billable ? 'Yes' : 'No'}</td>
                    <td className="max-w-[28rem] truncate text-ink-500">{t.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
