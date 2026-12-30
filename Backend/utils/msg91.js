const { resolveApiCredentials } = require("../controllers/apiSettings.controller");

const MSG91_FLOW_URL = "https://control.msg91.com/api/v5/flow";

const DEFAULT_TEMPLATES = {
    bookingConfirmation: "6b2cd9e8f5f484915a09b992",
    driverDetails: "6b2ce424b0d1c85f8b0ac792",
    customerDetails: "6b2ce500709c61264e02c384",
    bookingCancellation: "6b2cd05c86244d30dd0ffdc2",
};

const digits10 = (value) => String(value || "").replace(/\D/g, "").slice(-10);

const smsText = (value, fallback = "-") => {
    const text = String(value ?? "")
        .replace(/\s+/g, " ")
        .trim();
    return text || fallback;
};

const getMsg91Config = async () => {
    const creds = await resolveApiCredentials();
    const msg91 = creds.msg91 || {};
    return {
        authKey: msg91.authKey || process.env.MSG91_AUTH_KEY || "",
        templates: {
            bookingConfirmation:
                msg91.bookingConfirmationTemplateId || DEFAULT_TEMPLATES.bookingConfirmation,
            driverDetails: msg91.driverDetailsTemplateId || DEFAULT_TEMPLATES.driverDetails,
            customerDetails: msg91.customerDetailsTemplateId || DEFAULT_TEMPLATES.customerDetails,
            bookingCancellation:
                msg91.bookingCancellationTemplateId || DEFAULT_TEMPLATES.bookingCancellation,
        },
    };
};

/**
 * Send one MSG91 flow SMS. Variables must be named var1, var2, ... to match the flow.
 * Never throws — callers keep the booking action even when SMS fails.
 */
const sendFlowSms = async ({ templateId, mobile, variables = {} }) => {
    const phone = digits10(mobile);
    if (phone.length !== 10) {
        return { sent: false, reason: "Valid 10-digit mobile required" };
    }
    if (!templateId) {
        return { sent: false, reason: "MSG91 template ID missing", recipient: phone };
    }

    let authKey = "";
    try {
        authKey = (await getMsg91Config()).authKey;
    } catch (error) {
        return { sent: false, reason: error.message || "MSG91 settings unavailable", recipient: phone };
    }
    if (!authKey) {
        return { sent: false, reason: "MSG91 authkey not configured", recipient: phone };
    }

    const recipient = { mobiles: `91${phone}` };
    Object.entries(variables).forEach(([key, value]) => {
        recipient[key] = smsText(value);
    });

    try {
        const response = await fetch(MSG91_FLOW_URL, {
            method: "POST",
            headers: {
                accept: "application/json",
                authkey: authKey,
                "content-type": "application/json",
            },
            body: JSON.stringify({
                template_id: String(templateId),
                short_url: "0",
                realTimeResponse: "1",
                recipients: [recipient],
            }),
            signal: AbortSignal.timeout(15000),
        });
        const payload = await response.json().catch(() => ({}));
        const type = String(payload.type || "").toLowerCase();
        const failed =
            !response.ok ||
            type === "error" ||
            String(payload.code || "") === "201" ||
            (type && type !== "success");
        if (failed) {
            return {
                sent: false,
                recipient: phone,
                reason: payload.message || `MSG91 rejected the SMS (${response.status})`,
            };
        }
        return {
            sent: true,
            recipient: phone,
            requestId: payload.message || "",
            mode: "msg91",
        };
    } catch (error) {
        return {
            sent: false,
            recipient: phone,
            reason: error.name === "TimeoutError" ? "MSG91 timed out" : error.message || "MSG91 send failed",
        };
    }
};

module.exports = {
    DEFAULT_TEMPLATES,
    digits10,
    smsText,
    getMsg91Config,
    sendFlowSms,
};
