const odm = require("../db/odm");

/** Singleton — email SMTP + Razorpay credentials (secrets encrypted at rest) */
const apiSettingsSchema = new odm.Schema(
    {
        key: {
            type: String,
            default: "default",
            unique: true,
            immutable: true,
        },
        email: {
            senderEmail: { type: String, default: "", trim: true, lowercase: true },
            /** AES encrypted app password / SMTP password */
            senderPasswordEnc: { type: String, default: "" },
        },
        razorpay: {
            keyId: { type: String, default: "", trim: true },
            /** AES encrypted secret */
            keySecretEnc: { type: String, default: "" },
        },
        /** MSG91 transactional SMS — authkey encrypted at rest */
        msg91: {
            authKeyEnc: { type: String, default: "" },
            bookingConfirmationTemplateId: { type: String, default: "6b2cd9e8f5f484915a09b992", trim: true },
            driverDetailsTemplateId: { type: String, default: "6b2ce424b0d1c85f8b0ac792", trim: true },
            customerDetailsTemplateId: { type: String, default: "6b2ce500709c61264e02c384", trim: true },
            bookingCancellationTemplateId: { type: String, default: "6b2cd05c86244d30dd0ffdc2", trim: true },
        },
        /** WhatsApp Cloud API — token encrypted at rest */
        whatsapp: {
            tokenEnc: { type: String, default: "" },
            phoneNumberId: { type: String, default: "", trim: true },
            language: { type: String, default: "en", trim: true },
            bookingConfirmedTemplate: { type: String, default: "bkn_msg_confirmation", trim: true },
            enquiryTemplate: { type: String, default: "bkn_enquiry_msg", trim: true },
            driverDetailsTemplate: { type: String, default: "driver_details", trim: true },
            bookingCancelledTemplate: { type: String, default: "booking_cancelled", trim: true },
            tripCancelledTemplate: { type: String, default: "trip_cancelled", trim: true },
            tripCompletedTemplate: { type: String, default: "trip_completed", trim: true },
        },
        /** RegCheck India — username for CheckIndia vehicle lookup */
        regCheck: {
            username: { type: String, default: "", trim: true },
            baseUrl: {
                type: String,
                default: "https://www.regcheck.org.uk/api/reg.asmx",
                trim: true,
            },
        },
        /**
         * Unique ID series — format: TW + middle + 0001
         * Prefix is always TW; middle is configurable per entity.
         */
        idSeries: {
            employee: {
                prefix: { type: String, default: "TW" },
                middle: { type: String, default: "EMP", trim: true, uppercase: true },
                nextNumber: { type: Number, default: 1, min: 1 },
                padLength: { type: Number, default: 4, min: 3, max: 8 },
            },
            vendor: {
                prefix: { type: String, default: "TW" },
                middle: { type: String, default: "VEN", trim: true, uppercase: true },
                nextNumber: { type: Number, default: 1, min: 1 },
                padLength: { type: Number, default: 4, min: 3, max: 8 },
            },
            driver: {
                prefix: { type: String, default: "TW" },
                middle: { type: String, default: "DRV", trim: true, uppercase: true },
                nextNumber: { type: Number, default: 1, min: 1 },
                padLength: { type: Number, default: 4, min: 3, max: 8 },
            },
            vehicle: {
                prefix: { type: String, default: "TW" },
                middle: { type: String, default: "VEH", trim: true, uppercase: true },
                nextNumber: { type: Number, default: 1, min: 1 },
                padLength: { type: Number, default: 4, min: 3, max: 8 },
            },
            lead: {
                prefix: { type: String, default: "TW" },
                middle: { type: String, default: "LED", trim: true, uppercase: true },
                nextNumber: { type: Number, default: 1, min: 1 },
                padLength: { type: Number, default: 4, min: 3, max: 8 },
            },
            customer: {
                prefix: { type: String, default: "TW" },
                middle: { type: String, default: "CUS", trim: true, uppercase: true },
                nextNumber: { type: Number, default: 1, min: 1 },
                padLength: { type: Number, default: 4, min: 3, max: 8 },
            },
            quotation: {
                prefix: { type: String, default: "TW" },
                middle: { type: String, default: "Q", trim: true, uppercase: true },
                nextNumber: { type: Number, default: 1, min: 1 },
                padLength: { type: Number, default: 3, min: 3, max: 8 },
            },
            booking: {
                prefix: { type: String, default: "TW" },
                middle: { type: String, default: "BKG", trim: true, uppercase: true },
                nextNumber: { type: Number, default: 1, min: 1 },
                padLength: { type: Number, default: 4, min: 3, max: 8 },
            },
            invoice: {
                prefix: { type: String, default: "TW" },
                middle: { type: String, default: "INV", trim: true, uppercase: true },
                nextNumber: { type: Number, default: 1, min: 1 },
                padLength: { type: Number, default: 4, min: 3, max: 8 },
            },
        },
        updatedBy: {
            type: odm.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
    },
    { timestamps: true }
);

module.exports = odm.model("ApiSettings", apiSettingsSchema);
