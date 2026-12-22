const mongoose = require("mongoose");
const Deployment = require("../models/Deployment");
const QuestionBank = require("../models/QuestionBank");
const questionRepository = require("../repositories/question.repository");
const deploymentRepository = require("../repositories/deployment.repository");
const presentations = require("../config/presentations");
const imageCleanupService = require("./imageCleanup.service");

async function createDeployment({
  name,
  language,
  questionBankId,
  template,
  presentation,
  randomiseOptions,
  randomiseQuestions,
  fuzzyMatching = false,
  fuzzyThreshold = 90,
  user,
}) {
  const questionBank = await QuestionBank.findById(questionBankId);
  if (!questionBank) {
    throw new Error("Question bank not found");
  }
  if (!canModify(questionBank, user)) {
    throw new Error("You do not have permission to deploy this question bank");
  }
  const questions = await questionRepository.findByQuestionBank(questionBankId);
  if (presentation.id === "one-at-a-time" && questions.length === 1) {
    throw new Error(
      "A one-at-a-time deployment must contain at least two questions",
    );
  }
  const questionSnapshot = createQuestionSnapshot(
    questions,
    fuzzyMatching,
    fuzzyThreshold,
  );
  const deployment = await Deployment.create({
    name,
    language,
    createdBy: user.sub,
    sourceQuestionBankId: questionBankId,
    template,
    presentation,
    randomiseOptions,
    randomiseQuestions,
    fuzzyMatching,
    fuzzyThreshold,
    questions: questionSnapshot,
  });
  return deployment;
}

function canModify(entity, user) {
  if (user.role === "superuser") {
    return true;
  }
  return entity.createdBy.toString() === user.sub;
}

function createQuestionSnapshot(
  questions,
  deploymentFuzzyMatching,
  deploymentFuzzyThreshold,
) {
  return questions.map((question) => {
    const snapshot = {
      id: `q_${new mongoose.Types.ObjectId().toString()}`,
      type: question.type,
      question: question.question,
      images: question.images || [],
    };
    if (question.type === "multiple-choice") {
      snapshot.options = question.options.map((option) => ({
        id: `o_${new mongoose.Types.ObjectId().toString()}`,
        text: option.text,
        image: option.image || null,
      }));
      snapshot.correctOptionId = snapshot.options[question.correctIndex].id;
    }
    if (question.type === "true-false") {
      snapshot.correctAnswer = question.correctAnswer;
    }
    if (question.type === "multi-select") {
      snapshot.options = question.options.map((option) => ({
        id: `o_${new mongoose.Types.ObjectId().toString()}`,
        text: option.text,
        image: option.image || null,
      }));
      snapshot.correctOptionIds = question.correctIndexes.map(
        (index) => snapshot.options[index].id,
      );
    }
    if (question.type === "short-answer") {
      snapshot.correctAnswer = question.correctAnswer;
      snapshot.caseSensitive = question.caseSensitive;
      snapshot.fuzzyMatching =
        question.fuzzyMatching ?? deploymentFuzzyMatching;
      snapshot.fuzzyThreshold =
        question.fuzzyThreshold ?? deploymentFuzzyThreshold;
    }
    if (question.type === "likert") {
      snapshot.scale = question.scale;
    }
    return snapshot;
  });
}

async function listDeployments(user) {
  const filter = user.role === "superuser" ? {} : { createdBy: user.sub };
  return Deployment.find(filter)
    .sort({ createdAt: -1 })
    .select(
      "name createdBy sourceQuestionBankId template status createdAt updatedAt",
    );
}

async function getDeployment(id, user) {
  const deployment = await Deployment.findById(id);
  if (!deployment) {
    return null;
  }
  if (
    user.role !== "superuser" &&
    deployment.createdBy.toString() !== user.sub
  ) {
    throw new Error("You do not have permission to view this deployment");
  }
  const presentationId = deployment.presentation?.id;
  const presentation = presentations[presentationId];
  return {
    ...deployment.toObject(),
    presentation: {
      ...(deployment.presentation?.toObject?.() || {}),
      name: presentation?.name || presentationId || "Unknown",
    },
  };
}

async function getActiveDeployment(id) {
  const deployment = await Deployment.findOne({
    _id: id,
    status: "active",
  });
  return deployment;
}

async function deleteDeployment(id, user) {
  const deployment = await deploymentRepository.findById(id);
  if (!deployment) {
    return null;
  }
  if (
    user.role !== "superuser" &&
    deployment.createdBy.toString() !== user.sub
  ) {
    throw new Error("You do not have permission to delete this deployment");
  }
  await deploymentRepository.deleteById(id);
  const imageIds = new Set(
    deployment.questions
      .flatMap((question) => [
        ...(question.images || []),
        ...(question.options || []).map((option) => option.image),
      ])
      .filter(Boolean)
      .map((imageId) => imageId.toString()),
  );
  await Promise.all(
    [...imageIds].map((imageId) =>
      imageCleanupService.deleteImageIfUnused(imageId),
    ),
  );
  return deployment;
}
async function updateDeploymentStatus(id, status, user) {
  if (!["active", "closed"].includes(status)) {
    throw new Error("Invalid deployment status");
  }
  const deployment = await deploymentRepository.findById(id);
  if (!deployment) {
    return null;
  }
  if (
    user.role !== "superuser" &&
    deployment.createdBy.toString() !== user.sub
  ) {
    throw new Error("You do not have permission to update this deployment");
  }
  deployment.status = status;
  await deployment.save();
  return deployment;
}

module.exports = {
  createDeployment,
  createQuestionSnapshot,
  listDeployments,
  getDeployment,
  getActiveDeployment,
  deleteDeployment,
  updateDeploymentStatus,
};
