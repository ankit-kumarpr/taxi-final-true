const mongoose = require("mongoose");

const leadActivityLogSchema = new mongoose.Schema(
    {
        lead: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Lead",
            required: true,
            index: true,
        },
        type: {
            type: String,
            enum: [
                "STATUS_CHANGE",
                "FOLLOW_UP",
                "QUOTATION",
                "COMMUNICATION",
                "PAYMENT",
                "DOCUMENT",
                "BOOKING",
                "INVOICE",
                "NOTE",
                "SYSTEM",
            ],
            default: "SYSTEM",
        },
        title: { type: String, default: "", trim: true },
        message: { type: String, default: "", trim: true },
        previousStatus: { type: String, default: null },
        newStatus: { type: String, default: null },
        reason: { type: String, default: "", trim: true },
        meta: { type: mongoose.Schema.Types.Mixed, default: {} },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
    },
    { timestamps: true }
);

leadActivityLogSchema.index({ lead: 1, createdAt: -1 });

module.exports = mongoose.model("LeadActivityLog", leadActivityLogSchema);
