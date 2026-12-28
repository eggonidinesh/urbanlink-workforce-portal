export default function Loading() {
  return (
    <div role="status" className="max-w-3xl">
      <span className="sr-only">Loading</span>
      <div aria-hidden="true" className="animate-pulse">
        <div className="h-8 w-48 rounded-md bg-muted" />
        <div className="mt-3 h-4 w-72 max-w-full rounded-md bg-muted" />
        <div className="mt-8 h-56 rounded-xl bg-muted" />
      </div>
    </div>
  );
}
