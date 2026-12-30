import { cache } from "react";
import {
  crmFaqs,
  crmGet,
  crmImageUrl,
  crmKeywords,
  crmList,
  crmPagination,
  decodeSlug,
  prepareCrmContent,
  type CrmFaq,
  type CrmImage,
  type CrmPagination,
} from "@/lib/crm";
import type { TourPackage } from "@/types";

type ApiPackage = {
  _id?: string;
  slug: string;
  mainHeading?: string;
  shortDescription?: string;
  fromLocation?: string;
  toLocation?: string;
  distance?: string;
  duration?: string;
  priceFrom?: number | null;
  destinations?: string[];
  mainImage?: CrmImage;
  galleryImages?: CrmImage[];
  content?: string;
  includes?: string[];
  excludes?: string[];
  faqs?: CrmFaq[];
  metaTitle?: string;
  metaDescription?: string;
  metaKeywords?: string;
  canonical?: string;
  createdAt?: string;
  updatedAt?: string;
};

type ListResponse = {
  success?: boolean;
  data?: ApiPackage[];
  pagination?: Partial<CrmPagination>;
};

type DetailResponse = {
  success?: boolean;
  data?: ApiPackage;
};

export function packagePath(slug: string) {
  return `/tour-packages/${encodeURIComponent(slug)}`;
}

export function packageRoute(pkg: Pick<TourPackage, "fromLocation" | "toLocation">) {
  if (pkg.fromLocation && pkg.toLocation) return `${pkg.fromLocation} to ${pkg.toLocation}`;
  return pkg.toLocation || pkg.fromLocation;
}

export function mapApiPackage(pkg: ApiPackage): TourPackage {
  const title = pkg.mainHeading || pkg.metaTitle || "Untitled";
  const summary = pkg.shortDescription || pkg.metaDescription || "";
  const price = pkg.priceFrom != null ? Number(pkg.priceFrom) : NaN;
  return {
    id: pkg._id,
    slug: pkg.slug,
    title,
    summary,
    contentHtml: prepareCrmContent(pkg.content),
    fromLocation: String(pkg.fromLocation || "").trim(),
    toLocation: String(pkg.toLocation || "").trim(),
    distance: String(pkg.distance || "").trim(),
    duration: String(pkg.duration || "").trim(),
    priceFrom: Number.isFinite(price) && price > 0 ? price : null,
    destinations: crmList(pkg.destinations),
    includes: crmList(pkg.includes),
    excludes: crmList(pkg.excludes),
    image: crmImageUrl(pkg.mainImage),
    gallery: (Array.isArray(pkg.galleryImages) ? pkg.galleryImages : []).map(crmImageUrl).filter(Boolean),
    faqs: crmFaqs(pkg.faqs),
    metaTitle: pkg.metaTitle || "",
    metaDescription: pkg.metaDescription || summary,
    metaKeywords: crmKeywords(pkg.metaKeywords),
    canonical: String(pkg.canonical || "").trim(),
    createdAt: pkg.createdAt,
    updatedAt: pkg.updatedAt,
  };
}

export async function listPublishedPackages(params?: {
  page?: number;
  limit?: number;
  search?: string;
  /** Seconds to cache; omit for a fresh request. */
  revalidate?: number;
}) {
  const page = params?.page || 1;
  const limit = params?.limit || 12;
  const q = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (params?.search) q.set("search", params.search);

  const { body } = await crmGet<ListResponse>(`/packages/list?${q.toString()}`, {
    revalidate: params?.revalidate,
  });
  const rows = Array.isArray(body?.data) ? body.data : [];
  return {
    packages: rows.filter((row) => row?.slug).map(mapApiPackage),
    pagination: crmPagination(body?.pagination, page, limit, rows.length),
    failed: !body,
  };
}

export const getPackageBySlug = cache(async (slug: string): Promise<TourPackage | null> => {
  if (!slug) return null;
  const { status, body } = await crmGet<DetailResponse>(
    `/packages/slug/${encodeURIComponent(decodeSlug(slug))}`
  );
  if (status === 404 || status === 400) return null;
  if (!body) throw new Error("Unable to load this package right now.");
  return body.data ? mapApiPackage(body.data) : null;
});
