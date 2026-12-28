const express = require("express");
const router = express.Router();
const { getPublicPackages, getPublicPackageBySlug } = require("../controllers/package.controller");

router.get("/list", getPublicPackages);
router.get("/slug/:slug", getPublicPackageBySlug);

module.exports = router;
