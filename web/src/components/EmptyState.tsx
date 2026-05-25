import { ReactNode } from 'react';

export function EmptyState({
  title,
  description,
  action,
}: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="text-center py-12 px-6">
      <h3 className="text-base font-medium text-ink-900">{title}</h3>
      {description && <p className="mt-1 text-sm text-ink-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
