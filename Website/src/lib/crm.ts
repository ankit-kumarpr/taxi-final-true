import { getCrmApiBaseUrl } from "@/lib/api";
import { sanitizeBlogHtml } from "@/lib/sanitizeBlogHtml";
import { absoluteUrl } from "@/lib/utils";

export type CrmImage = { url?: string; originalName?: string } | null;
export type CrmFaq = { question?: string; answer?: string };
export type CrmPagination = { total: number; page: number; pages: number; limit: number };

export async function crmGet<T>(
  path: string,
  { revalidate }: { revalidate?: number } = {}
): Promise<{ status: number; body: T | null }> {
  try {
    const res = await fetch(`${getCrmApiBaseUrl()}${path}`, {
      headers: { Accept: "application/json" },
      ...(revalidate ? { next: { revalidate } } : { cache: "no-store" as const }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return { status: res.status, body: null };
    return { status: res.status, body: (await res.json()) as T };
  } catch {
    return { status: 0, body: null };
  }
}

/** Let wide editor tables scroll inside their own container on small screens. */
export function prepareCrmContent(html?: string) {
  const clean = sanitizeBlogHtml(html || "");
  if (!clean) return "";
  return clean.replace(/<table\b[\s\S]*?<\/table>/gi, (table) => `<div class="blog-table">${table}</div>`);
}

export function crmImageUrl(image?: CrmImage) {
  const url = String(image?.url || "").trim();
  return /^https?:\/\//i.test(url) ? url : "";
}

export function crmFaqs(faqs?: CrmFaq[]) {
  return (Array.isArray(faqs) ? faqs : [])
    .map((f) => ({
      question: String(f?.question || "").trim(),
      answer: String(f?.answer || "").trim(),
    }))
    .filter((f) => f.question && f.answer);
}

export function crmKeywords(value?: string) {
  return String(value || "")
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);
}

export function crmList(value?: string[]) {
  return (Array.isArray(value) ? value : []).map((v) => String(v || "").trim()).filter(Boolean);
}

export function crmPagination(raw: Partial<CrmPagination> | undefined, page: number, limit: number, count: number): CrmPagination {
  return {
    total: raw?.total ?? count,
    page: raw?.page ?? page,
    pages: Math.max(1, raw?.pages ?? 1),
    limit: raw?.limit ?? limit,
  };
}

export function decodeSlug(slug: string) {
  try {
    return decodeURIComponent(slug);
  } catch {
    return slug;
  }
}

export function resolveCanonical(canonical: string, path: string) {
  if (/^https?:\/\//i.test(canonical)) return canonical;
  if (canonical.startsWith("/") && !canonical.startsWith("//")) return absoluteUrl(canonical);
  return absoluteUrl(path);
}

export const jsonLdString = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");
