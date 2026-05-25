import { ReactElement, ReactNode, cloneElement, useId } from 'react';

interface Props {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  /** A single form control (input/select/textarea). The id is wired automatically. */
  children: ReactElement<{ id?: string; 'aria-describedby'?: string }>;
}

/**
 * Couples a `<label>` to its control via a generated id, plus optional hint
 * and error text wired through `aria-describedby`.
 */
export function Field({ label, hint, error, children }: Props) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errId].filter(Boolean).join(' ') || undefined;

  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      {cloneElement(children, { id, 'aria-describedby': describedBy })}
      {hint && <p id={hintId} className="mt-1 text-xs text-ink-500">{hint}</p>}
      {error && (
        <p id={errId} role="alert" className="mt-1 text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
