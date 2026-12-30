import Link from "next/link";
import { ArrowRight, CalendarDays, FileText } from "lucide-react";
import { MediaImage } from "@/components/common/MediaImage";
import { blogPath, formatBlogDate } from "@/lib/blogs";
import type { BlogPost } from "@/types";

export function BlogCard({ post, headingLevel = "h2" }: { post: BlogPost; headingLevel?: "h2" | "h3" }) {
  const Heading = headingLevel;
  return (
    <article className="group relative flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-bg-card shadow-sm transition-shadow duration-300 hover:shadow-lg">
      <Link href={blogPath(post.slug)} className="flex h-full flex-col">
        <div className="relative aspect-[16/10] w-full overflow-hidden bg-bg-secondary">
          {post.image ? (
            <MediaImage
              src={post.image}
              alt={post.title}
              fill
              className="transition-transform duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-text-secondary">
              <FileText className="h-10 w-10 opacity-40" aria-hidden />
            </div>
          )}
        </div>
        <div className="flex flex-1 flex-col p-4 sm:p-5">
          {post.date ? (
            <p className="flex items-center gap-1.5 text-xs text-text-secondary">
              <CalendarDays className="h-3.5 w-3.5 shrink-0 text-orange" aria-hidden />
              <time dateTime={post.date}>{formatBlogDate(post.date)}</time>
            </p>
          ) : null}
          <Heading className="blog-card-title mt-2 line-clamp-2 text-lg font-bold leading-snug text-text-main [overflow-wrap:anywhere] sm:text-xl">
            {post.title}
          </Heading>
          {post.excerpt ? (
            <p className="mt-2 line-clamp-3 text-sm leading-6 text-text-secondary [overflow-wrap:anywhere]">
              {post.excerpt}
            </p>
          ) : null}
          <span className="mt-auto inline-flex items-center gap-2 pt-4 text-sm font-semibold text-orange">
            Read article
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
          </span>
        </div>
      </Link>
    </article>
  );
}
