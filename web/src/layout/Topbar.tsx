import { useAuth } from '../lib/auth';
import { RoleBadge } from '../components/StatusBadge';

export function Topbar() {
  const { user, logout } = useAuth();
  return (
    <header className="h-14 bg-white border-b border-ink-200 flex items-center justify-end px-6 gap-4">
      {user && (
        <>
          <div className="text-right leading-tight">
            <p className="text-sm font-medium text-ink-900">{user.full_name}</p>
            <p className="text-xs text-ink-500">{user.email}</p>
          </div>
          <RoleBadge value={user.role} />
          <button type="button" className="btn-outline" onClick={logout}>
            Sign out
          </button>
        </>
      )}
    </header>
  );
}
