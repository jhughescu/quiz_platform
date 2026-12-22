const mongoose = require("mongoose");

const deploymentOptionSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true,
    },
    text: {
      type: String,
      required: true,
    },
    image: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Image",
      default: null,
    },
  },
  { _id: false },
);

const deploymentQuestionSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true,
    },
    type: {
      type: String,
      required: true,
    },
    question: {
      type: String,
      required: true,
    },
    images: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Image",
        },
      ],
      default: [],
      validate: {
        validator: (images) =>
          images.length <= require("../config").maxImagesPerQuestion,
        message: "Too many images for this question",
      },
    },
    options: {
      type: [deploymentOptionSchema],
      default: undefined,
    },
    scale: {
      type: [String],
      default: undefined,
    },
    correctOptionId: {
      type: String,
    },
    correctOptionIds: {
      type: [String],
    },
    correctAnswer: {
      type: mongoose.Schema.Types.Mixed,
    },
    caseSensitive: {
      type: Boolean,
    },
    fuzzyMatching: {
      type: Boolean,
    },
    fuzzyThreshold: {
      type: Number,
      min: 1,
      max: 100,
    },
  },
  { _id: false },
);
const deploymentTemplateSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true,
      default: "default",
    },

    version: {
      type: String,
      required: true,
      default: "1.0",
    },
  },
  { _id: false },
);
const deploymentPresentationSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true,
      default: "default",
    },
    version: {
      type: String,
      required: true,
      default: "1.0",
    },
  },
  { _id: false },
);
const deploymentSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    language: {
      type: String,
      required: true,
      default: "en-GB",
      trim: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    sourceQuestionBankId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "QuestionBank",
      required: true,
    },

    template: {
      type: deploymentTemplateSchema,
      required: true,
      default: () => ({
        id: "default",
        version: "1.0",
      }),
    },
    presentation: {
      type: deploymentPresentationSchema,
      required: true,
      default: () => ({
        id: "default",
        version: "1.0",
      }),
    },

    status: {
      type: String,
      enum: ["active", "closed"],
      default: "active",
    },
    randomiseOptions: {
      type: Boolean,
      default: false,
    },
    randomiseQuestions: {
      type: Boolean,
      default: false,
    },
    fuzzyMatching: {
      type: Boolean,
      default: false,
    },
    fuzzyThreshold: {
      type: Number,
      min: 1,
      max: 100,
      default: 90,
    },
    questions: {
      type: [deploymentQuestionSchema],
      required: true,
    },
  },
  { timestamps: true },
);

module.exports = mongoose.model("Deployment", deploymentSchema);
