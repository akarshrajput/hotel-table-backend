const QRCode = require("qrcode");

/**
 * Generate a QR code as a data URL (base64 PNG).
 * @param {string} url - The URL to encode in the QR code
 * @returns {Promise<string>} Data URL string
 */
async function generateQR(url) {
  try {
    const dataUrl = await QRCode.toDataURL(url, {
      width: 400,
      margin: 2,
      color: {
        dark: "#000000",
        light: "#ffffff",
      },
    });
    return dataUrl;
  } catch (err) {
    throw new Error(`QR code generation failed: ${err.message}`);
  }
}

module.exports = { generateQR };
