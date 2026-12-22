const questionRepository = require("../repositories/question.repository");
const submissionRepository = require("../repositories/submission.repository");
const { QUESTION_TYPES } = require("../models/Question");
const Deployment = require("../models/Deployment");
const Submission = require("../models/Submission");
const templates = require("../config/templates");
const presentations = require("../config/presentations");

// Strip whichever field holds the correct answer, based on question type
function sanitizeQuestion(q) {
  const base = { id: q.id, question: q.question, type: q.type };
  switch (q.type) {
    case QUESTION_TYPES.MULTIPLE_CHOICE:
    case QUESTION_TYPES.MULTI_SELECT:
      return { ...base, options: q.options };
    case QUESTION_TYPES.TRUE_FALSE:
      return { ...base, options: ["True", "False"] };
    case QUESTION_TYPES.SHORT_ANSWER:
      return base;
    default:
      return base;
  }
}

function sanitizeDeploymentQuestion(q, includeAnswers = false) {
  const base = {
    id: q.id,
    question: q.question,
    type: q.type,
    images: q.images || [],
  };
  switch (q.type) {
    case QUESTION_TYPES.MULTIPLE_CHOICE:
    case QUESTION_TYPES.MULTI_SELECT:
      return {
        ...base,
        options: q.options,
        ...(includeAnswers && {
          correctOptionId: q.correctOptionId,
          correctOptionIds: q.correctOptionIds,
        }),
      };
    case QUESTION_TYPES.TRUE_FALSE:
      return {
        ...base,
        options: [
          { id: "true", text: "True" },
          { id: "false", text: "False" },
        ],
        ...(includeAnswers && {
          correctAnswer: q.correctAnswer,
        }),
      };
    case QUESTION_TYPES.LIKERT:
      return {
        ...base,
        scale: q.scale,
      };
    case QUESTION_TYPES.SHORT_ANSWER:
      return {
        ...base,
        ...(includeAnswers && {
          correctAnswer: q.correctAnswer,
          caseSensitive: q.caseSensitive,
        }),
      };
    default:
      return base;
  }
}
function getLevenshteinDistance(a, b) {
  const matrix = Array.from({ length: b.length + 1 }, () =>
    Array(a.length + 1).fill(0),
  );
  for (let i = 0; i <= a.length; i++) matrix[0][i] = i;
  for (let j = 0; j <= b.length; j++) matrix[j][0] = j;
  for (let j = 1; j <= b.length; j++) {
    for (let i = 1; i <= a.length; i++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[j][i] = Math.min(
        matrix[j][i - 1] + 1,
        matrix[j - 1][i] + 1,
        matrix[j - 1][i - 1] + cost,
      );
    }
  }
  return matrix[b.length][a.length];
}
function isCorrect(q, submitted) {
  switch (q.type) {
    case QUESTION_TYPES.MULTIPLE_CHOICE:
      return submitted === q.correctOptionId;
    case QUESTION_TYPES.TRUE_FALSE:
      return submitted === q.correctAnswer;
    case QUESTION_TYPES.MULTI_SELECT: {
      if (!Array.isArray(submitted)) {
        return false;
      }
      const given = [...submitted].sort();
      const expected = [...q.correctOptionIds].sort();
      return (
        given.length === expected.length &&
        given.every((value, index) => value === expected[index])
      );
    }
    case QUESTION_TYPES.SHORT_ANSWER: {
      if (typeof submitted !== "string") {
        return false;
      }
      const normalize = (value) => {
        let result = value
          .trim()
          .replace(/[.,!?;:'"()[\]{}]/g, "")
          .replace(/\s+/g, " ");
        if (!q.caseSensitive) {
          result = result.toLowerCase();
        }
        result = result.replace(/^(a|an|the)\s+/i, "");
        return result;
      };
      const given = normalize(submitted);
      const expected = normalize(q.correctAnswer);
      if (given === expected) return true;
      if (!q.fuzzyMatching) return false;
      const maxLength = Math.max(given.length, expected.length);
      if (maxLength === 0) return true;
      const distance = getLevenshteinDistance(given, expected);
      const similarity = ((maxLength - distance) / maxLength) * 100;
      return similarity >= (q.fuzzyThreshold ?? 90);
    }
    default:
      return false;
  }
}

// Return question data without revealing the answer key
async function getQuestions() {
  const questions = await questionRepository.findAll();
  return questions.map(sanitizeQuestion);
}

async function scoreSubmission(deploymentId, answers) {
  const deployment = await Deployment.findOne({
    _id: deploymentId,
    status: "active",
  });
  if (!deployment) {
    throw new Error("Deployment not found");
  }
  let score = 0;
  const results = deployment.questions.map((q) => {
    if (q.type === QUESTION_TYPES.LIKERT) {
      return {
        questionId: q.id,
        correct: null,
      };
    }
    const submitted = answers[q.id];
    const correct = isCorrect(q, submitted);
    if (correct) {
      score += 1;
    }
    return {
      questionId: q.id,
      correct,
    };
  });
  const submission = await submissionRepository.create({
    deploymentId,
    status: "completed",
    answers: new Map(Object.entries(answers)),
    score,
    total: deployment.questions.filter((q) => q.type !== QUESTION_TYPES.LIKERT)
      .length,
    results,
    completedAt: new Date(),
  });
  return submission;
}

async function createSubmission(deploymentId, questionId, answer) {
  const deployment = await Deployment.findOne({
    _id: deploymentId,
    status: "active",
  });
  if (!deployment) {
    throw new Error("Deployment not found");
  }
  const question = deployment.questions.find((q) => q.id === questionId);
  if (!question) {
    throw new Error("Question not found");
  }
  const answers = new Map([[questionId, answer]]);
  const correct = isCorrect(question, answer);
  const submission = await submissionRepository.create({
    deploymentId,
    status: "in-progress",
    answers,
    score: correct ? 1 : 0,
    total: deployment.questions.length,
    results: [
      {
        questionId,
        correct,
      },
    ],
  });
  return submission;
}

async function updateSubmission(submissionId, questionId, answer) {
  const submission = await submissionRepository.findById(submissionId);
  if (!submission) {
    throw new Error("Submission not found");
  }
  if (submission.status !== "in-progress") {
    throw new Error("Submission is no longer in progress");
  }
  const deployment = await Deployment.findById(submission.deploymentId);
  if (!deployment) {
    throw new Error("Deployment not found");
  }
  const question = deployment.questions.find((q) => q.id === questionId);
  if (!question) {
    throw new Error("Question not found");
  }
  const answers =
    submission.answers instanceof Map
      ? submission.answers
      : new Map(Object.entries(submission.answers || {}));
  if (answers.has(questionId)) {
    throw new Error("Question already submitted");
  }
  answers.set(questionId, answer);
  submission.answers = answers;
  const answersObject = Object.fromEntries(answers);
  const results = deployment.questions
    .filter((q) => Object.prototype.hasOwnProperty.call(answersObject, q.id))
    .map((q) => ({
      questionId: q.id,
      correct:
        q.type === QUESTION_TYPES.LIKERT
          ? null
          : isCorrect(q, answersObject[q.id]),
    }));
  submission.score = results.filter((result) => result.correct === true).length;
  submission.total = deployment.questions.filter(
    (q) => q.type !== QUESTION_TYPES.LIKERT,
  ).length;
  submission.results = results;
  if (answers.size === deployment.questions.length) {
    submission.status = "completed";
    submission.results = deployment.questions.map((q) => ({
      questionId: q.id,
      correct:
        q.type === QUESTION_TYPES.LIKERT
          ? null
          : isCorrect(q, answersObject[q.id]),
    }));
    submission.score = submission.results.filter(
      (result) => result.correct === true,
    ).length;
    submission.completedAt = new Date();
  }
  await submission.save();
  return submission;
}
async function abandonSubmission(submissionId) {
  const submission = await submissionRepository.findById(submissionId);
  if (!submission) {
    throw new Error("Submission not found");
  }
  if (submission.status !== "in-progress") {
    throw new Error("Submission is no longer in progress");
  }
  submission.status = "abandoned";
  await submission.save();
  return submission;
}

async function getActiveDeployment(
  id,
  includeAnswers = false,
  submissionId = null,
) {
  const deployment = await Deployment.findById(id);
  if (!deployment) {
    return null;
  }
  const submission = submissionId
    ? await Submission.findOne({
        _id: submissionId,
        deploymentId: deployment._id,
      })
    : null;
  if (
    deployment.status !== "active" &&
    (!submission || !["in-progress", "completed"].includes(submission.status))
  ) {
    return null;
  }
  const template = templates[deployment.template?.id];
  if (!template || template.version !== deployment.template?.version) {
    throw new Error("Deployment references an invalid template");
  }
  const presentation = presentations[deployment.presentation?.id];
  if (
    !presentation ||
    presentation.version !== deployment.presentation?.version
  ) {
    throw new Error("Deployment references an invalid presentation");
  }
  return {
    id: deployment._id,
    name: deployment.name,
    status: deployment.status,
    language: deployment.language,
    template: deployment.template,
    presentation: deployment.presentation,
    randomiseOptions: deployment.randomiseOptions,
    randomiseQuestions: deployment.randomiseQuestions,
    questions: deployment.questions.map((q) =>
      sanitizeDeploymentQuestion(q, includeAnswers),
    ),
    submission: submission
      ? {
          status: submission.status,
          answers: Object.fromEntries(submission.answers || []),
          score: submission.score,
          total: submission.total,
          results: submission.results,
          completedAt: submission.completedAt,
        }
      : null,
  };
}

module.exports = {
  getQuestions,
  scoreSubmission,
  createSubmission,
  updateSubmission,
  getActiveDeployment,
  abandonSubmission,
  isCorrect,
};
