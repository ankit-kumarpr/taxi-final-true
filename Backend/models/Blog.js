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

const blogSchema = new odm.Schema(
    {
        metaTitle: { type: String, default: "", trim: true },
        metaDescription: { type: String, default: "", trim: true },
        metaKeywords: { type: String, default: "", trim: true },
        canonical: { type: String, default: "", trim: true },
        slug: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            lowercase: true,
        },
        mainHeading: { type: String, required: true, trim: true },
        shortDescription: { type: String, default: "", trim: true },
        featuredImage: { type: imageSchema, default: null },
        /** Sanitized rich-text HTML */
        content: { type: String, default: "" },
        faqs: { type: [faqSchema], default: [] },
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

module.exports = odm.model("Blog", blogSchema);
