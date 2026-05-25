import { Link } from 'react-router-dom';
import { useFetch } from '../lib/useFetch';
import { Spinner } from '../components/Spinner';
import { ErrorBox } from '../components/ErrorBox';
import { PageHeader } from '../components/PageHeader';
import { BarChart } from '../components/BarChart';
import { formatDate, formatHours } from '../lib/format';

interface DashboardData {
  kpis: {
    active_clients: number;
    active_engagements: number;
    users: number;
    hours_30d: number;
  };
  recent_entries: Array<{
    id: number; worked_on: string; hours: string;
    description: string; user_name: string;
    engagement_title: string; client_name: string;
  }>;
  hours_by_client: Array<{ client_id: number; client_name: string; hours: number }>;
  hours_by_day: Array<{ day: string; hours: number }>;
}

export function DashboardPage() {
  const { data, loading, error } = useFetch<DashboardData>('/api/v1/dashboard');

  if (loading) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  if (!data) return null;

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="A quick read on activity over the last 30 days."
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <Kpi label="Active clients"     value={data.kpis.active_clients} />
        <Kpi label="Active engagements" value={data.kpis.active_engagements} />
        <Kpi label="Active users"       value={data.kpis.users} />
        <Kpi label="Hours (last 30d)"   value={formatHours(data.kpis.hours_30d)} />
      </div>

      <div className="grid lg:grid-cols-2 gap-4 mb-6">
        <section className="card p-4">
          <h2 className="text-sm font-semibold text-ink-900 mb-2">Hours per day (last 14 days)</h2>
          <BarChart
            ariaLabel="Hours logged per day, last 14 days"
            data={data.hours_by_day.map(d => ({
              label: d.day.slice(5),
              value: d.hours,
            }))}
          />
        </section>
        <section className="card p-4">
          <h2 className="text-sm font-semibold text-ink-900 mb-2">Top clients by hours (30d)</h2>
          {data.hours_by_client.length === 0 ? (
            <p className="text-sm text-ink-500">No activity in the last 30 days.</p>
          ) : (
            (() => {
              const max = Math.max(...data.hours_by_client.map(x => x.hours), 1);
              return (
                <ul className="space-y-1">
                  {data.hours_by_client.map(c => {
                    const pct = (c.hours / max) * 100;
                    return (
                      <li key={c.client_id}>
                        <div className="flex justify-between text-sm">
                          <Link to={`/clients/${c.client_id}`} className="hover:underline">{c.client_name}</Link>
                          <span className="font-mono text-ink-700">{formatHours(c.hours)}</span>
                        </div>
                        <div className="h-1.5 rounded bg-ink-100 overflow-hidden">
                          <div className="h-full bg-accent-500" style={{ width: `${pct}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              );
            })()
          )}
        </section>
      </div>

      <section className="card">
        <header className="flex items-center justify-between border-b border-ink-200 px-4 py-3">
          <h2 className="text-sm font-semibold text-ink-900">Recent time entries</h2>
          <Link to="/time-entries" className="text-sm text-accent-600 hover:underline">
            View all →
          </Link>
        </header>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>User</th>
                <th>Client</th>
                <th>Engagement</th>
                <th className="text-right">Hours</th>
                <th>Description</th>
              </tr>
            </thead>
            <tbody>
              {data.recent_entries.map(e => (
                <tr key={e.id}>
                  <td className="whitespace-nowrap font-mono text-xs text-ink-700">{formatDate(e.worked_on)}</td>
                  <td>{e.user_name}</td>
                  <td>{e.client_name}</td>
                  <td className="max-w-[16rem] truncate">{e.engagement_title}</td>
                  <td className="text-right font-mono">{formatHours(e.hours)}</td>
                  <td className="max-w-[24rem] truncate text-ink-500">{e.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="card p-4">
      <p className="text-xs uppercase tracking-wide text-ink-500">{label}</p>
      <p className="text-2xl font-semibold text-ink-900 mt-1">{value}</p>
    </div>
  );
}
