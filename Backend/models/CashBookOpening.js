const mongoose = require("mongoose");
const { PAYMENT_METHODS } = require("./PaymentRecord");

/**
 * Explicit opening balance for a calendar day + payment method ("book").
 * Day book opening for date D:
 *   - if row exists for D → use amount
 *   - else → latest opening before D + net ledger entries from that date through D-1
 */
const cashBookOpeningSchema = new mongoose.Schema(
    {
        asOfDate: { type: Date, required: true, index: true },
        method: {
            type: String,
            enum: PAYMENT_METHODS,
            required: true,
            index: true,
        },
        amount: { type: Number, required: true, min: 0 },
        notes: { type: String, default: "", trim: true },
        setBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
    },
    { timestamps: true }
);

cashBookOpeningSchema.index({ asOfDate: 1, method: 1 }, { unique: true });

module.exports = mongoose.model("CashBookOpening", cashBookOpeningSchema);
