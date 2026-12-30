import type { MetadataRoute } from "next";
import { blogPath } from "@/lib/blogs";
import { resolveCanonical } from "@/lib/crm";
import { packagePath } from "@/lib/packages";
import {
  formatLastModified,
  getPageUpdates,
  getSitemapData,
  latestDate,
  type SitemapItem,
} from "@/lib/sitemap";
import { absoluteUrl } from "@/lib/utils";

export const dynamic = "force-dynamic";

type Entry = MetadataRoute.Sitemap[number];
type Frequency = NonNullable<Entry["changeFrequency"]>;

const STATIC_PAGES: { path: string; changeFrequency: Frequency; priority: number }[] = [
  { path: "/", changeFrequency: "daily", priority: 1 },
  { path: "/tour-packages", changeFrequency: "weekly", priority: 0.9 },
  { path: "/fleet", changeFrequency: "weekly", priority: 0.8 },
  { path: "/blog", changeFrequency: "weekly", priority: 0.8 },
  { path: "/about", changeFrequency: "monthly", priority: 0.7 },
  { path: "/contact", changeFrequency: "monthly", priority: 0.7 },
  { path: "/faq", changeFrequency: "monthly", priority: 0.5 },
  { path: "/privacy-policy", changeFrequency: "yearly", priority: 0.3 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.3 },
];

function normalize(url: string) {
  const trimmed = url.trim().replace(/\/+$/, "");
  try {
    return decodeURI(trimmed);
  } catch {
    return trimmed;
  }
}

const escapeXml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function entry(path: string, modified: Date | undefined, changeFrequency: Frequency, priority: number): Entry {
  return {
    url: absoluteUrl(path),
    ...(modified ? { lastModified: formatLastModified(modified) } : {}),
    changeFrequency,
    priority,
  };
}

function contentEntries(
  items: SitemapItem[] | undefined,
  toPath: (slug: string) => string,
  changeFrequency: Frequency,
  priority: number
): Entry[] {
  return (items || []).flatMap((item) => {
    if (!item?.slug) return [];
    const path = toPath(item.slug);
    const url = absoluteUrl(path);
    // Only list the canonical version of each page.
    if (normalize(resolveCanonical(item.canonical || "", path)) !== normalize(url)) return [];

    const row = entry(path, latestDate(item.updatedAt, item.createdAt), changeFrequency, priority);
    if (item.image && /^https?:\/\//i.test(item.image)) {
      row.images = [escapeXml(item.image)];
    }
    return [row];
  });
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [data, pages] = await Promise.all([getSitemapData(), getPageUpdates()]);

  const contentUpdates: Record<string, Array<string | null | undefined>> = {
    "/": [data.packages?.updatedAt, data.carCategories?.updatedAt],
    "/tour-packages": [data.packages?.updatedAt],
    "/fleet": [data.carCategories?.updatedAt],
    "/blog": [data.blogs?.updatedAt],
  };

  return [
    ...STATIC_PAGES.map(({ path, changeFrequency, priority }) =>
      entry(path, latestDate(pages[path]?.updatedAt, ...(contentUpdates[path] || [])), changeFrequency, priority)
    ),
    ...contentEntries(data.packages?.items, packagePath, "weekly", 0.8),
    ...contentEntries(data.blogs?.items, blogPath, "monthly", 0.6),
  ];
}
