const express = require("express");
const router = express.Router();
const { getPublicBlogs, getPublicBlogBySlug } = require("../controllers/blog.controller");

router.get("/list", getPublicBlogs);
router.get("/slug/:slug", getPublicBlogBySlug);

module.exports = router;
