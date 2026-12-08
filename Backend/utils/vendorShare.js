const Company = require("../models/Company");

let cachedGlobalShare = { at: 0, value: 80 };

const getGlobalVendorSharePercent = async () => {
    const now = Date.now();
    if (now - cachedGlobalShare.at < 15000) return cachedGlobalShare.value;
    const company = await Company.findOne({ key: "default" })
        .select("defaultVendorSharePercent")
        .lean();
    const value =
        company?.defaultVendorSharePercent != null &&
        Number.isFinite(Number(company.defaultVendorSharePercent))
            ? Number(company.defaultVendorSharePercent)
            : 80;
    cachedGlobalShare = { at: now, value };
    return value;
};

const invalidateVendorShareCache = () => {
    cachedGlobalShare = { at: 0, value: cachedGlobalShare.value };
};

const resolveShare = (vendorShare, globalShare) => {
    if (vendorShare != null && vendorShare !== "" && Number.isFinite(Number(vendorShare))) {
        return {
            sharePercent: Number(vendorShare),
            useGlobalShare: false,
            effectiveSharePercent: Number(vendorShare),
            defaultVendorSharePercent: globalShare,
        };
    }
    return {
        sharePercent: null,
        useGlobalShare: true,
        effectiveSharePercent: globalShare,
        defaultVendorSharePercent: globalShare,
    };
};

module.exports = {
    getGlobalVendorSharePercent,
    invalidateVendorShareCache,
    resolveShare,
};
