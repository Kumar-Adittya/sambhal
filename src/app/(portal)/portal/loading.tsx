export default function PortalLoading() {
  return (
    <div className="animate-pulse space-y-6" aria-busy="true" aria-live="polite">
      <div className="space-y-2">
        <div className="h-8 w-48 rounded-md bg-[var(--surface-3)]" />
        <div className="h-4 w-72 max-w-full rounded-md bg-[var(--surface-3)]" />
      </div>
      <div className="kpi-grid">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-24 rounded-lg border border-[var(--line)] bg-white p-4">
            <div className="h-3 w-20 rounded bg-[var(--surface-3)]" />
            <div className="mt-4 h-7 w-16 rounded bg-[var(--surface-3)]" />
          </div>
        ))}
      </div>
      <div className="h-64 rounded-lg border border-[var(--line)] bg-white p-4">
        <div className="mb-4 h-4 w-32 rounded bg-[var(--surface-3)]" />
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-10 rounded-md bg-[var(--surface-2)]" />
          ))}
        </div>
      </div>
      <p className="text-center text-sm text-[var(--muted)]">Loading…</p>
    </div>
  );
}
