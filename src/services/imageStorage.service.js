const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const imageFormats = require('../config/imageFormats');
const storageDirectory = process.env.IMAGE_STORAGE_PATH || path.join(process.cwd(), 'uploads', 'images');


function getFilePath(storageKey) {
  const filename = path.basename(storageKey);
  const extension = path.extname(filename).toLowerCase();
  const uuid = path.basename(filename, extension);
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const supportedExtensions = Object.values(imageFormats).some(
    (format) => format.extensions.includes(extension)
  );
  if (filename !== storageKey || !uuidPattern.test(uuid) || !supportedExtensions) {
    throw new Error('Invalid image storage key');
  }
  return path.join(storageDirectory, filename);
}
async function save(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer)) {
    throw new Error('Image data must be a buffer');
  }
  const format = imageFormats[mimeType];
  if (!format || !format.extensions.length) {
    throw new Error('Unsupported image type');
  }
  const extension = format.extensions[0].replace(/^\./, '');
  await fs.mkdir(storageDirectory, { recursive: true });
  const storageKey = `${crypto.randomUUID()}.${extension}`;
  await fs.writeFile(getFilePath(storageKey), buffer);
  return storageKey;
}
async function read(storageKey) {
  return fs.readFile(getFilePath(storageKey));
}
async function remove(storageKey) {
  await fs.rm(getFilePath(storageKey), { force: true });
}
async function list() {
  try {
    const entries = await fs.readdir(storageDirectory, {
      withFileTypes: true,
    });
    return entries
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name);
  } catch (err) {
    if (err.code === "ENOENT") {
      return [];
    }
    throw err;
  }
}
module.exports = { save, read, remove, list };