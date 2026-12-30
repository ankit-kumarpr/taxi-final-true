const { enqueueMessage } = require("./messageQueue");
const { getWhatsAppConfig } = require("./whatsapp");
const { formatTravelDateRange, resolveTravelEndDate } = require("./travelDates");
const { smsText } = require("./msg91");

const pickupDateTime = (quotation) => {
    const end = resolveTravelEndDate(
        quotation?.travelDate,
        quotation?.travelEndDate,
        quotation?.totalDays
    );
    const date = formatTravelDateRange(quotation?.travelDate, end);
    const time = smsText(quotation?.pickupTime, "");
    if (!time || date === "—") return date === "—" ? time || "-" : date;
    return `${date}, ${time}`;
};

const queueQuotationEnquiryWhatsApp = async (quotation, { leadId, userId, mobile } = {}) => {
    const config = await getWhatsAppConfig();
    const amount = Number(quotation?.grandTotal);
    return enqueueMessage({
        channel: "WHATSAPP",
        to: mobile || quotation?.customerPhone,
        templateKey: "enquiry",
        title: "Quotation WhatsApp",
        leadId: leadId || quotation?.lead,
        userId,
        payload: {
            templateName: config.templates.enquiry,
            parameters: {
                customer_name: quotation?.customerName,
                quotation_amount: Number.isFinite(amount) ? String(Math.round(amount)) : "0",
                vehicle_type: quotation?.vehicleType,
                pickup_location: quotation?.pickupAddress,
                drop_location: quotation?.dropAddress,
                pickup_datetime: pickupDateTime(quotation),
            },
            document: {
                kind: "quotation",
                quotationId: String(quotation?._id || ""),
                filename: `${quotation?.uniqueId || quotation?.code || "quotation"}.pdf`,
            },
        },
    });
};

module.exports = { queueQuotationEnquiryWhatsApp };
