const odm = require("../db/odm");
const { cloudinary, isCloudinaryConfigured } = require("../config/cloudinary");

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const parsePagination = (page, limit) => {
    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);
    const skip = (pageNum - 1) * limitNum;
    return { pageNum, limitNum, skip };
};

const SEO_FIELDS = {
    metaTitle: ["Meta title", 200],
    metaDescription: ["Meta description", 500],
    metaKeywords: ["Meta keywords", 1000],
    canonical: ["Canonical URL", 2000],
    mainHeading: ["Main heading", 300],
    shortDescription: ["Short description", 1000],
};

const MAX_FAQS = 50;

const toText = (value) => (value == null ? "" : String(value).trim());

const slugify = (value) =>
    toText(value)
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .normalize("NFC")
        .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 200)
        .replace(/-+$/g, "");

const isValidCanonical = (value) => {
    if (!value) return true;
    if (value.startsWith("/") && !value.startsWith("//")) return !/\s/.test(value);
    try {
        const url = new URL(value);
        return url.protocol === "http:" || url.protocol === "https:";
    } catch {
        return false;
    }
};

const parseFaqs = (raw) => {
    if (raw == null) return { faqs: [] };
    if (!Array.isArray(raw)) return { error: "FAQs must be a list" };
    if (raw.length > MAX_FAQS) return { error: `At most ${MAX_FAQS} FAQs are allowed` };

    const faqs = [];
    for (let i = 0; i < raw.length; i += 1) {
        const question = toText(raw[i]?.question);
        const answer = toText(raw[i]?.answer);
        if (!question && !answer) continue;
        if (!question || !answer) {
            return { error: `FAQ ${i + 1} needs both a question and an answer` };
        }
        if (question.length > 500 || answer.length > 5000) {
            return { error: `FAQ ${i + 1} is too long` };
        }
        const faq = { question, answer };
        if (raw[i]._id && odm.Types.ObjectId.isValid(raw[i]._id)) faq._id = String(raw[i]._id);
        faqs.push(faq);
    }
    return { faqs };
};

const isUploadedImageUrl = (url, folder) => {
    const cloud = process.env.CLOUDINARY_CLOUD_NAME;
    if (!cloud) return false;
    const prefix = `https://res.cloudinary.com/${cloud}/image/upload/`;
    if (!url.startsWith(prefix)) return false;
    const rest = url.slice(prefix.length).replace(/^v\d+\//, "");
    const dir = `taxi/${folder}/`;
    return rest.startsWith(dir) && /^[\w-]+\.(jpe?g|png|gif|webp|avif)$/i.test(rest.slice(dir.length));
};

const parseImage = (raw, folder, label) => {
    if (raw == null || raw === "") return { image: null };
    const url = toText(typeof raw === "string" ? raw : raw.url);
    if (!url) return { image: null };
    if (!isUploadedImageUrl(url, folder)) {
        return { error: `Invalid ${label}. Please upload the image again` };
    }
    return { image: { url, originalName: toText(raw.originalName).slice(0, 255) } };
};

const uploadBuffer = (file, folder) =>
    new Promise((resolve, reject) => {
        const mime = String(file.mimetype || "");
        const resourceType = mime.startsWith("video/")
            ? "video"
            : mime === "application/pdf"
              ? "raw"
              : "image";
        const id = `taxi/${folder}/${Date.now()}-${Math.round(Math.random() * 1e9)}`;
        const stream = cloudinary.uploader.upload_stream(
            {
                resource_type: resourceType,
                public_id: resourceType === "raw" ? `${id}.pdf` : id,
                type: "upload",
            },
            (error, result) => (error ? reject(error) : resolve(result))
        );
        stream.end(file.buffer);
    });

const mediaUploader = (folder) => async (req, res, next) => {
    try {
        const file = req.files?.file?.[0];
        if (!file) return res.status(400).json({ success: false, message: "Choose a file to upload" });
        if (!isCloudinaryConfigured()) {
            return res.status(503).json({ success: false, message: "Media storage is not configured" });
        }

        const result = await uploadBuffer(file, folder);
        res.status(201).json({
            success: true,
            data: {
                url: result.secure_url || result.url,
                name: file.originalname,
                isImage: String(file.mimetype).startsWith("image/"),
            },
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    SEO_FIELDS,
    escapeRegex,
    parsePagination,
    toText,
    slugify,
    isValidCanonical,
    parseFaqs,
    parseImage,
    mediaUploader,
};
