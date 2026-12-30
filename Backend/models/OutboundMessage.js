const odm = require("../db/odm");

const outboundMessageSchema = new odm.Schema(
    {
        channel: { type: String, enum: ["SMS", "WHATSAPP"], required: true },
        status: {
            type: String,
            enum: ["PENDING", "SENDING", "SENT", "FAILED"],
            default: "PENDING",
        },
        to: { type: String, default: "", trim: true },
        templateKey: { type: String, default: "", trim: true },
        title: { type: String, default: "", trim: true },
        lead: { type: odm.Schema.Types.ObjectId, ref: "Lead", default: null },
        userId: { type: odm.Schema.Types.ObjectId, ref: "User", default: null },
        payload: { type: Object, default: () => ({}) },
        attempts: { type: Number, default: 0 },
        nextAttemptAt: { type: Date, default: Date.now },
        lastError: { type: String, default: "" },
        providerId: { type: String, default: "" },
        sentAt: { type: Date, default: null },
    },
    { timestamps: true }
);

outboundMessageSchema.index({ status: 1, nextAttemptAt: 1 });

module.exports = odm.model("OutboundMessage", outboundMessageSchema);
