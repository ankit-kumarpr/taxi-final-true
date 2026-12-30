const express = require("express");
const router = express.Router();
const { getPublicCarCategories } = require("../controllers/carCategory.controller");

router.get("/list", getPublicCarCategories);

module.exports = router;
