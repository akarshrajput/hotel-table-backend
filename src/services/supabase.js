const { createClient } = require("@supabase/supabase-js");

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

/**
 * Upload a file buffer to a Supabase Storage bucket.
 * @param {string} bucket - Bucket name (e.g. "hotel-images", "menu-item-images")
 * @param {string} fileName - Desired file path/name within the bucket
 * @param {Buffer} buffer - File buffer from multer
 * @param {string} mimeType - MIME type (e.g. "image/jpeg")
 * @returns {string} Public URL of the uploaded file
 */
async function uploadImage(bucket, fileName, buffer, mimeType) {
  const { data, error } = await supabase.storage
    .from(bucket)
    .upload(fileName, buffer, {
      contentType: mimeType,
      upsert: true,
    });

  if (error) {
    throw new Error(`Supabase upload error: ${error.message}`);
  }

  const {
    data: { publicUrl },
  } = supabase.storage.from(bucket).getPublicUrl(data.path);

  return publicUrl;
}

module.exports = { supabase, uploadImage };
