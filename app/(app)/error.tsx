"use client";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="h1">Something went wrong</h1>
      <p className="mt-2 text-sm text-muted">Try again. If it keeps happening, tell an admin what you were doing.</p>
      <button type="button" className="btn btn-primary mt-6" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
