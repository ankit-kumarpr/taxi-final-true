const sanitizeHtml = require("sanitize-html");

const EMBED_HOSTS = [
    "www.youtube.com",
    "youtube.com",
    "m.youtube.com",
    "music.youtube.com",
    "www.youtube-nocookie.com",
    "youtube-nocookie.com",
    "player.vimeo.com",
];

const EMBED_SRC =
    /^(https?:)?\/\/(((www|m|music)\.)?youtube(-nocookie)?\.com\/embed\/|player\.vimeo\.com\/video\/)/i;

const SAFE_VALUE = /^(?!.*(?:url\s*\(|expression|javascript|@import|\\)).*$/i;
const STYLE_PROPS = [
    "color",
    "background-color",
    "font-size",
    "font-family",
    "font-weight",
    "font-style",
    "text-align",
    "text-decoration",
    "text-indent",
    "text-transform",
    "line-height",
    "letter-spacing",
    "vertical-align",
    "white-space",
    "list-style-type",
    "margin",
    "margin-top",
    "margin-right",
    "margin-bottom",
    "margin-left",
    "padding",
    "padding-top",
    "padding-right",
    "padding-bottom",
    "padding-left",
    "width",
    "height",
    "max-width",
    "max-height",
    "min-width",
    "min-height",
    "float",
    "clear",
    "display",
    "border",
    "border-top",
    "border-right",
    "border-bottom",
    "border-left",
    "border-width",
    "border-style",
    "border-color",
    "border-collapse",
    "border-spacing",
    "border-radius",
];

const OPTIONS = {
    allowedTags: [
        ...sanitizeHtml.defaults.allowedTags,
        "img",
        "span",
        "del",
        "ins",
        "mark",
        "video",
        "audio",
        "source",
        "iframe",
        "col",
        "colgroup",
        "font",
    ],
    allowedAttributes: {
        "*": ["style", "class", "id", "title", "dir", "align"],
        a: ["href", "name", "target", "rel"],
        img: ["src", "alt", "width", "height", "loading"],
        video: ["src", "controls", "width", "height", "poster", "preload", "loop", "muted", "playsinline"],
        audio: ["src", "controls", "preload", "loop", "muted"],
        source: ["src", "type"],
        iframe: ["src", "width", "height", "frameborder", "allowfullscreen", "allow"],
        table: ["border", "cellpadding", "cellspacing", "width"],
        td: ["colspan", "rowspan", "width", "height", "valign"],
        th: ["colspan", "rowspan", "width", "height", "valign", "scope"],
        col: ["span", "width"],
        colgroup: ["span", "width"],
        ol: ["start", "type", "reversed"],
        ul: ["type"],
        li: ["value"],
        font: ["color", "face", "size"],
    },
    allowedStyles: {
        "*": Object.fromEntries(STYLE_PROPS.map((prop) => [prop, [SAFE_VALUE]])),
    },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowedSchemesByTag: {
        img: ["http", "https", "data"],
    },
    allowedIframeHostnames: EMBED_HOSTS,
    allowIframeRelativeUrls: false,
    transformTags: {
        a: (tagName, attribs) => {
            if (attribs.target === "_blank") {
                const rel = new Set(String(attribs.rel || "").split(/\s+/).filter(Boolean));
                rel.add("noopener");
                rel.add("noreferrer");
                attribs.rel = [...rel].join(" ");
            }
            return { tagName, attribs };
        },
        iframe: (tagName, attribs) => {
            const src = String(attribs.src || "").trim();
            if (EMBED_SRC.test(src)) {
                attribs.src = src.replace(/^(http:)?\/\//i, "https://");
            } else {
                delete attribs.src;
            }
            return { tagName, attribs };
        },
        img: (tagName, attribs) => {
            const src = String(attribs.src || "").trim();
            if (/^data:/i.test(src) && !/^data:image\/(png|jpe?g|gif|webp|avif);base64,/i.test(src)) {
                delete attribs.src;
            }
            return { tagName, attribs };
        },
    },
    exclusiveFilter: (frame) =>
        (frame.tag === "iframe" || frame.tag === "img") && !frame.attribs.src,
};

const sanitizeBlogHtml = (html) => {
    const clean = sanitizeHtml(String(html || ""), OPTIONS).trim();
    const text = clean
        .replace(/<[^>]*>/g, "")
        .replace(/&nbsp;/g, " ")
        .trim();
    const hasMedia = /<(img|video|audio|iframe|hr|table)\b/i.test(clean);
    return text || hasMedia ? clean : "";
};

module.exports = { sanitizeBlogHtml };
