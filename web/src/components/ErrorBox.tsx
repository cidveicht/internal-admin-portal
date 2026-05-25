import { describeError } from '../lib/errorMessages';

export function ErrorBox({ error }: { error: unknown }) {
  return (
    <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
      {describeError(error)}
    </div>
  );
}
