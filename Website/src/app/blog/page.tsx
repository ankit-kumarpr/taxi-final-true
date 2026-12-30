import Link from "next/link";
import { ChevronLeft, ChevronRight, FileText, Search } from "lucide-react";
import { BlogCard } from "@/components/blog/BlogCard";
import { PageHero } from "@/components/common/PageHero";
import { listPublishedBlogs } from "@/lib/blogs";
import { breadcrumbJsonLd, createMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 9;

export const metadata = createMetadata({
  title: "India Taxi Travel Blog",
  description:
    "Read travel guides, route ideas and practical taxi tips for journeys across India.",
  path: "/blog",
});

const breadcrumbs = [
  { name: "Home", path: "/" },
  { name: "Blog", path: "/blog" },
];

type BlogPageProps = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) || "";

function listHref(page: number, search: string) {
  const q = new URLSearchParams();
  if (search) q.set("search", search);
  if (page > 1) q.set("page", String(page));
  const qs = q.toString();
  return qs ? `/blog?${qs}` : "/blog";
}

export default async function BlogPage({ searchParams }: BlogPageProps) {
  const query = await searchParams;
  const search = first(query.search).trim().slice(0, 100);
  const requestedPage = Math.max(1, parseInt(first(query.page), 10) || 1);

  let result = await listPublishedBlogs({ page: requestedPage, limit: PAGE_SIZE, search });
  if (!result.failed && requestedPage > result.pagination.pages) {
    result = await listPublishedBlogs({ page: result.pagination.pages, limit: PAGE_SIZE, search });
  }
  const { posts, pagination, failed } = result;

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd(breadcrumbs)) }}
      />
      <PageHero
        title="Travel Blog"
        description="Useful guides and planning ideas for taxi journeys across India."
        crumbs={[{ label: "Home", href: "/" }, { label: "Blog" }]}
      />

      <section className="bg-bg-main py-8 sm:py-10 md:py-14">
        <div className="container-site">
          <div className="mb-6 flex flex-col gap-3 sm:mb-8 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-text-secondary [overflow-wrap:anywhere]">
              {failed
                ? "Articles are temporarily unavailable."
                : search
                  ? `${pagination.total} result${pagination.total === 1 ? "" : "s"} for "${search}"`
                  : `${pagination.total} article${pagination.total === 1 ? "" : "s"}`}
              {search ? (
                <Link href="/blog" className="ml-2 font-semibold text-orange hover:underline">
                  Clear
                </Link>
              ) : null}
            </p>
            <form action="/blog" method="get" role="search" className="flex w-full gap-2 sm:max-w-sm">
              <label htmlFor="blog-search" className="sr-only">
                Search articles
              </label>
              <input
                id="blog-search"
                name="search"
                type="search"
                key={search}
                defaultValue={search}
                maxLength={100}
                placeholder="Search articles"
                className="input-field h-11 flex-1"
              />
              <button type="submit" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-orange text-white transition-colors hover:bg-orange-secondary" aria-label="Search">
                <Search className="h-4 w-4" aria-hidden />
              </button>
            </form>
          </div>

          {posts.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-bg-card px-5 py-14 text-center sm:py-20">
              <FileText className="mb-3 h-10 w-10 text-text-secondary opacity-50" aria-hidden />
              <p className="text-lg font-semibold text-text-main">
                {failed ? "Couldn't load articles" : search ? "No matching articles" : "No articles yet"}
              </p>
              <p className="mt-2 max-w-md text-sm text-text-secondary">
                {failed
                  ? "Please try again in a little while."
                  : search
                    ? "Try a different keyword or browse all articles."
                    : "New travel guides will appear here soon."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
              {posts.map((post) => (
                <BlogCard key={post.id || post.slug} post={post} />
              ))}
            </div>
          )}

          {pagination.pages > 1 ? (
            <nav aria-label="Blog pages" className="mt-10 flex items-center justify-center gap-2 sm:gap-3">
              {pagination.page > 1 ? (
                <Link
                  href={listHref(pagination.page - 1, search)}
                  className="inline-flex h-10 items-center gap-1 rounded-lg border border-border bg-bg-card px-3 text-sm font-semibold text-text-main hover:text-orange"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden /> Prev
                </Link>
              ) : null}
              <span className="px-2 text-sm text-text-secondary">
                Page {pagination.page} of {pagination.pages}
              </span>
              {pagination.page < pagination.pages ? (
                <Link
                  href={listHref(pagination.page + 1, search)}
                  className="inline-flex h-10 items-center gap-1 rounded-lg border border-border bg-bg-card px-3 text-sm font-semibold text-text-main hover:text-orange"
                >
                  Next <ChevronRight className="h-4 w-4" aria-hidden />
                </Link>
              ) : null}
            </nav>
          ) : null}
        </div>
      </section>
    </>
  );
}
