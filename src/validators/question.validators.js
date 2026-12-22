const Joi = require("joi");

const TYPES = ["multiple-choice", "true-false", "multi-select", "short-answer", "likert"];
const optionSchema = Joi.object({
  text: Joi.string().trim().min(1).required(),
  image: Joi.string().hex().length(24).allow(null).optional(),
});

// One schema covering all question types; fields are required/forbidden based on `type`
const questionSchema = Joi.object({
  type: Joi.string()
    .valid(...TYPES)
    .required(),
  question: Joi.string().trim().min(1).required(),
  questionBank: Joi.string().hex().length(24).allow(null).optional(),
  images: Joi.array()
    .items(Joi.string().hex().length(24))
    .max(require("../config").maxImagesPerQuestion)
    .optional(),

  options: Joi.array()
    .items(optionSchema)
    .when("type", {
      is: Joi.valid("multiple-choice", "multi-select"),
      then: Joi.array().min(2).required(),
      otherwise: Joi.forbidden(),
    }),

    scale: Joi.array()
    .items(Joi.string().trim().min(1))
    .when("type", {
      is: "likert",
      then: Joi.array().min(2).max(10).required(),
      otherwise: Joi.forbidden(),
    }),

  correctIndex: Joi.number().integer().min(0).when("type", {
    is: "multiple-choice",
    then: Joi.required(),
    otherwise: Joi.forbidden(),
  }),

  correctIndexes: Joi.array()
    .items(Joi.number().integer().min(0))
    .when("type", {
      is: "multi-select",
      then: Joi.array().min(1).required().messages({
        "array.min": "Please select at least one correct answer.",
      }),
      otherwise: Joi.forbidden(),
    }),

  correctAnswer: Joi.alternatives().conditional("type", {
    switch: [
      { is: "true-false", then: Joi.boolean().required() },
      { is: "short-answer", then: Joi.string().trim().min(1).required() },
    ],
    otherwise: Joi.forbidden(),
  }),

  caseSensitive: Joi.boolean().when("type", {
    is: "short-answer",
    then: Joi.optional(),
    otherwise: Joi.forbidden(),
  }),
  fuzzyMatching: Joi.boolean().when("type", {
    is: "short-answer",
    then: Joi.optional(),
    otherwise: Joi.forbidden(),
  }),
  fuzzyThreshold: Joi.number().min(1).max(100).when("type", {
    is: "short-answer",
    then: Joi.optional(),
    otherwise: Joi.forbidden(),
  }),
});

const questionImportSchema = Joi.object({
  text: Joi.string().min(1).required(),
  questionBank: Joi.string().hex().length(24).allow(null).optional(),
});

module.exports = { questionSchema, questionImportSchema };
