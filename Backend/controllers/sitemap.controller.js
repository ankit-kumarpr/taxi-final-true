const Blog = require("../models/Blog");
const Package = require("../models/Package");
const CarCategory = require("../models/CarCategory");
const { getSitemapChanges } = require("../utils/sitemapChanges");

const toIso = (value) => {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const modifiedAt = (row) => toIso(row.updatedAt) || toIso(row.createdAt);

const latest = (values) => values.filter(Boolean).sort().pop() || null;

const loadSection = async (Model, fields, removedAt) => {
    const rows = await Model.find({}).select(`status createdAt updatedAt ${fields}`).sort({ createdAt: -1 }).lean();
    return {
        active: rows.filter((row) => row.status === "ACTIVE"),
        updatedAt: latest([removedAt, ...rows.map(modifiedAt)]),
    };
};

const toEntry = (row, image) => ({
    slug: row.slug,
    canonical: row.canonical || "",
    image: image?.url || "",
    createdAt: toIso(row.createdAt),
    updatedAt: modifiedAt(row),
});

// GET /sitemap (public)
const getSitemap = async (req, res, next) => {
    try {
        const changes = await getSitemapChanges();
        const [blogs, packages, carCategories] = await Promise.all([
            loadSection(Blog, "slug canonical featuredImage", changes.blogs),
            loadSection(Package, "slug canonical mainImage", changes.packages),
            loadSection(CarCategory, "", changes.carCategories),
        ]);

        res.set("Cache-Control", "no-store");
        res.status(200).json({
            success: true,
            data: {
                blogs: {
                    updatedAt: blogs.updatedAt,
                    items: blogs.active.filter((row) => row.slug).map((row) => toEntry(row, row.featuredImage)),
                },
                packages: {
                    updatedAt: packages.updatedAt,
                    items: packages.active.filter((row) => row.slug).map((row) => toEntry(row, row.mainImage)),
                },
                carCategories: { updatedAt: carCategories.updatedAt },
            },
        });
    } catch (error) {
        next(error);
    }
};

module.exports = { getSitemap };
