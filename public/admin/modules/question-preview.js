
import { apiFetch } from "./api.js";
import { renderTemplate } from "../../js/template.js";

const dialog = document.getElementById("question-preview-dialog");
const content = document.getElementById("question-preview-content");
const feedback = document.getElementById("question-preview-feedback");
const submitButton = document.getElementById("question-preview-submit-btn");
const completeButton = document.getElementById("question-preview-complete-btn");
const resetButton = document.getElementById("question-preview-reset-btn");
const closeButton = document.getElementById("question-preview-close-btn");

let currentQuestion = null;

function prepareQuestion(question) {
  const prepared = {
    ...question,
    id: question._id,
    index: 0,
    review: false,
    submitted: false,
  };

  if (question.options) {
    prepared.options = question.options.map((option, index) => ({
      ...option,
      id: `option_${index}`,
    }));
  }

  if (question.type === "multiple-choice") {
    prepared.correctOptionId = `option_${question.correctIndex}`;
  }

  if (question.type === "multi-select") {
    prepared.correctOptionIds = question.correctIndexes.map(
      (index) => `option_${index}`,
    );
  }

  if (question.type === "true-false") {
    prepared.options = [
      { id: "true", text: "True" },
      { id: "false", text: "False" },
    ];
  }

  return prepared;
}

async function renderPreview(question, savedAnswer, submitted = false) {
  const prepared = {
    ...prepareQuestion(question),
    savedAnswer,
    submitted,
  };

  content.innerHTML = await renderTemplate(
    "/quiz/templates/quiz-question.hbs",
    prepared,
  );
}

function collectPreviewAnswer() {
  const question = currentQuestion;
  const inputs = content.querySelectorAll("input");

  if (question.type === "short-answer") {
    return inputs[0]?.value ?? "";
  }

  if (question.type === "multi-select") {
    return [...inputs]
      .filter((input) => input.checked)
      .map((input) => input.value);
  }

  const selected = [...inputs].find((input) => input.checked);

  if (!selected) {
    return null;
  }

  if (question.type === "true-false") {
    return selected.value === "true";
  }

  return selected.value;
}

async function submitPreviewAnswer(answer) {
  if (answer === null) {
    feedback.textContent = "Please select or enter an answer.";
    return;
  }

  try {
    const response = await apiFetch(
      `/api/admin/questions/${currentQuestion._id}/preview`,
      {
        method: "POST",
        body: JSON.stringify({ answer }),
      },
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Failed to check answer.");
    }

    await renderPreview(currentQuestion, answer, true);
    feedback.textContent = result.correct ? "Correct!" : "Incorrect.";
    submitButton.disabled = true;
    completeButton.disabled = true;
  } catch (error) {
    console.error("Question preview failed:", error);
    feedback.textContent = error.message;
  }
}

function getCorrectAnswer(question) {
  switch (question.type) {
    case "multiple-choice":
      return `option_${question.correctIndex}`;
    case "multi-select":
      return question.correctIndexes.map((index) => `option_${index}`);
    case "true-false":
    case "short-answer":
      return question.correctAnswer;
    default:
      return null;
  }
}

export async function previewQuestion(question) {
  currentQuestion = question;
  feedback.textContent = "";
  submitButton.disabled = false;
  completeButton.disabled = false;

  try {
    await renderPreview(question);
    dialog.showModal();
  } catch (error) {
    console.error("Unable to render question preview:", error);
    feedback.textContent = "Unable to display question preview.";
  }

  submitButton.onclick = () => {
    submitPreviewAnswer(collectPreviewAnswer());
  };

  completeButton.onclick = () => {
    submitPreviewAnswer(getCorrectAnswer(currentQuestion));
  };

  resetButton.onclick = async () => {
    feedback.textContent = "";
    submitButton.disabled = false;
    completeButton.disabled = false;
    await renderPreview(currentQuestion);
  };

  closeButton.onclick = () => {
    dialog.close();
  };
}
