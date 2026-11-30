require('dotenv').config();

const maxImagesPerQuestion = Number(process.env.MAX_IMAGES_PER_QUESTION ?? 5);

if (!Number.isInteger(maxImagesPerQuestion) || maxImagesPerQuestion < 1) {
  throw new Error('MAX_IMAGES_PER_QUESTION must be a positive integer');
}

module.exports = {
  port: process.env.PORT || 3000,
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1h',
  maxImagesPerQuestion,
};