import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, Clock } from "lucide-react";
import { BlogCard } from "@/components/blog/BlogCard";
import { BlogGetInTouch } from "@/components/blog/BlogGetInTouch";
import { FaqAccordion } from "@/components/blog/FaqAccordion";
import { MediaImage } from "@/components/common/MediaImage";
import { blogPath, formatBlogDate, getPostBySlug, listPublishedBlogs } from "@/lib/blogs";
import { breadcrumbJsonLd, createMetadata, faqJsonLd } from "@/lib/seo";
import { siteConfig } from "@/lib/site";
import { absoluteUrl } from "@/lib/utils";

export const dynamic = "force-dynamic";

type BlogPostPageProps = {
  params: Promise<{ slug: string }>;
};

function canonicalUrl(canonical: string, path: string) {
  if (/^https?:\/\//i.test(canonical)) return canonical;
  if (canonical.startsWith("/") && !canonical.startsWith("//")) return absoluteUrl(canonical);
  return absoluteUrl(path);
}

const jsonLd = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");

export async function generateMetadata({ params }: BlogPostPageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPostBySlug(slug);

  if (!post) {
    return createMetadata({
      title: "Article Not Found",
      description: "The requested travel article could not be found.",
      path: `/blog/${slug}`,
    });
  }

  const path = blogPath(post.slug);
  const title = post.metaTitle || post.title;
  const base = createMetadata({
    title,
    description: post.metaDescription,
    path,
    image: post.image || undefined,
  });
  const url = canonicalUrl(post.canonical, path);

  return {
    ...base,
    title: post.metaTitle ? { absolute: post.metaTitle } : title,
    ...(post.metaKeywords.length ? { keywords: post.metaKeywords } : {}),
    alternates: { canonical: url },
    openGraph: {
      ...base.openGraph,
      type: "article",
      url,
      publishedTime: post.date || undefined,
      modifiedTime: post.updatedAt || undefined,
    },
  };
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const { slug } = await params;
  const [post, latest] = await Promise.all([
    getPostBySlug(slug),
    listPublishedBlogs({ page: 1, limit: 4 }),
  ]);

  if (!post) notFound();

  const path = blogPath(post.slug);
  const related = latest.posts.filter((p) => p.slug !== post.slug).slice(0, 3);
  const breadcrumbs = [
    { name: "Home", path: "/" },
    { name: "Blog", path: "/blog" },
    { name: post.title, path },
  ];
  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.metaDescription,
    mainEntityOfPage: canonicalUrl(post.canonical, path),
    ...(post.image ? { image: [post.image] } : {}),
    ...(post.date ? { datePublished: post.date } : {}),
    ...(post.updatedAt ? { dateModified: post.updatedAt } : {}),
    ...(post.metaKeywords.length ? { keywords: post.metaKeywords.join(", ") } : {}),
    author: { "@type": "Organization", name: siteConfig.name },
    publisher: { "@type": "Organization", name: siteConfig.name },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbJsonLd(breadcrumbs)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(articleJsonLd) }} />
      {post.faqs.length ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(faqJsonLd(post.faqs)) }} />
      ) : null}

      <header className="border-b border-border bg-gradient-to-b from-[#eaf2ff] to-[#f4f7fb] pt-24 pb-6 sm:pt-28 sm:pb-8 md:pt-32 md:pb-10">
        <div className="container-site">
          <Link
            href="/blog"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-orange hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden /> All articles
          </Link>
          <h1 className="mt-3 max-w-4xl text-2xl font-bold leading-tight tracking-tight text-text-main [overflow-wrap:anywhere] sm:text-3xl lg:text-4xl">
            {post.title}
          </h1>
          {post.excerpt ? (
            <p className="mt-3 max-w-3xl text-sm leading-6 text-text-secondary [overflow-wrap:anywhere] sm:text-base sm:leading-7">
              {post.excerpt}
            </p>
          ) : null}
          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs sm:text-sm">
            {post.date ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-bg-card px-3 py-1 text-text-secondary">
                <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <time dateTime={post.date}>{formatBlogDate(post.date)}</time>
              </span>
            ) : null}
            {post.readTime ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-bg-card px-3 py-1 text-text-secondary">
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden />
                {post.readTime} read
              </span>
            ) : null}
          </div>
        </div>
      </header>

      <div className="bg-bg-main py-6 sm:py-10 md:py-12">
        <div className="container-site">
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-8 xl:grid-cols-[minmax(0,1fr)_320px] xl:gap-10">
            <article className="min-w-0">
              {post.image ? (
                <div className="relative mb-5 aspect-[16/10] w-full overflow-hidden rounded-xl border border-border bg-bg-secondary shadow-sm sm:mb-7 sm:aspect-[16/9] sm:rounded-2xl">
                  <MediaImage src={post.image} alt={post.title} fill priority />
                </div>
              ) : null}

              <div className="min-w-0 overflow-x-clip rounded-xl border border-border bg-bg-card p-4 shadow-sm sm:rounded-2xl sm:p-6 md:p-8">
                {post.contentHtml ? (
                  <div
                    className="blog-content blog-article"
                    dangerouslySetInnerHTML={{ __html: post.contentHtml }}
                  />
                ) : (
                  <p className="text-text-secondary">No content available.</p>
                )}
              </div>

              {post.faqs.length ? (
                <div className="mt-6 sm:mt-8">
                  <FaqAccordion items={post.faqs} />
                </div>
              ) : null}

              <div className="mt-6 flex flex-col-reverse gap-4 border-t border-border pt-6 sm:mt-8 sm:flex-row sm:items-center sm:justify-between">
                <Link
                  href="/blog"
                  className="inline-flex items-center justify-center gap-2 text-sm font-semibold text-orange hover:underline sm:justify-start"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden /> Back to all articles
                </Link>
                <Link href="/contact" className="btn-orange w-full text-sm sm:w-auto">
                  Book a taxi
                </Link>
              </div>
            </article>

            <div className="min-w-0 lg:sticky lg:top-28">
              <BlogGetInTouch />
            </div>
          </div>

          {related.length ? (
            <section className="mt-10 border-t border-border pt-8 sm:mt-14 sm:pt-10">
              <h2 className="mb-5 text-xl font-bold text-text-main sm:mb-6 sm:text-2xl">More articles</h2>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
                {related.map((item) => (
                  <BlogCard key={item.id || item.slug} post={item} headingLevel="h3" />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </>
  );
}
