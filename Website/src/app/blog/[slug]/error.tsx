"use client";

import Link from "next/link";

export default function BlogError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <section className="bg-bg-main pt-28 pb-16 md:pt-36">
      <div className="container-site">
        <div className="mx-auto max-w-lg rounded-2xl border border-border bg-bg-card px-5 py-12 text-center sm:px-8">
          <h1 className="text-xl font-bold text-text-main sm:text-2xl">Couldn&apos;t load this article</h1>
          <p className="mt-2 text-sm text-text-secondary">Please try again in a little while.</p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <button type="button" onClick={() => retry()} className="btn-orange text-sm">
              Try again
            </button>
            <Link href="/blog" className="btn-outline-orange text-sm">
              All articles
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
