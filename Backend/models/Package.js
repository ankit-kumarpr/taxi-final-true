const odm = require("../db/odm");

const faqSchema = new odm.Schema(
    {
        question: { type: String, required: true, trim: true },
        answer: { type: String, required: true, trim: true },
    },
    { _id: true }
);

const imageSchema = new odm.Schema(
    {
        url: { type: String, required: true, trim: true },
        originalName: { type: String, default: "", trim: true },
    },
    { _id: false }
);

const packageSchema = new odm.Schema(
    {
        mainHeading: { type: String, required: true, trim: true },
        slug: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            lowercase: true,
        },
        shortDescription: { type: String, default: "", trim: true },
        fromLocation: { type: String, default: "", trim: true },
        toLocation: { type: String, default: "", trim: true },
        distance: { type: String, default: "", trim: true },
        duration: { type: String, default: "", trim: true },
        priceFrom: { type: Number, default: null },
        destinations: { type: [String], default: [] },
        mainImage: { type: imageSchema, default: null },
        galleryImages: { type: [imageSchema], default: [] },
        /** Sanitized rich-text HTML */
        content: { type: String, default: "" },
        includes: { type: [String], default: [] },
        excludes: { type: [String], default: [] },
        faqs: { type: [faqSchema], default: [] },
        metaTitle: { type: String, default: "", trim: true },
        metaDescription: { type: String, default: "", trim: true },
        metaKeywords: { type: String, default: "", trim: true },
        canonical: { type: String, default: "", trim: true },
        status: {
            type: String,
            enum: ["ACTIVE", "INACTIVE"],
            default: "ACTIVE",
        },
        createdBy: {
            type: odm.Schema.Types.ObjectId,
            ref: "User",
        },
        updatedBy: {
            type: odm.Schema.Types.ObjectId,
            ref: "User",
        },
    },
    { timestamps: true }
);

module.exports = odm.model("Package", packageSchema);
