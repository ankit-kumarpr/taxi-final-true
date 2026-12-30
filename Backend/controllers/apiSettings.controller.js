const ApiSettings = require("../models/ApiSettings");
const { encryptSecret, decryptSecret } = require("../utils/secretCrypto");
const {
    sanitizeMiddle,
    ensureIdSeriesDefaults,
    seriesPublic,
    DEFAULTS,
    SERIES_KINDS,
} = require("../utils/idSeries");

const DEFAULT_REGCHECK_BASE = "https://www.regcheck.org.uk/api/reg.asmx";

const DEFAULT_MSG91_TEMPLATES = {
    bookingConfirmationTemplateId: "6b2cd9e8f5f484915a09b992",
    driverDetailsTemplateId: "6b2ce424b0d1c85f8b0ac792",
    customerDetailsTemplateId: "6b2ce500709c61264e02c384",
    bookingCancellationTemplateId: "6b2cd05c86244d30dd0ffdc2",
};

const LEGACY_MSG91_DLT_IDS = {
    bookingConfirmationTemplateId: "1077046870005464497",
    driverDetailsTemplateId: "1077307330028661179",
    customerDetailsTemplateId: "1077466560027251490",
    bookingCancellationTemplateId: "1077062140005486198",
};

const DEFAULT_WHATSAPP_TEMPLATES = {
    bookingConfirmedTemplate: "bkn_msg_confirmation",
    enquiryTemplate: "bkn_enquiry_msg",
    driverDetailsTemplate: "driver_details",
    bookingCancelledTemplate: "booking_cancelled",
    tripCancelledTemplate: "trip_cancelled",
    tripCompletedTemplate: "trip_completed",
};

const LEGACY_WHATSAPP_TEMPLATES = {
    bookingConfirmedTemplate: "booking_confirmed",
};

const ensureMsg91Defaults = (doc) => {
    if (!doc.msg91) doc.msg91 = { authKeyEnc: "", ...DEFAULT_MSG91_TEMPLATES };
    for (const [key, value] of Object.entries(DEFAULT_MSG91_TEMPLATES)) {
        const current = String(doc.msg91[key] || "").trim();
        if (!current || current === LEGACY_MSG91_DLT_IDS[key]) doc.msg91[key] = value;
    }
    if (doc.msg91.authKeyEnc == null) doc.msg91.authKeyEnc = "";
};

const ensureWhatsAppDefaults = (doc) => {
    if (!doc.whatsapp) {
        doc.whatsapp = {
            tokenEnc: "",
            phoneNumberId: "",
            language: "en",
            ...DEFAULT_WHATSAPP_TEMPLATES,
        };
    }
    for (const [key, value] of Object.entries(DEFAULT_WHATSAPP_TEMPLATES)) {
        const current = String(doc.whatsapp[key] || "").trim();
        if (!current || current === LEGACY_WHATSAPP_TEMPLATES[key]) doc.whatsapp[key] = value;
    }
    if (!String(doc.whatsapp.language || "").trim()) doc.whatsapp.language = "en";
    if (doc.whatsapp.tokenEnc == null) doc.whatsapp.tokenEnc = "";
    if (doc.whatsapp.phoneNumberId == null) doc.whatsapp.phoneNumberId = "";
};

const getOrCreate = async () => {
    let doc = await ApiSettings.findOne({ key: "default" });
    if (!doc) {
        doc = await ApiSettings.create({
            key: "default",
            email: {
                senderEmail: process.env.SMTP_USER || process.env.MAIL_FROM || "",
                senderPasswordEnc: process.env.SMTP_PASS
                    ? encryptSecret(process.env.SMTP_PASS)
                    : "",
            },
            razorpay: {
                keyId: process.env.RAZORPAY_KEY_ID || "",
                keySecretEnc: process.env.RAZORPAY_KEY_SECRET
                    ? encryptSecret(process.env.RAZORPAY_KEY_SECRET)
                    : "",
            },
            regCheck: {
                username: process.env.REGCHECK_USERNAME || "",
                baseUrl: process.env.REGCHECK_BASE_URL || DEFAULT_REGCHECK_BASE,
            },
            msg91: {
                authKeyEnc: process.env.MSG91_AUTH_KEY ? encryptSecret(process.env.MSG91_AUTH_KEY) : "",
                ...DEFAULT_MSG91_TEMPLATES,
            },
            whatsapp: {
                tokenEnc: process.env.WHATSAPP_TOKEN ? encryptSecret(process.env.WHATSAPP_TOKEN) : "",
                phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || "",
                language: process.env.WHATSAPP_TEMPLATE_LANG || "en",
                ...DEFAULT_WHATSAPP_TEMPLATES,
            },
            idSeries: {
                employee: { ...DEFAULTS.employee },
                vendor: { ...DEFAULTS.vendor },
                driver: { ...DEFAULTS.driver },
                vehicle: { ...DEFAULTS.vehicle },
                lead: { ...DEFAULTS.lead },
                customer: { ...DEFAULTS.customer },
                quotation: { ...DEFAULTS.quotation },
                booking: { ...DEFAULTS.booking },
            },
        });
    } else {
        let dirty = false;
        ensureIdSeriesDefaults(doc);
        const beforeMsg91 = JSON.stringify(doc.msg91 || {});
        ensureMsg91Defaults(doc);
        if (!doc.msg91.authKeyEnc && process.env.MSG91_AUTH_KEY) {
            doc.msg91.authKeyEnc = encryptSecret(process.env.MSG91_AUTH_KEY);
        }
        if (JSON.stringify(doc.msg91 || {}) !== beforeMsg91) dirty = true;
        const beforeWhatsApp = JSON.stringify(doc.whatsapp || {});
        ensureWhatsAppDefaults(doc);
        if (!doc.whatsapp.tokenEnc && process.env.WHATSAPP_TOKEN) {
            doc.whatsapp.tokenEnc = encryptSecret(process.env.WHATSAPP_TOKEN);
        }
        if (!doc.whatsapp.phoneNumberId && process.env.WHATSAPP_PHONE_NUMBER_ID) {
            doc.whatsapp.phoneNumberId = String(process.env.WHATSAPP_PHONE_NUMBER_ID).trim();
        }
        if (JSON.stringify(doc.whatsapp || {}) !== beforeWhatsApp) dirty = true;
        if (!doc.regCheck) {
            doc.regCheck = {
                username: process.env.REGCHECK_USERNAME || "",
                baseUrl: process.env.REGCHECK_BASE_URL || DEFAULT_REGCHECK_BASE,
            };
            dirty = true;
        } else {
            if (!doc.regCheck.username && process.env.REGCHECK_USERNAME) {
                doc.regCheck.username = process.env.REGCHECK_USERNAME;
                dirty = true;
            }
            if (!doc.regCheck.baseUrl) {
                doc.regCheck.baseUrl =
                    process.env.REGCHECK_BASE_URL || DEFAULT_REGCHECK_BASE;
                dirty = true;
            }
        }
        // Drop legacy RapidAPI block if present (schema may still have leftover data)
        if (doc.rapidApi != null) {
            doc.rapidApi = undefined;
            dirty = true;
        }
        if (
            !doc.idSeries?.vehicle?.middle ||
            !doc.idSeries?.lead?.middle ||
            !doc.idSeries?.customer?.middle
        ) {
            ensureIdSeriesDefaults(doc);
            dirty = true;
        }
        if (dirty) await doc.save();
    }
    return doc;
};

const toPublic = (doc) => {
    const email = doc.email || {};
    const razorpay = doc.razorpay || {};
    const regCheck = doc.regCheck || {};
    const msg91 = doc.msg91 || {};
    return {
        _id: doc._id,
        email: {
            senderEmail: email.senderEmail || "",
            hasPassword: Boolean(email.senderPasswordEnc),
            passwordHint: email.senderPasswordEnc ? "••••••••••••" : "",
        },
        razorpay: {
            keyId: razorpay.keyId || "",
            hasSecret: Boolean(razorpay.keySecretEnc),
            secretHint: razorpay.keySecretEnc ? "••••••••••••" : "",
        },
        regCheck: {
            username: regCheck.username || "",
            baseUrl: regCheck.baseUrl || DEFAULT_REGCHECK_BASE,
            configured: Boolean(regCheck.username),
        },
        msg91: {
            hasAuthKey: Boolean(msg91.authKeyEnc),
            authKeyHint: msg91.authKeyEnc ? "••••••••••••" : "",
            bookingConfirmationTemplateId:
                msg91.bookingConfirmationTemplateId || DEFAULT_MSG91_TEMPLATES.bookingConfirmationTemplateId,
            driverDetailsTemplateId:
                msg91.driverDetailsTemplateId || DEFAULT_MSG91_TEMPLATES.driverDetailsTemplateId,
            customerDetailsTemplateId:
                msg91.customerDetailsTemplateId || DEFAULT_MSG91_TEMPLATES.customerDetailsTemplateId,
            bookingCancellationTemplateId:
                msg91.bookingCancellationTemplateId || DEFAULT_MSG91_TEMPLATES.bookingCancellationTemplateId,
            configured: Boolean(msg91.authKeyEnc),
        },
        whatsapp: {
            hasToken: Boolean(doc.whatsapp?.tokenEnc),
            tokenHint: doc.whatsapp?.tokenEnc ? "••••••••••••" : "",
            phoneNumberId: doc.whatsapp?.phoneNumberId || "",
            language: doc.whatsapp?.language || "en",
            bookingConfirmedTemplate:
                doc.whatsapp?.bookingConfirmedTemplate || DEFAULT_WHATSAPP_TEMPLATES.bookingConfirmedTemplate,
            enquiryTemplate:
                doc.whatsapp?.enquiryTemplate || DEFAULT_WHATSAPP_TEMPLATES.enquiryTemplate,
            driverDetailsTemplate:
                doc.whatsapp?.driverDetailsTemplate || DEFAULT_WHATSAPP_TEMPLATES.driverDetailsTemplate,
            bookingCancelledTemplate:
                doc.whatsapp?.bookingCancelledTemplate || DEFAULT_WHATSAPP_TEMPLATES.bookingCancelledTemplate,
            tripCancelledTemplate:
                doc.whatsapp?.tripCancelledTemplate || DEFAULT_WHATSAPP_TEMPLATES.tripCancelledTemplate,
            tripCompletedTemplate:
                doc.whatsapp?.tripCompletedTemplate || DEFAULT_WHATSAPP_TEMPLATES.tripCompletedTemplate,
            configured: Boolean(doc.whatsapp?.tokenEnc && doc.whatsapp?.phoneNumberId),
        },
        idSeries: seriesPublic(doc),
        updatedAt: doc.updatedAt,
        createdAt: doc.createdAt,
    };
};

/** GET /admin/api-settings — secrets never returned in plain text */
const getApiSettings = async (req, res, next) => {
    try {
        const doc = await getOrCreate();
        res.status(200).json({ success: true, data: toPublic(doc) });
    } catch (error) {
        next(error);
    }
};

/**
 * PUT /admin/api-settings
 * Body: { email, razorpay, regCheck, idSeries }
 */
const updateApiSettings = async (req, res, next) => {
    try {
        const body = req.body || {};
        const doc = await getOrCreate();
        ensureIdSeriesDefaults(doc);

        const emailIn = body.email && typeof body.email === "object" ? body.email : {};
        if (emailIn.senderEmail != null) {
            doc.email.senderEmail = String(emailIn.senderEmail).trim().toLowerCase();
        }
        if (emailIn.senderPassword != null && String(emailIn.senderPassword).trim() !== "") {
            doc.email.senderPasswordEnc = encryptSecret(String(emailIn.senderPassword).trim());
        }
        if (emailIn.clearPassword === true || emailIn.clearPassword === "1") {
            doc.email.senderPasswordEnc = "";
        }

        const rpIn = body.razorpay && typeof body.razorpay === "object" ? body.razorpay : {};
        if (rpIn.keyId != null) {
            doc.razorpay.keyId = String(rpIn.keyId).trim();
        }
        if (rpIn.keySecret != null && String(rpIn.keySecret).trim() !== "") {
            doc.razorpay.keySecretEnc = encryptSecret(String(rpIn.keySecret).trim());
        }
        if (rpIn.clearSecret === true || rpIn.clearSecret === "1") {
            doc.razorpay.keySecretEnc = "";
        }

        if (!doc.regCheck) {
            doc.regCheck = {
                username: "",
                baseUrl: DEFAULT_REGCHECK_BASE,
            };
        }
        const rcIn = body.regCheck && typeof body.regCheck === "object" ? body.regCheck : {};
        if (rcIn.username != null) {
            doc.regCheck.username = String(rcIn.username).trim();
        }
        if (rcIn.baseUrl != null) {
            const base = String(rcIn.baseUrl).trim().replace(/\/$/, "");
            doc.regCheck.baseUrl = base || DEFAULT_REGCHECK_BASE;
        }

        ensureMsg91Defaults(doc);
        const smsIn = body.msg91 && typeof body.msg91 === "object" ? body.msg91 : {};
        if (smsIn.authKey != null && String(smsIn.authKey).trim() !== "") {
            doc.msg91.authKeyEnc = encryptSecret(String(smsIn.authKey).trim());
        }
        if (smsIn.clearAuthKey === true || smsIn.clearAuthKey === "1") {
            doc.msg91.authKeyEnc = "";
        }
        for (const key of Object.keys(DEFAULT_MSG91_TEMPLATES)) {
            if (smsIn[key] != null) {
                const id = String(smsIn[key]).trim();
                doc.msg91[key] = id || DEFAULT_MSG91_TEMPLATES[key];
            }
        }

        ensureWhatsAppDefaults(doc);
        const waIn = body.whatsapp && typeof body.whatsapp === "object" ? body.whatsapp : {};
        if (waIn.token != null && String(waIn.token).trim() !== "") {
            doc.whatsapp.tokenEnc = encryptSecret(String(waIn.token).trim());
        }
        if (waIn.clearToken === true || waIn.clearToken === "1") {
            doc.whatsapp.tokenEnc = "";
        }
        if (waIn.phoneNumberId != null) {
            doc.whatsapp.phoneNumberId = String(waIn.phoneNumberId).trim();
        }
        if (waIn.language != null) {
            doc.whatsapp.language = String(waIn.language).trim() || "en";
        }
        for (const key of Object.keys(DEFAULT_WHATSAPP_TEMPLATES)) {
            if (waIn[key] != null) {
                const name = String(waIn[key]).trim();
                doc.whatsapp[key] = name || DEFAULT_WHATSAPP_TEMPLATES[key];
            }
        }

        const seriesIn = body.idSeries && typeof body.idSeries === "object" ? body.idSeries : {};
        for (const kind of SERIES_KINDS) {
            const incoming = seriesIn[kind];
            if (!incoming || typeof incoming !== "object") continue;
            const def = DEFAULTS[kind];
            if (incoming.middle != null) {
                doc.idSeries[kind].middle = sanitizeMiddle(incoming.middle, def.middle);
            }
            doc.idSeries[kind].prefix = "TW";
            if (incoming.nextNumber != null && incoming.nextNumber !== "") {
                const n = parseInt(incoming.nextNumber, 10);
                if (!Number.isFinite(n) || n < 1) {
                    return res.status(400).json({
                        success: false,
                        message: `${kind} next number must be >= 1`,
                    });
                }
                doc.idSeries[kind].nextNumber = n;
            }
            if (incoming.padLength != null && incoming.padLength !== "") {
                const p = parseInt(incoming.padLength, 10);
                if (!Number.isFinite(p) || p < 3 || p > 8) {
                    return res.status(400).json({
                        success: false,
                        message: "Pad length must be between 3 and 8",
                    });
                }
                doc.idSeries[kind].padLength = p;
            }
        }

        doc.updatedBy = req.user?._id || null;
        await doc.save();

        res.status(200).json({
            success: true,
            message: "API settings saved",
            data: toPublic(doc),
        });
    } catch (error) {
        next(error);
    }
};

/**
 * Internal helper for other services (mailer / payments / RC) — decrypts secrets.
 * Not exposed as a public route.
 */
const resolveApiCredentials = async () => {
    const doc = await getOrCreate();
    return {
        email: {
            senderEmail: doc.email?.senderEmail || "",
            senderPassword: decryptSecret(doc.email?.senderPasswordEnc || ""),
        },
        razorpay: {
            keyId: doc.razorpay?.keyId || "",
            keySecret: decryptSecret(doc.razorpay?.keySecretEnc || ""),
        },
        regCheck: {
            username: doc.regCheck?.username || process.env.REGCHECK_USERNAME || "",
            baseUrl:
                doc.regCheck?.baseUrl ||
                process.env.REGCHECK_BASE_URL ||
                DEFAULT_REGCHECK_BASE,
        },
        msg91: {
            authKey: decryptSecret(doc.msg91?.authKeyEnc || "") || process.env.MSG91_AUTH_KEY || "",
            bookingConfirmationTemplateId:
                doc.msg91?.bookingConfirmationTemplateId ||
                DEFAULT_MSG91_TEMPLATES.bookingConfirmationTemplateId,
            driverDetailsTemplateId:
                doc.msg91?.driverDetailsTemplateId || DEFAULT_MSG91_TEMPLATES.driverDetailsTemplateId,
            customerDetailsTemplateId:
                doc.msg91?.customerDetailsTemplateId || DEFAULT_MSG91_TEMPLATES.customerDetailsTemplateId,
            bookingCancellationTemplateId:
                doc.msg91?.bookingCancellationTemplateId ||
                DEFAULT_MSG91_TEMPLATES.bookingCancellationTemplateId,
        },
        whatsapp: {
            token: decryptSecret(doc.whatsapp?.tokenEnc || "") || process.env.WHATSAPP_TOKEN || "",
            phoneNumberId:
                doc.whatsapp?.phoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || "",
            language: doc.whatsapp?.language || process.env.WHATSAPP_TEMPLATE_LANG || "en",
            bookingConfirmedTemplate:
                doc.whatsapp?.bookingConfirmedTemplate || DEFAULT_WHATSAPP_TEMPLATES.bookingConfirmedTemplate,
            enquiryTemplate:
                doc.whatsapp?.enquiryTemplate || DEFAULT_WHATSAPP_TEMPLATES.enquiryTemplate,
            driverDetailsTemplate:
                doc.whatsapp?.driverDetailsTemplate || DEFAULT_WHATSAPP_TEMPLATES.driverDetailsTemplate,
            bookingCancelledTemplate:
                doc.whatsapp?.bookingCancelledTemplate || DEFAULT_WHATSAPP_TEMPLATES.bookingCancelledTemplate,
            tripCancelledTemplate:
                doc.whatsapp?.tripCancelledTemplate || DEFAULT_WHATSAPP_TEMPLATES.tripCancelledTemplate,
            tripCompletedTemplate:
                doc.whatsapp?.tripCompletedTemplate || DEFAULT_WHATSAPP_TEMPLATES.tripCompletedTemplate,
        },
    };
};

module.exports = {
    getApiSettings,
    updateApiSettings,
    resolveApiCredentials,
};
