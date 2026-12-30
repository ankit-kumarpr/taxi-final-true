const { formatTravelDate } = require("./travelDates");
const { digits10, getMsg91Config, smsText } = require("./msg91");
const { enqueueMessage } = require("./messageQueue");

const bookingIdOf = (booking, lead) =>
    smsText(booking?.uniqueId || booking?.code || lead?.uniqueId || lead?.code, "");

const pickupWhen = (booking) => {
    const date = formatTravelDate(booking?.travelDate);
    const time = smsText(booking?.pickupTime, "");
    if (date === "—" && !time) return "-";
    if (!time || date === "—") return date === "—" ? time : date;
    return `${date}, ${time}`;
};

const logSms = async (leadId, title, result, userId) => {
    if (!leadId) return;
    const { logLeadActivity } = require("./leadWorkflow");
    await logLeadActivity({
        leadId,
        type: "BOOKING",
        title: result?.queued ? `${title} queued` : `${title} skipped`,
        message: result?.queued ? result.recipient || "" : result?.reason || "Not sent",
        meta: result || {},
        userId,
    });
};

const queueSms = async ({ leadId, userId, title, templateKey, templateId, mobile, variables }) =>
    enqueueMessage({
        channel: "SMS",
        to: mobile,
        templateKey,
        title,
        leadId,
        userId,
        payload: { templateId, variables },
    });

const sendBookingConfirmationSms = async (booking, { leadId, userId } = {}) => {
    const config = await getMsg91Config();
    return queueSms({
        leadId: leadId || booking?.lead,
        userId,
        title: "Booking confirmation SMS",
        templateKey: "bookingConfirmation",
        templateId: config.templates.bookingConfirmation,
        mobile: booking?.customerPhone,
        variables: {
            var1: booking?.customerName,
            var2: bookingIdOf(booking),
        },
    });
};

const sendDriverDetailsSms = async ({ booking, driver, vehicle, leadId, userId }) => {
    const config = await getMsg91Config();
    const driverMobile = digits10(driver?.phone);
    return queueSms({
        leadId: leadId || booking?.lead,
        userId,
        title: "Driver details SMS",
        templateKey: "driverDetails",
        templateId: config.templates.driverDetails,
        mobile: booking?.customerPhone,
        variables: {
            var1: booking?.customerName,
            var2: driver?.name,
            var3: driverMobile || driver?.phone,
            var4: vehicle?.vehicleNumber,
            var5: bookingIdOf(booking),
        },
    });
};

const sendCustomerDetailsSms = async ({ booking, driver, leadId, userId }) => {
    const config = await getMsg91Config();
    return queueSms({
        leadId: leadId || booking?.lead,
        userId,
        title: "Customer details SMS",
        templateKey: "customerDetails",
        templateId: config.templates.customerDetails,
        mobile: driver?.phone,
        variables: {
            var1: driver?.name,
            var2: bookingIdOf(booking),
            var3: pickupWhen(booking),
            var4: booking?.customerName,
            var5: digits10(booking?.customerPhone) || booking?.customerPhone,
            var6: booking?.pickupAddress,
            var7: booking?.dropAddress,
        },
    });
};

const sendBookingCancellationSms = async ({ lead, booking, userId }) => {
    const config = await getMsg91Config();
    return queueSms({
        leadId: lead?._id,
        userId,
        title: "Booking cancellation SMS",
        templateKey: "bookingCancellation",
        templateId: config.templates.bookingCancellation,
        mobile: booking?.customerPhone || lead?.phone,
        variables: {
            var1: booking?.customerName || lead?.name,
            var2: bookingIdOf(booking, lead),
        },
    });
};

module.exports = {
    logSms,
    sendBookingConfirmationSms,
    sendDriverDetailsSms,
    sendCustomerDetailsSms,
    sendBookingCancellationSms,
};
