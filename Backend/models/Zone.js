const odm = require("../db/odm");

const str = (extra = {}) => ({ type: String, default: "", trim: true, ...extra });

const companyDetailsSchema = new odm.Schema(
    {
        name: str(),
        address: str(),
        gstNumber: str({ uppercase: true }),
        phone: str(),
        email: str({ lowercase: true }),
        website: str(),
    },
    { _id: false }
);

const bankDetailsSchema = new odm.Schema(
    {
        bankName: str(),
        accountHolder: str(),
        accountNumber: str(),
        ifscCode: str({ uppercase: true }),
        branch: str(),
        upiId: str({ lowercase: true }),
    },
    { _id: false }
);

const mediaSchema = new odm.Schema(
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

const zoneSchema = new odm.Schema(
    {
        name: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },
        companyDetails: { type: companyDetailsSchema, default: () => ({}) },
        bankDetails: { type: bankDetailsSchema, default: () => ({}) },
        logo: { type: mediaSchema, default: () => ({}) },
        /** Wide letterhead image printed at the top of quotations. */
        quotationHeader: { type: mediaSchema, default: () => ({}) },
        /** Employees who handle leads / bookings in this zone */
        assignedEmployees: [
            {
                type: odm.Schema.Types.ObjectId,
                ref: "User",
            },
        ],
        status: {
            type: String,
            enum: ["ACTIVE", "INACTIVE"],
            default: "ACTIVE",
        },
        createdBy: {
            type: odm.Schema.Types.ObjectId,
            ref: "User",
        },
    },
    { timestamps: true }
);

zoneSchema.index({ status: 1, name: 1 });

module.exports = odm.model("Zone", zoneSchema);
