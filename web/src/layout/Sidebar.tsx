import { NavLink } from 'react-router-dom';
import { useAuth, hasRole, Role } from '../lib/auth';

interface Item {
  to: string;
  label: string;
  roles?: Role[];
  end?: boolean;
}

const ITEMS: Item[] = [
  { to: '/',             label: 'Dashboard',    end: true },
  { to: '/clients',      label: 'Clients' },
  { to: '/engagements',  label: 'Engagements' },
  { to: '/time-entries', label: 'Time entries' },
  { to: '/reports',      label: 'Reports' },
  { to: '/users',        label: 'Users', roles: ['admin'] },
  { to: '/audit',        label: 'Audit log', roles: ['admin'] },
];

export function Sidebar() {
  const { user } = useAuth();

  return (
    <aside className="w-56 shrink-0 bg-white border-r border-ink-200 flex flex-col">
      <div className="px-4 py-4 border-b border-ink-200">
        <p className="text-sm font-semibold text-ink-900">Helix Advisory</p>
        <p className="text-xs text-ink-500">Internal Admin</p>
      </div>
      <nav aria-label="Primary" className="flex-1 px-2 py-3 space-y-0.5">
        {ITEMS.filter(item => !item.roles || hasRole(user, ...item.roles)).map(item => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              'block rounded-md px-3 py-1.5 text-sm transition ' +
              (isActive
                ? 'bg-accent-500/10 text-accent-700 font-medium'
                : 'text-ink-700 hover:bg-ink-100')
            }
          >
            {item.label}
          </NavLink>
        ))}
      </nav>
      <div className="px-4 py-3 border-t border-ink-200 text-xs text-ink-500">
        v1.4.1
      </div>
    </aside>
  );
}
