const odm = require("../db/odm");
const Zone = require("../models/Zone");
const User = require("../models/User");
const { uploadFile, destroyByUrl } = require("../config/cloudinary");
const { removeLocalFile } = require("../config/upload");
const { userHasPermission } = require("../utils/resolvePermissions");

const COMPANY_FIELDS = ["name", "address", "gstNumber", "phone", "email", "website"];
const BANK_FIELDS = ["bankName", "accountHolder", "accountNumber", "ifscCode", "branch", "upiId"];

const badRequest = (message) => {
    const err = new Error(message);
    err.status = 400;
    return err;
};

const parseJsonField = (value, label) => {
    if (value == null || value === "") return null;
    if (typeof value === "object") return value;
    try {
        return JSON.parse(value);
    } catch {
        throw badRequest(`Invalid ${label}`);
    }
};

const normalizeValue = (key, value) => {
    const s = String(value ?? "").trim();
    if (key === "gstNumber" || key === "ifscCode") return s.toUpperCase().replace(/\s+/g, "");
    if (key === "email" || key === "upiId") return s.toLowerCase();
    if (key === "accountNumber") return s.replace(/\s+/g, "");
    return s;
};

const mergeFields = (input, fields, existing) => {
    const out = {};
    for (const key of fields) {
        const raw = input?.[key] != null ? input[key] : existing?.[key];
        out[key] = normalizeValue(key, raw);
    }
    return out;
};

const withZoneDisplayName = (companyDetails, zoneName) => {
    const details = companyDetails || mergeFields({}, COMPANY_FIELDS);
    if (!String(details.name || "").trim()) details.name = String(zoneName || "").trim();
    return details;
};

const parseCompanyDetails = (value, existing) => {
    const input = parseJsonField(value, "company details");
    if (!input) return undefined;
    const out = mergeFields(input, COMPANY_FIELDS, existing);
    if (out.gstNumber && !/^[0-9]{2}[A-Z0-9]{13}$/.test(out.gstNumber)) {
        throw badRequest("Enter a valid 15-character GST number");
    }
    if (out.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email)) {
        throw badRequest("Enter a valid company email");
    }
    return out;
};

const parseBankDetails = (value, existing) => {
    const input = parseJsonField(value, "bank details");
    if (!input) return undefined;
    const out = mergeFields(input, BANK_FIELDS, existing);
    if (out.accountNumber && !/^\d{6,18}$/.test(out.accountNumber)) {
        throw badRequest("Account number must be 6 to 18 digits");
    }
    if (out.ifscCode && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(out.ifscCode)) {
        throw badRequest("Enter a valid 11-character IFSC code");
    }
    return out;
};

const emptyLogo = () => ({
    url: "",
    publicId: "",
    resourceType: "image",
    originalName: "",
    mimeType: "",
    size: 0,
    uploadedAt: undefined,
});

const uploadZoneImage = async (file, folder) => {
    const uploaded = await uploadFile(file.path, {
        folder,
        mimeType: file.mimetype,
    });
    return {
        url: uploaded.url,
        publicId: uploaded.publicId,
        resourceType: uploaded.resourceType,
        originalName: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
        uploadedAt: new Date(),
    };
};

const uploadLogo = (file) => uploadZoneImage(file, "taxi/zones/logo");
const uploadQuotationHeader = (file) => uploadZoneImage(file, "taxi/zones/quotation-header");

const snapshotLogo = (logo) => (logo?.url ? { url: logo.url, publicId: logo.publicId || "" } : null);

const destroyLogo = async (logo) => {
    if (!logo?.url) return;
    await destroyByUrl(logo.url, logo.publicId || undefined);
};

const canManageZones = (user) =>
    Boolean(user?.isSuperAdmin) ||
    userHasPermission(user?.permissions, ["zones.view", "zones.create", "zones.edit"]);

/** Bank and tax details are only returned to users with zone access. */
const publicZone = (zone, user) => {
    const obj = typeof zone?.toObject === "function" ? zone.toObject() : { ...zone };
    if (canManageZones(user)) {
        obj.companyDetails = mergeFields(obj.companyDetails, COMPANY_FIELDS);
        obj.bankDetails = mergeFields(obj.bankDetails, BANK_FIELDS);
        obj.logo = obj.logo?.url ? obj.logo : emptyLogo();
        obj.quotationHeader = obj.quotationHeader?.url ? obj.quotationHeader : emptyLogo();
        return obj;
    }
    delete obj.companyDetails;
    delete obj.bankDetails;
    delete obj.logo;
    delete obj.quotationHeader;
    return obj;
};

const handleSaveError = (error, res, next) => {
    if (error?.code === 11000) {
        return res.status(409).json({ success: false, message: "Zone name already exists" });
    }
    if (error?.status === 400) {
        return res.status(400).json({ success: false, message: error.message });
    }
    return next(error);
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const parsePagination = (page, limit) => {
    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);
    const skip = (pageNum - 1) * limitNum;
    return { pageNum, limitNum, skip };
};

const normalizeEmployeeIds = async (raw) => {
    if (raw == null) return [];
    if (typeof raw === "string" && raw.trim().startsWith("[")) {
        raw = parseJsonField(raw, "assigned employees");
    }
    const list = Array.isArray(raw) ? raw : [raw];
    const ids = [];
    const seen = new Set();
    for (const id of list) {
        const s = String(id || "").trim();
        if (!s || !odm.Types.ObjectId.isValid(s) || seen.has(s)) continue;
        seen.add(s);
        ids.push(s);
    }
    if (!ids.length) return [];
    const found = await User.find({ _id: { $in: ids } }).select("_id").lean();
    return found.map((u) => u._id);
};

const populateZone = (q) =>
    q.populate("assignedEmployees", "name email uniqueId code status");

// POST /admin/zones/create
const createZone = async (req, res, next) => {
    const logoFile = req.files?.logo?.[0];
    const headerFile = req.files?.quotationHeader?.[0];
    let logo = null;
    let quotationHeader = null;
    let created = false;
    try {
        const body = req.body || {};
        const { name, assignedEmployees } = body;

        if (!name || !String(name).trim()) {
            return res.status(400).json({ success: false, message: "Zone name is required" });
        }

        const zoneName = String(name).trim();
        const companyDetails = withZoneDisplayName(parseCompanyDetails(body.companyDetails), zoneName);
        const bankDetails = parseBankDetails(body.bankDetails);
        const employees = await normalizeEmployeeIds(assignedEmployees);
        if (logoFile) logo = await uploadLogo(logoFile);
        if (headerFile) quotationHeader = await uploadQuotationHeader(headerFile);

        const doc = await Zone.create({
            name: zoneName,
            assignedEmployees: employees,
            companyDetails,
            ...(bankDetails ? { bankDetails } : {}),
            ...(logo ? { logo } : {}),
            ...(quotationHeader ? { quotationHeader } : {}),
            createdBy: req.user._id,
        });
        created = true;

        const populated = await populateZone(Zone.findById(doc._id)).lean();
        res.status(201).json({ success: true, data: publicZone(populated, req.user) });
    } catch (error) {
        if (logo && !created) await destroyLogo(logo);
        if (quotationHeader && !created) await destroyLogo(quotationHeader);
        handleSaveError(error, res, next);
    } finally {
        if (logoFile) removeLocalFile(logoFile);
        if (headerFile) removeLocalFile(headerFile);
    }
};

// GET /admin/zones/list
const getZones = async (req, res, next) => {
    try {
        const { search, status, employeeId, page = 1, limit = 10 } = req.query;
        const { pageNum, limitNum, skip } = parsePagination(page, limit);

        const filter = {};
        if (status) {
            if (!["ACTIVE", "INACTIVE"].includes(status)) {
                return res
                    .status(400)
                    .json({ success: false, message: "Invalid status. Use ACTIVE or INACTIVE" });
            }
            filter.status = status;
        }
        if (employeeId) {
            if (!odm.Types.ObjectId.isValid(String(employeeId))) {
                return res
                    .status(400)
                    .json({ success: false, message: "Invalid employee ID format" });
            }
            filter.assignedEmployees = String(employeeId);
        }
        if (search) {
            const rx = { $regex: escapeRegex(String(search)), $options: "i" };
            if (canManageZones(req.user)) {
                filter.$or = [
                    { name: rx },
                    { "companyDetails.name": rx },
                    { "companyDetails.gstNumber": rx },
                ];
            } else {
                filter.name = rx;
            }
        }

        const [total, rows] = await Promise.all([
            Zone.countDocuments(filter),
            populateZone(
                Zone.find(filter).skip(skip).limit(limitNum).sort({ createdAt: -1 })
            ).lean(),
        ]);

        res.status(200).json({
            success: true,
            data: rows.map((row) => publicZone(row, req.user)),
            pagination: {
                total,
                page: pageNum,
                pages: Math.ceil(total / limitNum) || 1,
                limit: limitNum,
            },
        });
    } catch (error) {
        next(error);
    }
};

// GET /admin/zones/details/:id
const getZoneById = async (req, res, next) => {
    try {
        if (!odm.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid zone ID format" });
        }

        const doc = await populateZone(Zone.findById(req.params.id)).lean();
        if (!doc) {
            return res.status(404).json({ success: false, message: "Zone not found" });
        }

        res.status(200).json({ success: true, data: publicZone(doc, req.user) });
    } catch (error) {
        next(error);
    }
};

// PATCH /admin/zones/update/:id
const updateZone = async (req, res, next) => {
    const logoFile = req.files?.logo?.[0];
    const headerFile = req.files?.quotationHeader?.[0];
    let newLogo = null;
    let newHeader = null;
    let saved = false;
    try {
        if (!odm.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid zone ID format" });
        }

        const body = req.body || {};
        const { name, assignedEmployees } = body;
        const doc = await Zone.findById(req.params.id);
        if (!doc) {
            return res.status(404).json({ success: false, message: "Zone not found" });
        }

        if (name != null) {
            if (!String(name).trim()) {
                return res.status(400).json({ success: false, message: "Zone name is required" });
            }
            doc.name = String(name).trim();
        }
        if (assignedEmployees != null) {
            doc.assignedEmployees = await normalizeEmployeeIds(assignedEmployees);
        }

        const companyDetails = parseCompanyDetails(body.companyDetails, doc.companyDetails);
        if (companyDetails) doc.companyDetails = companyDetails;
        doc.companyDetails = withZoneDisplayName(doc.companyDetails, doc.name);
        const bankDetails = parseBankDetails(body.bankDetails, doc.bankDetails);
        if (bankDetails) doc.bankDetails = bankDetails;

        const oldLogo = snapshotLogo(doc.logo);
        let replaceLogo = false;
        if (logoFile) {
            newLogo = await uploadLogo(logoFile);
            doc.logo = newLogo;
            replaceLogo = true;
        } else if (["1", "true"].includes(String(body.removeLogo ?? ""))) {
            doc.logo = emptyLogo();
            replaceLogo = true;
        }

        const oldHeader = snapshotLogo(doc.quotationHeader);
        let replaceHeader = false;
        if (headerFile) {
            newHeader = await uploadQuotationHeader(headerFile);
            doc.quotationHeader = newHeader;
            replaceHeader = true;
        } else if (["1", "true"].includes(String(body.removeQuotationHeader ?? ""))) {
            doc.quotationHeader = emptyLogo();
            replaceHeader = true;
        }

        await doc.save();
        saved = true;
        if (replaceLogo) await destroyLogo(oldLogo);
        if (replaceHeader) await destroyLogo(oldHeader);

        const populated = await populateZone(Zone.findById(doc._id)).lean();
        res.status(200).json({ success: true, data: publicZone(populated, req.user) });
    } catch (error) {
        if (newLogo && !saved) await destroyLogo(newLogo);
        if (newHeader && !saved) await destroyLogo(newHeader);
        handleSaveError(error, res, next);
    } finally {
        if (logoFile) removeLocalFile(logoFile);
        if (headerFile) removeLocalFile(headerFile);
    }
};

// PATCH /admin/zones/status/:id
const changeZoneStatus = async (req, res, next) => {
    try {
        if (!odm.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid zone ID format" });
        }

        const { status } = req.body || {};
        if (!["ACTIVE", "INACTIVE"].includes(status)) {
            return res
                .status(400)
                .json({ success: false, message: "Invalid status value. Use ACTIVE or INACTIVE" });
        }

        const doc = await Zone.findById(req.params.id);
        if (!doc) {
            return res.status(404).json({ success: false, message: "Zone not found" });
        }

        doc.status = status;
        await doc.save();

        res.status(200).json({
            success: true,
            data: publicZone(doc, req.user),
            message: `Zone marked as ${status}`,
        });
    } catch (error) {
        next(error);
    }
};

// DELETE /admin/zones/:id
const deleteZone = async (req, res, next) => {
    try {
        if (!odm.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid zone ID format" });
        }

        const doc = await Zone.findByIdAndDelete(req.params.id);
        if (!doc) {
            return res.status(404).json({ success: false, message: "Zone not found" });
        }

        await destroyLogo(doc.logo);
        await destroyLogo(doc.quotationHeader);

        res.status(200).json({ success: true, message: "Zone deleted successfully" });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    createZone,
    getZones,
    getZoneById,
    updateZone,
    changeZoneStatus,
    deleteZone,
};
