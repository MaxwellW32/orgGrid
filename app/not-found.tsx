import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md px-4 py-20 text-center">
      <div className="card px-6 py-10">
        <h1 className="h1">Not found</h1>
        <p className="mt-2 text-sm text-muted">That page doesn&apos;t exist, or you can&apos;t see it.</p>
        <Link className="btn btn-primary mt-6" href="/home">
          Go home
        </Link>
      </div>
    </main>
  );
}
