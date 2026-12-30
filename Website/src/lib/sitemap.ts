import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import pageUpdates from "@/data/pageUpdates.json";
import { crmGet } from "@/lib/crm";

type PageUpdates = Record<string, { hash: string; updatedAt: string }>;

export type SitemapItem = {
  slug: string;
  canonical?: string;
  image?: string;
  createdAt?: string | null;
  updatedAt?: string | null;
};

type SitemapSection = { updatedAt?: string | null; items?: SitemapItem[] };

export type SitemapData = {
  blogs: SitemapSection;
  packages: SitemapSection;
  carCategories: SitemapSection;
};

const execFileAsync = promisify(execFile);

export async function getSitemapData(): Promise<SitemapData> {
  const { body } = await crmGet<{ success?: boolean; data?: SitemapData }>("/sitemap");
  // Fail loudly so crawlers retry instead of indexing a sitemap without blogs and packages.
  if (!body?.data) throw new Error("Unable to load sitemap data from the CRM.");
  return body.data;
}

export async function getPageUpdates(): Promise<PageUpdates> {
  if (process.env.NODE_ENV === "development") {
    try {
      const script = path.join(process.cwd(), "scripts", "sitemap-pages.mjs");
      const { stdout } = await execFileAsync(process.execPath, [script, "--print"]);
      return JSON.parse(stdout) as PageUpdates;
    } catch {
      // Fall back to the saved manifest.
    }
  }
  return pageUpdates;
}

export function latestDate(...values: Array<string | null | undefined>): Date | undefined {
  const times = values.map((v) => (v ? Date.parse(v) : NaN)).filter((t) => !Number.isNaN(t));
  return times.length ? new Date(Math.max(...times)) : undefined;
}

/** W3C datetime in IST, e.g. 2026-12-28T18:05:00+05:30 */
export function formatLastModified(date: Date): string {
  const ist = new Date(date.getTime() + 330 * 60 * 1000);
  return `${ist.toISOString().slice(0, 19)}+05:30`;
}
