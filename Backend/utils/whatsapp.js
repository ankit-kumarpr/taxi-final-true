const { resolveApiCredentials } = require("../controllers/apiSettings.controller");
const { digits10, smsText } = require("./msg91");

const DEFAULT_TEMPLATES = {
    bookingConfirmed: "bkn_msg_confirmation",
    enquiry: "bkn_enquiry_msg",
    driverDetails: "driver_details",
    bookingCancelled: "booking_cancelled",
    tripCancelled: "trip_cancelled",
    tripCompleted: "trip_completed",
};

const getWhatsAppConfig = async () => {
    const creds = await resolveApiCredentials();
    const wa = creds.whatsapp || {};
    return {
        token: wa.token || process.env.WHATSAPP_TOKEN || "",
        phoneNumberId: wa.phoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || "",
        language: wa.language || process.env.WHATSAPP_TEMPLATE_LANG || "en",
        templates: {
            bookingConfirmed: wa.bookingConfirmedTemplate || DEFAULT_TEMPLATES.bookingConfirmed,
            enquiry: wa.enquiryTemplate || DEFAULT_TEMPLATES.enquiry,
            driverDetails: wa.driverDetailsTemplate || DEFAULT_TEMPLATES.driverDetails,
            bookingCancelled: wa.bookingCancelledTemplate || DEFAULT_TEMPLATES.bookingCancelled,
            tripCancelled: wa.tripCancelledTemplate || DEFAULT_TEMPLATES.tripCancelled,
            tripCompleted: wa.tripCompletedTemplate || DEFAULT_TEMPLATES.tripCompleted,
        },
    };
};

const uploadWhatsAppMedia = async ({ token, phoneNumberId, buffer, filename }) => {
    const form = new FormData();
    form.append("messaging_product", "whatsapp");
    form.append("type", "application/pdf");
    form.append(
        "file",
        new Blob([buffer], { type: "application/pdf" }),
        filename || "document.pdf"
    );
    const response = await fetch(
        `https://graph.facebook.com/v25.0/${encodeURIComponent(phoneNumberId)}/media`,
        {
            method: "POST",
            headers: { Authorization: `Bearer ${token}` },
            body: form,
            signal: AbortSignal.timeout(30000),
        }
    );
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.error || !payload.id) {
        const err = new Error(payload.error?.message || "WhatsApp media upload failed");
        err.status = response.status;
        throw err;
    }
    return payload.id;
};

const sendWhatsAppTemplate = async ({ templateName, mobile, parameters = {}, document = null }) => {
    const phone = digits10(mobile);
    if (phone.length !== 10) {
        return { sent: false, reason: "Valid 10-digit mobile required" };
    }
    if (!templateName) {
        return { sent: false, reason: "WhatsApp template name missing", recipient: phone };
    }

    let config;
    try {
        config = await getWhatsAppConfig();
    } catch (error) {
        return { sent: false, reason: error.message || "WhatsApp settings unavailable", recipient: phone };
    }
    if (!config.token || !config.phoneNumberId) {
        return { sent: false, reason: "WhatsApp is not configured", recipient: phone };
    }

    const bodyParameters = Object.entries(parameters).map(([name, value]) => ({
        type: "text",
        parameter_name: name,
        text: smsText(value),
    }));

    const components = [];
    if (document?.buffer || document?.link) {
        let headerDocument = null;
        if (document.buffer) {
            try {
                const mediaId = await uploadWhatsAppMedia({
                    token: config.token,
                    phoneNumberId: config.phoneNumberId,
                    buffer: document.buffer,
                    filename: document.filename,
                });
                headerDocument = {
                    id: mediaId,
                    filename: document.filename || "document.pdf",
                };
            } catch (error) {
                if (!document.link) {
                    return {
                        sent: false,
                        recipient: phone,
                        reason: error.message || "WhatsApp PDF upload failed",
                    };
                }
            }
        }
        if (!headerDocument && document.link) {
            headerDocument = {
                link: document.link,
                filename: document.filename || "document.pdf",
            };
        }
        if (!headerDocument) {
            return { sent: false, recipient: phone, reason: "WhatsApp PDF is missing" };
        }
        components.push({
            type: "header",
            parameters: [{ type: "document", document: headerDocument }],
        });
    }
    if (bodyParameters.length) {
        components.push({ type: "body", parameters: bodyParameters });
    }

    try {
        const response = await fetch(
            `https://graph.facebook.com/v25.0/${encodeURIComponent(config.phoneNumberId)}/messages`,
            {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${config.token}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    messaging_product: "whatsapp",
                    to: `91${phone}`,
                    type: "template",
                    template: {
                        name: templateName,
                        language: { code: config.language || "en" },
                        components,
                    },
                }),
                signal: AbortSignal.timeout(document ? 30000 : 15000),
            }
        );
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || payload.error) {
            return {
                sent: false,
                recipient: phone,
                reason: payload.error?.message || `WhatsApp rejected the message (${response.status})`,
            };
        }
        return {
            sent: true,
            recipient: phone,
            requestId: payload.messages?.[0]?.id || "",
            mode: "whatsapp",
        };
    } catch (error) {
        return {
            sent: false,
            recipient: phone,
            reason:
                error.name === "TimeoutError" ? "WhatsApp timed out" : error.message || "WhatsApp send failed",
        };
    }
};

module.exports = {
    DEFAULT_TEMPLATES,
    getWhatsAppConfig,
    sendWhatsAppTemplate,
};
