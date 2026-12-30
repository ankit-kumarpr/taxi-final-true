import { crmGet, crmImageUrl, crmPagination, type CrmImage, type CrmPagination } from "@/lib/crm";

type ApiVehicleCategory = {
  _id?: string;
  name?: string;
  description?: string;
  image?: CrmImage;
};

type ListResponse = {
  success?: boolean;
  data?: ApiVehicleCategory[];
  pagination?: Partial<CrmPagination>;
};

export type WebsiteVehicleCategory = {
  id: string;
  name: string;
  description: string;
  image: string;
};

function mapCategory(row: ApiVehicleCategory): WebsiteVehicleCategory {
  const name = row.name || "Vehicle";
  return {
    id: String(row._id || name),
    name,
    description: String(row.description || "").trim(),
    image: crmImageUrl(row.image),
  };
}

export async function listPublishedVehicleCategories(params?: {
  page?: number;
  limit?: number;
  /** Seconds to cache; omit for a fresh request. */
  revalidate?: number;
}) {
  const page = params?.page || 1;
  const limit = params?.limit || 12;
  const q = new URLSearchParams({ page: String(page), limit: String(limit) });
  const { body } = await crmGet<ListResponse>(`/car-categories/list?${q.toString()}`, {
    revalidate: params?.revalidate,
  });
  const rows = Array.isArray(body?.data) ? body.data : [];
  return {
    categories: rows.filter((row) => row?.name).map(mapCategory),
    pagination: crmPagination(body?.pagination, page, limit, rows.length),
    failed: !body,
  };
}
