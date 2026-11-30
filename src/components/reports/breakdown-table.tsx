export function BreakdownTable({
  title,
  rows,
  empty = "No data",
}: {
  title: string;
  rows: { key: string; count: number; total?: number }[];
  empty?: string;
}) {
  return (
    <div>
      <p className="mb-2 text-sm font-medium text-[var(--foreground)]">{title}</p>
      {rows.length === 0 ? (
        <p className="text-sm text-[var(--muted-foreground)]">{empty}</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Segment</th>
                <th>Count</th>
                {rows.some((r) => r.total != null) ? <th>Value</th> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key}>
                  <td>{r.key}</td>
                  <td>{r.count}</td>
                  {rows.some((x) => x.total != null) ? (
                    <td>{r.total != null ? Math.round(r.total).toLocaleString("en-IN") : "—"}</td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
