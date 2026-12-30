const OutboundMessage = require("../models/OutboundMessage");
const { digits10, sendFlowSms } = require("./msg91");
const { sendWhatsAppTemplate } = require("./whatsapp");
const { logLeadActivity } = require("./leadWorkflow");

const GAP_MS = 2000;
const MAX_ATTEMPTS = 3;
const RETRY_MS = 10000;

let started = false;
let timer = null;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const enqueueMessage = async ({
    channel,
    to,
    templateKey,
    title,
    leadId,
    userId,
    payload,
}) => {
    const phone = digits10(to);
    if (phone.length !== 10) {
        return { queued: false, sent: false, reason: "Valid 10-digit mobile required" };
    }
    const job = await OutboundMessage.create({
        channel,
        status: "PENDING",
        to: phone,
        templateKey,
        title: title || templateKey,
        lead: leadId || null,
        userId: userId || null,
        payload: payload || {},
        attempts: 0,
        nextAttemptAt: new Date(),
    });
    return {
        queued: true,
        sent: false,
        recipient: phone,
        jobId: String(job._id),
        mode: "queued",
    };
};

const deliver = async (job) => {
    if (job.channel === "SMS") {
        return sendFlowSms({
            templateId: job.payload?.templateId,
            mobile: job.to,
            variables: job.payload?.variables || {},
        });
    }
    const document = await resolveDocument(job.payload?.document);
    return sendWhatsAppTemplate({
        templateName: job.payload?.templateName,
        mobile: job.to,
        parameters: job.payload?.parameters || {},
        document,
    });
};

const resolveDocument = async (document) => {
    if (!document?.kind) return null;
    if (document.kind === "boardingPass") {
        const { buildBoardingPassForBooking } = require("./boardingPassPdf");
        const built = await buildBoardingPassForBooking(document.bookingId);
        return { buffer: built.buffer, filename: document.filename || built.filename };
    }
    if (document.kind === "quotation") {
        const Quotation = require("../models/Quotation");
        const { buildQuotationPdf } = require("./quotationPdf");
        const { getLeadCompany } = require("./leadCompany");
        const quotation = await Quotation.findById(document.quotationId);
        if (!quotation) {
            throw new Error("Quotation PDF not found");
        }
        const company = await getLeadCompany(quotation.lead);
        const { buffer } = await buildQuotationPdf(quotation, company);
        return {
            buffer,
            filename: document.filename || `${quotation.uniqueId || "quotation"}.pdf`,
        };
    }
    return null;
};

const logResult = async (job, result) => {
    if (!job.lead) return;
    const channel = job.channel === "WHATSAPP" ? "WhatsApp" : "SMS";
    await logLeadActivity({
        leadId: job.lead,
        type: "BOOKING",
        title: result.sent ? `${job.title} sent` : `${job.title} failed`,
        message: result.sent ? `${channel} · ${job.to}` : result.reason || "Not sent",
        meta: { channel: job.channel, templateKey: job.templateKey, ...result },
        userId: job.userId || undefined,
    });
};

const processOne = async () => {
    const now = new Date();
    const pending = await OutboundMessage.find({
        status: "PENDING",
        nextAttemptAt: { $lte: now },
    })
        .sort({ createdAt: 1 })
        .limit(1);
    const job = pending[0];
    if (!job) return false;

    const claimed = await OutboundMessage.findOneAndUpdate(
        { _id: job._id, status: "PENDING" },
        { $set: { status: "SENDING" } },
        { returnDocument: "after" }
    );
    if (!claimed) return true;

    let result;
    try {
        result = await deliver(claimed);
    } catch (error) {
        result = { sent: false, reason: error.message || "Send failed" };
    }

    const attempts = Number(claimed.attempts || 0) + 1;
    if (result.sent) {
        claimed.status = "SENT";
        claimed.attempts = attempts;
        claimed.providerId = result.requestId || "";
        claimed.lastError = "";
        claimed.sentAt = new Date();
        await claimed.save();
        await logResult(claimed, result);
        return true;
    }

    claimed.attempts = attempts;
    claimed.lastError = result.reason || "Send failed";
    if (attempts >= MAX_ATTEMPTS) {
        claimed.status = "FAILED";
        await claimed.save();
        await logResult(claimed, result);
    } else {
        claimed.status = "PENDING";
        claimed.nextAttemptAt = new Date(Date.now() + RETRY_MS);
        await claimed.save();
    }
    return true;
};

const loop = async () => {
    if (!started) return;
    try {
        const worked = await processOne();
        timer = setTimeout(loop, worked ? GAP_MS : 1000);
    } catch (error) {
        console.error("Message queue error:", error.message);
        timer = setTimeout(loop, 3000);
    }
};

const startMessageWorker = async () => {
    if (started) return;
    started = true;
    try {
        await OutboundMessage.updateMany({ status: "SENDING" }, { $set: { status: "PENDING" } });
    } catch (error) {
        console.error("Message queue reset failed:", error.message);
    }
    loop();
};

const stopMessageWorker = () => {
    started = false;
    if (timer) clearTimeout(timer);
};

module.exports = {
    GAP_MS,
    enqueueMessage,
    startMessageWorker,
    stopMessageWorker,
};
