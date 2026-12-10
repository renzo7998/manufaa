const crypto = require("crypto");

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const IMAGE_TYPES = { png: "png", jpeg: "jpg", webp: "webp", gif: "gif" };

function cloudinaryConfig() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error("Image storage is not configured. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET to the server environment.");
  }
  return { cloudName, apiKey, apiSecret };
}

// Upload a browser data URL to Cloudinary and return its permanent HTTPS URL.
async function saveImage(prefix, dataUrl) {
  const match = /^data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ""));
  if (!match) throw new Error("Please upload PNG, JPG, WEBP or GIF images only.");
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length > MAX_IMAGE_BYTES) throw new Error("Each image must be smaller than 2MB.");

  const { cloudName, apiKey, apiSecret } = cloudinaryConfig();
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const folder = "manufa";
  const publicId = `${prefix}-${Date.now()}-${crypto.randomBytes(5).toString("hex")}`;
  const signatureBase = `folder=${folder}&public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash("sha1").update(signatureBase).digest("hex");

  const form = new FormData();
  form.append("file", new Blob([buffer], { type: `image/${match[1]}` }), `${publicId}.${IMAGE_TYPES[match[1]]}`);
  form.append("api_key", apiKey);
  form.append("timestamp", timestamp);
  form.append("folder", folder);
  form.append("public_id", publicId);
  form.append("signature", signature);

  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, { method: "POST", body: form });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.secure_url) {
    console.error("Cloudinary upload failed:", result.error || response.statusText);
    throw new Error(result.error?.message || "Image upload failed. Please try again.");
  }
  return result.secure_url;
}

// Cloudinary URLs are intentionally retained here. Deletion can be added later
// using the stored public_id; never try to unlink a remote URL from local disk.
function deleteUpload() {}

module.exports = { saveImage, deleteUpload };
