const mongoose = require("mongoose");

const mediaSchema = new mongoose.Schema(
    {
        url: { type: String, default: "" },
        publicId: { type: String, default: "" },
        resourceType: { type: String, default: "image" },
        originalName: { type: String, default: "" },
        mimeType: { type: String, default: "" },
        size: { type: Number, default: 0 },
        uploadedAt: { type: Date },
    },
    { _id: false }
);

const addressSchema = new mongoose.Schema(
    {
        street: { type: String, default: "", trim: true },
        locality: { type: String, default: "", trim: true },
        city: { type: String, default: "", trim: true },
        state: { type: String, default: "", trim: true },
        pincode: { type: String, default: "", trim: true },
    },
    { _id: false }
);

const bankSchema = new mongoose.Schema(
    {
        bankName: { type: String, default: "", trim: true },
        ifscCode: { type: String, default: "", trim: true, uppercase: true },
        accountNumber: { type: String, default: "", trim: true },
        accountHolder: { type: String, default: "", trim: true },
        upiId: { type: String, default: "", trim: true, lowercase: true },
    },
    { _id: false }
);

/** Singleton company profile — one document for the tenant */
const companySchema = new mongoose.Schema(
    {
        key: {
            type: String,
            default: "default",
            unique: true,
            immutable: true,
        },
        name: { type: String, default: "", trim: true },
        phone: { type: String, default: "", trim: true },
        email: { type: String, default: "", trim: true, lowercase: true },
        website: { type: String, default: "", trim: true },
        gstNumber: { type: String, default: "", trim: true, uppercase: true },
        /** HTML from rich text editor */
        termsAndConditions: { type: String, default: "" },
        registeredAddress: { type: addressSchema, default: () => ({}) },
        bankDetails: { type: bankSchema, default: () => ({}) },
        logo: { type: mediaSchema, default: () => ({}) },
        qrCode: { type: mediaSchema, default: () => ({}) },
        /**
         * Default % of trip amount that goes to vendor (0–100).
         * Per-vendor override lives on Vendor.sharePercent when set.
         */
        defaultVendorSharePercent: {
            type: Number,
            default: 80,
            min: 0,
            max: 100,
        },
        /**
         * Lead travel scheduling rules (Company Profile).
         * When blockPastTravelTime is true, travel date+time must be
         * at least leadTimeBufferMinutes ahead of now (company timezone).
         */
        blockPastTravelTime: { type: Boolean, default: true },
        leadTimeBufferMinutes: { type: Number, default: 5, min: 0, max: 24 * 60 },
        timezone: { type: String, default: "Asia/Kolkata", trim: true },
        updatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
    },
    { timestamps: true }
);

module.exports = mongoose.model("Company", companySchema);
