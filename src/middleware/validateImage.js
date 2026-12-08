const sharp = require("sharp");

const imageFormats = require("../config/imageFormats");

function detectImageType(buffer) {
  return (
    Object.entries(imageFormats).find(([mimeType, format]) =>
      format.signature(buffer),
    )?.[0] || null
  );
}

async function validateImage(req, res, next) {
  if (!req.file) {
    return res.status(400).json({ error: "An image file is required" });
  }
  const detectedType = detectImageType(req.file.buffer);
  if (
    !detectedType ||
    detectedType !== req.file.mimetype ||
    !imageFormats[detectedType]
  ) {
    const supportedFormats = Object.values(imageFormats)
      .map((format) => format.name)
      .join(", ");
    return res.status(415).json({
      error: `Unsupported or invalid image format. Supported formats: ${supportedFormats}.`,
    });
  }
  try {
    await sharp(req.file.buffer, {
      failOn: "warning",
      limitInputPixels: 40000000,
      animated: detectedType === "image/gif",
    }).stats();
  } catch (err) {
    return res.status(415).json({ error: "Invalid or corrupted image file" });
  }
  req.file.mimetype = detectedType;
  next();
}

module.exports = validateImage;
