interface Props {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}

export function Pagination({ page, pageSize, total, onPageChange }: Props) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  return (
    <nav
      className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
      aria-label="Pagination"
    >
      <p className="text-ink-500">
        Showing <span className="font-medium text-ink-900">{from}</span>–
        <span className="font-medium text-ink-900">{to}</span> of{' '}
        <span className="font-medium text-ink-900">{total}</span>
      </p>
      <div className="flex gap-1">
        <button
          type="button"
          className="btn-outline"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1}
          aria-label="Previous page"
        >
          Previous
        </button>
        <span className="self-center text-ink-500 px-2">
          Page <span className="font-medium text-ink-900">{page}</span> of {pages}
        </span>
        <button
          type="button"
          className="btn-outline"
          onClick={() => onPageChange(Math.min(pages, page + 1))}
          disabled={page >= pages}
          aria-label="Next page"
        >
          Next
        </button>
      </div>
    </nav>
  );
}
