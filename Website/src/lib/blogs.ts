import { cache } from "react";
import { getCrmApiBaseUrl } from "@/lib/api";
import { sanitizeBlogHtml } from "@/lib/sanitizeBlogHtml";
import type { BlogPost } from "@/types";

type ApiImage = {
  url?: string;
  originalName?: string;
} | null;

type ApiFaq = {
  question?: string;
  answer?: string;
};

type ApiBlog = {
  _id?: string;
  slug: string;
  mainHeading?: string;
  shortDescription?: string;
  featuredImage?: ApiImage;
  content?: string;
  faqs?: ApiFaq[];
  metaTitle?: string;
  metaDescription?: string;
  metaKeywords?: string;
  canonical?: string;
  createdAt?: string;
  updatedAt?: string;
};

type ListResponse = {
  success?: boolean;
  data?: ApiBlog[];
  pagination?: { total?: number; page?: number; pages?: number; limit?: number };
};

type DetailResponse = {
  success?: boolean;
  data?: ApiBlog;
};

export type BlogPagination = {
  total: number;
  page: number;
  pages: number;
  limit: number;
};

async function crmGet<T>(path: string): Promise<{ status: number; body: T | null }> {
  try {
    const res = await fetch(`${getCrmApiBaseUrl()}${path}`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return { status: res.status, body: null };
    return { status: res.status, body: (await res.json()) as T };
  } catch {
    return { status: 0, body: null };
  }
}

function estimateReadTime(html: string) {
  if (!html) return "";
  const text = html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const words = text ? text.split(" ").length : 0;
  const minutes = Math.max(1, Math.ceil(words / 200));
  return `${minutes} min`;
}

function toIso(value?: string) {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}

export function formatBlogDate(value: string) {
  if (!value) return "";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));
}

/** Let wide editor tables scroll inside their own container on small screens. */
function prepareContent(html: string) {
  const clean = sanitizeBlogHtml(html);
  if (!clean) return "";
  return clean.replace(/<table\b[\s\S]*?<\/table>/gi, (table) => `<div class="blog-table">${table}</div>`);
}

function decodeSlug(slug: string) {
  try {
    return decodeURIComponent(slug);
  } catch {
    return slug;
  }
}

export function blogPath(slug: string) {
  return `/blog/${encodeURIComponent(slug)}`;
}

export function mapApiBlog(blog: ApiBlog): BlogPost {
  const title = blog.mainHeading || blog.metaTitle || "Untitled";
  const contentHtml = prepareContent(blog.content || "");
  const excerpt = blog.shortDescription || blog.metaDescription || "";
  const image = String(blog.featuredImage?.url || "").trim();
  return {
    id: blog._id,
    slug: blog.slug,
    title,
    excerpt,
    contentHtml,
    date: toIso(blog.createdAt) || toIso(blog.updatedAt),
    updatedAt: toIso(blog.updatedAt) || toIso(blog.createdAt),
    readTime: estimateReadTime(contentHtml),
    image: /^https?:\/\//i.test(image) ? image : "",
    faqs: (blog.faqs || [])
      .map((f) => ({
        question: String(f.question || "").trim(),
        answer: String(f.answer || "").trim(),
      }))
      .filter((f) => f.question && f.answer),
    metaTitle: blog.metaTitle || "",
    metaDescription: blog.metaDescription || excerpt,
    metaKeywords: String(blog.metaKeywords || "")
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean),
    canonical: String(blog.canonical || "").trim(),
  };
}

export async function listPublishedBlogs(params?: { page?: number; limit?: number; search?: string }) {
  const page = params?.page || 1;
  const limit = params?.limit || 12;
  const q = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (params?.search) q.set("search", params.search);

  const { body } = await crmGet<ListResponse>(`/blogs/list?${q.toString()}`);
  const rows = Array.isArray(body?.data) ? body.data : [];
  const pagination: BlogPagination = {
    total: body?.pagination?.total ?? rows.length,
    page: body?.pagination?.page ?? page,
    pages: Math.max(1, body?.pagination?.pages ?? 1),
    limit: body?.pagination?.limit ?? limit,
  };
  return {
    posts: rows.filter((row) => row?.slug).map(mapApiBlog),
    pagination,
    failed: !body,
  };
}

export const getPostBySlug = cache(async (slug: string): Promise<BlogPost | null> => {
  if (!slug) return null;
  const { status, body } = await crmGet<DetailResponse>(
    `/blogs/slug/${encodeURIComponent(decodeSlug(slug))}`
  );
  if (status === 404 || status === 400) return null;
  if (!body) throw new Error("Unable to load this article right now.");
  return body.data ? mapApiBlog(body.data) : null;
});
