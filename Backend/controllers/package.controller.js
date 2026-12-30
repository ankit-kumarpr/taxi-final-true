const odm = require("../db/odm");
const Package = require("../models/Package");
const { markSitemapChange } = require("../utils/sitemapChanges");
const { sanitizeBlogHtml } = require("../utils/sanitizeBlogHtml");
const {
    SEO_FIELDS,
    escapeRegex,
    parsePagination,
    toText,
    slugify,
    isValidCanonical,
    parseFaqs,
    parseImage,
    mediaUploader,
} = require("../utils/websiteContent");

const FOLDER = "packages";
const MAX_GALLERY = 20;
const MAX_LIST_ITEMS = 50;

const TEXT_FIELDS = {
    ...SEO_FIELDS,
    fromLocation: ["From location", 150],
    toLocation: ["To location", 150],
    distance: ["Distance", 100],
    duration: ["Duration", 100],
};

const LIST_FIELDS = {
    destinations: "Destinations",
    includes: "Includes",
    excludes: "Excludes",
};

const parseStringList = (raw, label) => {
    if (raw == null) return { items: [] };
    if (!Array.isArray(raw)) return { error: `${label} must be a list` };
    if (raw.length > MAX_LIST_ITEMS) return { error: `${label} can have at most ${MAX_LIST_ITEMS} items` };
    const items = raw.map(toText).filter(Boolean);
    if (items.some((item) => item.length > 500)) {
        return { error: `Each ${label.toLowerCase()} item must be 500 characters or fewer` };
    }
    return { items };
};

const parseGallery = (raw) => {
    if (raw == null) return { images: [] };
    if (!Array.isArray(raw)) return { error: "Gallery images must be a list" };
    if (raw.length > MAX_GALLERY) return { error: `Gallery can have at most ${MAX_GALLERY} images` };
    const images = [];
    for (const item of raw) {
        const parsed = parseImage(item, FOLDER, "gallery image");
        if (parsed.error) return { error: parsed.error };
        if (parsed.image) images.push(parsed.image);
    }
    return { images };
};

const parsePrice = (raw) => {
    if (raw == null || toText(raw) === "") return { price: null };
    const price = Number(raw);
    if (!Number.isFinite(price) || price < 0) return { error: "Starting price must be a valid amount" };
    return { price: Math.round(price * 100) / 100 };
};

/** Validate and normalize a create/update payload. */
const buildPayload = (body, { partial = false } = {}) => {
    const data = {};
    const has = (key) => !partial || Object.prototype.hasOwnProperty.call(body, key);

    for (const [key, [label, max]] of Object.entries(TEXT_FIELDS)) {
        if (!has(key)) continue;
        const value = toText(body[key]);
        if (value.length > max) return { error: `${label} must be ${max} characters or fewer` };
        data[key] = value;
    }

    if (has("mainHeading") && !data.mainHeading) return { error: "Main heading is required" };

    if (data.canonical && !isValidCanonical(data.canonical)) {
        return { error: "Canonical URL must be a valid http(s) URL or a path starting with /" };
    }

    if (has("slug")) {
        const slug = slugify(toText(body.slug) || data.mainHeading);
        if (!slug) return { error: "Slug is required" };
        data.slug = slug;
    }

    if (has("priceFrom")) {
        const parsed = parsePrice(body.priceFrom);
        if (parsed.error) return { error: parsed.error };
        data.priceFrom = parsed.price;
    }

    for (const [key, label] of Object.entries(LIST_FIELDS)) {
        if (!has(key)) continue;
        const parsed = parseStringList(body[key], label);
        if (parsed.error) return { error: parsed.error };
        data[key] = parsed.items;
    }

    if (has("content")) {
        const content = sanitizeBlogHtml(body.content);
        if (!content) return { error: "Content is required" };
        data.content = content;
    }

    if (has("mainImage")) {
        const parsed = parseImage(body.mainImage, FOLDER, "main image");
        if (parsed.error) return { error: parsed.error };
        data.mainImage = parsed.image;
    }

    if (has("galleryImages")) {
        const parsed = parseGallery(body.galleryImages);
        if (parsed.error) return { error: parsed.error };
        data.galleryImages = parsed.images;
    }

    if (has("faqs")) {
        const parsed = parseFaqs(body.faqs);
        if (parsed.error) return { error: parsed.error };
        data.faqs = parsed.faqs;
    }

    return { data };
};

const slugTaken = async (slug, exceptId) => {
    const found = await Package.findOne({ slug }).select("_id").lean();
    return Boolean(found && String(found._id) !== String(exceptId || ""));
};

const invalidId = (req, res) => {
    if (odm.Types.ObjectId.isValid(req.params.id)) return false;
    res.status(400).json({ success: false, message: "Invalid package ID format" });
    return true;
};

const searchFilter = (search, fields) => {
    const rx = { $regex: escapeRegex(String(search)), $options: "i" };
    return fields.map((field) => ({ [field]: rx }));
};

const listResponse = async (res, filter, select, { pageNum, limitNum, skip }) => {
    const [total, rows] = await Promise.all([
        Package.countDocuments(filter),
        Package.find(filter)
            .select(select)
            .skip(skip)
            .limit(limitNum)
            .sort({ createdAt: -1 })
            .lean(),
    ]);

    res.status(200).json({
        success: true,
        data: rows,
        pagination: {
            total,
            page: pageNum,
            pages: Math.ceil(total / limitNum) || 1,
            limit: limitNum,
        },
    });
};

// POST /admin/packages/create
const createPackage = async (req, res, next) => {
    try {
        const { data, error } = buildPayload(req.body || {});
        if (error) return res.status(400).json({ success: false, message: error });

        if (await slugTaken(data.slug)) {
            return res.status(409).json({ success: false, message: `Slug "${data.slug}" is already in use` });
        }

        const doc = await Package.create({ ...data, createdBy: req.user._id });
        res.status(201).json({ success: true, data: doc });
    } catch (error) {
        next(error);
    }
};

// GET /admin/packages/list?search=&status=&page=&limit=
const getPackages = async (req, res, next) => {
    try {
        const { search, status, page = 1, limit = 10 } = req.query;
        const filter = {};
        if (status) {
            if (!["ACTIVE", "INACTIVE"].includes(status)) {
                return res.status(400).json({ success: false, message: "Invalid status. Use ACTIVE or INACTIVE" });
            }
            filter.status = status;
        }
        if (search) {
            filter.$or = searchFilter(search, [
                "mainHeading",
                "slug",
                "fromLocation",
                "toLocation",
                "metaTitle",
                "metaKeywords",
                "shortDescription",
            ]);
        }
        await listResponse(res, filter, "-content", parsePagination(page, limit));
    } catch (error) {
        next(error);
    }
};

// GET /admin/packages/details/:id
const getPackageById = async (req, res, next) => {
    try {
        if (invalidId(req, res)) return;
        const doc = await Package.findById(req.params.id).lean();
        if (!doc) return res.status(404).json({ success: false, message: "Package not found" });
        res.status(200).json({ success: true, data: doc });
    } catch (error) {
        next(error);
    }
};

// PATCH /admin/packages/update/:id
const updatePackage = async (req, res, next) => {
    try {
        if (invalidId(req, res)) return;
        const doc = await Package.findById(req.params.id);
        if (!doc) return res.status(404).json({ success: false, message: "Package not found" });

        const body = { ...(req.body || {}) };
        if (Object.prototype.hasOwnProperty.call(body, "slug") && !toText(body.slug)) {
            body.slug = toText(body.mainHeading) || doc.mainHeading;
        }

        const { data, error } = buildPayload(body, { partial: true });
        if (error) return res.status(400).json({ success: false, message: error });

        if (data.slug && (await slugTaken(data.slug, doc._id))) {
            return res.status(409).json({ success: false, message: `Slug "${data.slug}" is already in use` });
        }

        Object.assign(doc, data);
        doc.updatedBy = req.user._id;
        await doc.save();
        res.status(200).json({ success: true, data: doc });
    } catch (error) {
        next(error);
    }
};

// PATCH /admin/packages/status/:id
const changePackageStatus = async (req, res, next) => {
    try {
        if (invalidId(req, res)) return;
        const { status } = req.body || {};
        if (!["ACTIVE", "INACTIVE"].includes(status)) {
            return res.status(400).json({ success: false, message: "Invalid status value. Use ACTIVE or INACTIVE" });
        }

        const doc = await Package.findById(req.params.id);
        if (!doc) return res.status(404).json({ success: false, message: "Package not found" });

        doc.status = status;
        doc.updatedBy = req.user._id;
        await doc.save();
        res.status(200).json({ success: true, data: doc, message: `Package marked as ${status}` });
    } catch (error) {
        next(error);
    }
};

// DELETE /admin/packages/:id
const deletePackage = async (req, res, next) => {
    try {
        if (invalidId(req, res)) return;
        const doc = await Package.findByIdAndDelete(req.params.id);
        if (!doc) return res.status(404).json({ success: false, message: "Package not found" });
        await markSitemapChange("packages");
        res.status(200).json({ success: true, message: "Package deleted successfully" });
    } catch (error) {
        next(error);
    }
};

// POST /admin/packages/upload
const uploadPackageMedia = mediaUploader(FOLDER);

const PUBLIC_LIST_FIELDS =
    "mainHeading slug shortDescription fromLocation toLocation distance duration priceFrom destinations mainImage metaTitle metaDescription metaKeywords canonical createdAt updatedAt";

// GET /packages/list?search=&page=&limit= (public)
const getPublicPackages = async (req, res, next) => {
    try {
        const { search, page = 1, limit = 12 } = req.query;
        const filter = { status: "ACTIVE" };
        if (search) {
            filter.$or = searchFilter(search, [
                "mainHeading",
                "slug",
                "fromLocation",
                "toLocation",
                "shortDescription",
            ]);
        }
        await listResponse(res, filter, PUBLIC_LIST_FIELDS, parsePagination(page, limit));
    } catch (error) {
        next(error);
    }
};

// GET /packages/slug/:slug (public)
const getPublicPackageBySlug = async (req, res, next) => {
    try {
        const slug = slugify(req.params.slug);
        if (!slug) return res.status(400).json({ success: false, message: "Invalid slug" });
        const doc = await Package.findOne({ slug, status: "ACTIVE" })
            .select(`${PUBLIC_LIST_FIELDS} galleryImages content includes excludes faqs`)
            .lean();
        if (!doc) return res.status(404).json({ success: false, message: "Package not found" });
        res.status(200).json({ success: true, data: doc });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    createPackage,
    getPackages,
    getPackageById,
    updatePackage,
    changePackageStatus,
    deletePackage,
    uploadPackageMedia,
    getPublicPackages,
    getPublicPackageBySlug,
};
