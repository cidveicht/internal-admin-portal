import { useEffect, useState } from 'react';

/**
 * Returns `value` after it has stayed stable for `delay` milliseconds. Used by
 * filter inputs so we don't fire a request on every keystroke -- the search
 * input on Clients was previously hitting the API around 10 times per
 * three-letter query.
 */
export function useDebouncedValue<T>(value: T, delay = 250): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}
