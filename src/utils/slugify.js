/**
 * Convert a restaurant name to a URL-safe slug.
 * "Dominos Pizza" → "dominos-pizza"
 */
function slugify(text) {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-") // Replace spaces with hyphens
    .replace(/[^a-z0-9-]/g, "") // Remove non-alphanumeric chars (except hyphens)
    .replace(/-+/g, "-") // Collapse multiple hyphens
    .replace(/^-+/, "") // Trim leading hyphens
    .replace(/-+$/, "") // Trim trailing hyphens
    .substring(0, 50); // Max 50 chars
}

/**
 * Validate a slug string.
 * Returns { valid: boolean, message?: string }
 */
function validateSlug(slug) {
  if (!slug || slug.length < 3) {
    return { valid: false, message: "Slug must be at least 3 characters long" };
  }
  if (slug.length > 50) {
    return { valid: false, message: "Slug must be at most 50 characters long" };
  }
  if (!/^[a-z0-9-]+$/.test(slug)) {
    return {
      valid: false,
      message: "Slug can only contain lowercase letters, numbers, and hyphens",
    };
  }
  // Reserved slugs that conflict with app routes
  const reserved = ["admin", "login", "register", "api", "public", "static"];
  if (reserved.includes(slug)) {
    return { valid: false, message: "This slug is reserved" };
  }
  return { valid: true };
}

module.exports = { slugify, validateSlug };
