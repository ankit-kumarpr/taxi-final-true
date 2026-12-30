const odm = require("../db/odm");

const imageSchema = new odm.Schema(
    {
        url: { type: String, required: true, trim: true },
        originalName: { type: String, default: "", trim: true },
    },
    { _id: false }
);

const carCategorySchema = new odm.Schema(
    {
        name: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },
        description: {
            type: String,
            default: "",
            trim: true,
        },
        /** Optional category image */
        image: { type: imageSchema, default: null },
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

module.exports = odm.model("CarCategory", carCategorySchema);
