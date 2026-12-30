const { getPool } = require("../db/pg");

/** Remember when an item was removed, since deleted rows no longer carry updatedAt. */
const markSitemapChange = async (section) => {
    try {
        await getPool().query(
            `INSERT INTO sitemapchanges (id, data, created_at, updated_at)
             VALUES ($1, '{}'::jsonb, NOW(), NOW())
             ON CONFLICT (id) DO UPDATE SET updated_at = NOW()`,
            [section]
        );
    } catch (error) {
        console.warn("Could not record sitemap change:", error.message);
    }
};

const getSitemapChanges = async () => {
    const { rows } = await getPool().query("SELECT id, updated_at FROM sitemapchanges");
    return Object.fromEntries(rows.map((row) => [row.id, new Date(row.updated_at).toISOString()]));
};

module.exports = { markSitemapChange, getSitemapChanges };
