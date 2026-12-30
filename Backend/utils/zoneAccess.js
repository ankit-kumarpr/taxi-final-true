const Zone = require("../models/Zone");

/**
 * Zone IDs assigned to an employee.
 */
const getZoneIdsForEmployee = async (userId) => {
    if (!userId) return [];
    const zones = await Zone.find({
        status: "ACTIVE",
        assignedEmployees: userId,
    })
        .select("_id")
        .lean();
    return zones.map((z) => z._id);
};

/**
 * Whether user can see all leads (super admin).
 */
const canViewAllLeads = (user) => Boolean(user?.isSuperAdmin);

module.exports = {
    getZoneIdsForEmployee,
    canViewAllLeads,
};
