const odm = require("../db/odm");
const Blog = require("../models/Blog");
const { markSitemapChange } = require("../utils/sitemapChanges");
const { sanitizeBlogHtml } = require("../utils/sanitizeBlogHtml");
const {
    SEO_FIELDS: TEXT_FIELDS,
    escapeRegex,
    parsePagination,
    toText,
    slugify,
    isValidCanonical,
    parseFaqs,
    parseImage,
    mediaUploader,
} = require("../utils/websiteContent");

/** Validate and normalize a create/update payload. */
const buildPayload = (body, { partial = false } = {}) => {
    const data = {};
    const has = (key) => Object.prototype.hasOwnProperty.call(body, key);

    for (const [key, [label, max]] of Object.entries(TEXT_FIELDS)) {
        if (partial && !has(key)) continue;
        const value = toText(body[key]);
        if (value.length > max) return { error: `${label} must be ${max} characters or fewer` };
        data[key] = value;
    }

    if ((!partial || has("mainHeading")) && !data.mainHeading) {
        return { error: "Main heading is required" };
    }

    if (data.canonical && !isValidCanonical(data.canonical)) {
        return { error: "Canonical URL must be a valid http(s) URL or a path starting with /" };
    }

    if (!partial || has("slug")) {
        const slug = slugify(toText(body.slug) || data.mainHeading);
        if (!slug) return { error: "Slug is required" };
        data.slug = slug;
    }

    if (!partial || has("content")) {
        const content = sanitizeBlogHtml(body.content);
        if (!content) return { error: "Content is required" };
        data.content = content;
    }

    if (!partial || has("featuredImage")) {
        const parsed = parseImage(body.featuredImage, "blogs", "featured image");
        if (parsed.error) return { error: parsed.error };
        data.featuredImage = parsed.image;
    }

    if (!partial || has("faqs")) {
        const parsed = parseFaqs(body.faqs);
        if (parsed.error) return { error: parsed.error };
        data.faqs = parsed.faqs;
    }

    return { data };
};

const slugTaken = async (slug, exceptId) => {
    const found = await Blog.findOne({ slug }).select("_id").lean();
    return Boolean(found && String(found._id) !== String(exceptId || ""));
};

const invalidId = (req, res) => {
    if (odm.Types.ObjectId.isValid(req.params.id)) return false;
    res.status(400).json({ success: false, message: "Invalid blog ID format" });
    return true;
};

// POST /admin/blogs/create
const createBlog = async (req, res, next) => {
    try {
        const { data, error } = buildPayload(req.body || {});
        if (error) return res.status(400).json({ success: false, message: error });

        if (await slugTaken(data.slug)) {
            return res.status(409).json({ success: false, message: `Slug "${data.slug}" is already in use` });
        }

        const doc = await Blog.create({ ...data, createdBy: req.user._id });
        res.status(201).json({ success: true, data: doc });
    } catch (error) {
        next(error);
    }
};

// GET /admin/blogs/list?search=&status=&page=&limit=
const getBlogs = async (req, res, next) => {
    try {
        const { search, status, page = 1, limit = 10 } = req.query;
        const { pageNum, limitNum, skip } = parsePagination(page, limit);

        const filter = {};
        if (status) {
            if (!["ACTIVE", "INACTIVE"].includes(status)) {
                return res.status(400).json({ success: false, message: "Invalid status. Use ACTIVE or INACTIVE" });
            }
            filter.status = status;
        }

        if (search) {
            const rx = { $regex: escapeRegex(String(search)), $options: "i" };
            filter.$or = [
                { mainHeading: rx },
                { slug: rx },
                { metaTitle: rx },
                { metaKeywords: rx },
                { shortDescription: rx },
            ];
        }

        const [total, rows] = await Promise.all([
            Blog.countDocuments(filter),
            Blog.find(filter)
                .select("-content")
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
    } catch (error) {
        next(error);
    }
};

// GET /admin/blogs/details/:id
const getBlogById = async (req, res, next) => {
    try {
        if (invalidId(req, res)) return;
        const doc = await Blog.findById(req.params.id).lean();
        if (!doc) return res.status(404).json({ success: false, message: "Blog not found" });
        res.status(200).json({ success: true, data: doc });
    } catch (error) {
        next(error);
    }
};

// PATCH /admin/blogs/update/:id
const updateBlog = async (req, res, next) => {
    try {
        if (invalidId(req, res)) return;
        const doc = await Blog.findById(req.params.id);
        if (!doc) return res.status(404).json({ success: false, message: "Blog not found" });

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

// PATCH /admin/blogs/status/:id
const changeBlogStatus = async (req, res, next) => {
    try {
        if (invalidId(req, res)) return;
        const { status } = req.body || {};
        if (!["ACTIVE", "INACTIVE"].includes(status)) {
            return res.status(400).json({ success: false, message: "Invalid status value. Use ACTIVE or INACTIVE" });
        }

        const doc = await Blog.findById(req.params.id);
        if (!doc) return res.status(404).json({ success: false, message: "Blog not found" });

        doc.status = status;
        doc.updatedBy = req.user._id;
        await doc.save();
        res.status(200).json({ success: true, data: doc, message: `Blog marked as ${status}` });
    } catch (error) {
        next(error);
    }
};

// DELETE /admin/blogs/:id
const deleteBlog = async (req, res, next) => {
    try {
        if (invalidId(req, res)) return;
        const doc = await Blog.findByIdAndDelete(req.params.id);
        if (!doc) return res.status(404).json({ success: false, message: "Blog not found" });
        await markSitemapChange("blogs");
        res.status(200).json({ success: true, message: "Blog deleted successfully" });
    } catch (error) {
        next(error);
    }
};

// POST /admin/blogs/upload — media inserted from the content editor
const uploadBlogMedia = mediaUploader("blogs");

const PUBLIC_LIST_FIELDS =
    "mainHeading slug shortDescription featuredImage metaTitle metaDescription metaKeywords canonical createdAt updatedAt";

// GET /blogs/list?search=&page=&limit= (public)
const getPublicBlogs = async (req, res, next) => {
    try {
        const { search, page = 1, limit = 12 } = req.query;
        const { pageNum, limitNum, skip } = parsePagination(page, limit);
        const filter = { status: "ACTIVE" };
        if (search) {
            const rx = { $regex: escapeRegex(String(search)), $options: "i" };
            filter.$or = [{ mainHeading: rx }, { slug: rx }, { shortDescription: rx }];
        }

        const [total, rows] = await Promise.all([
            Blog.countDocuments(filter),
            Blog.find(filter)
                .select(PUBLIC_LIST_FIELDS)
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
    } catch (error) {
        next(error);
    }
};

// GET /blogs/slug/:slug (public)
const getPublicBlogBySlug = async (req, res, next) => {
    try {
        const slug = slugify(req.params.slug);
        if (!slug) return res.status(400).json({ success: false, message: "Invalid slug" });
        const doc = await Blog.findOne({ slug, status: "ACTIVE" })
            .select(`${PUBLIC_LIST_FIELDS} content faqs`)
            .lean();
        if (!doc) return res.status(404).json({ success: false, message: "Blog not found" });
        res.status(200).json({ success: true, data: doc });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getPublicBlogs,
    getPublicBlogBySlug,
    createBlog,
    getBlogs,
    getBlogById,
    updateBlog,
    changeBlogStatus,
    deleteBlog,
    uploadBlogMedia,
};
