import { titleCase } from '../lib/format';

const CLASSES: Record<string, string> = {
  active: 'badge-active',
  on_hold: 'badge-on-hold',
  closed: 'badge-closed',
};

export function StatusBadge({ value }: { value: string }) {
  const cls = CLASSES[value] ?? 'badge bg-ink-100 text-ink-700';
  return <span className={cls}>{titleCase(value)}</span>;
}

export function RoleBadge({ value }: { value: string }) {
  const cls =
    value === 'admin' ? 'role-admin'
    : value === 'manager' ? 'role-manager'
    : value === 'analyst' ? 'role-analyst'
    : 'role-viewer';
  return <span className={cls}>{titleCase(value)}</span>;
}
