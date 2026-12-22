import { socket } from "../js/realtime.js";
import { renderTemplate } from "/js/template.js";
import { showNotification } from "../js/notifications.js";

let dismissDeploymentClosedNotification = () => {};
socket.on("deployment-status-changed", ({ status }) => {
  deploymentStatus = status;

  if (status === "closed") {
    dismissDeploymentClosedNotification();

    dismissDeploymentClosedNotification = showNotification(
      "This deployment has been closed. You can finish your current attempt, but cannot start another.",
      "warning",
      { duration: 0 },
    );
  } else if (status === "active") {
    dismissDeploymentClosedNotification();
    dismissDeploymentClosedNotification = () => {};
  }
});

const quizTitle = document.getElementById("quiz-title");
const questionsContainer = document.getElementById("questions");
const quizForm = document.getElementById("quiz-form");
const resultsContainer = document.getElementById("results");

let quizQuestions = [];
let reviewToken = sessionStorage.getItem("quizReviewToken");
let quizTemplateId = "default";
let submissionId = null;
let deploymentStatus = null;

function getDeploymentId() {
  const params = new URLSearchParams(window.location.search);
  return params.get("id");
}

async function requestReviewCredentials() {
  const email = prompt("Reviewer email:");
  if (!email) {
    return;
  }
  const password = prompt("Reviewer password:");
  if (!password) {
    return;
  }
  try {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password }),
    });
    if (!response.ok) {
      throw new Error("Invalid email or password");
    }
    const data = await response.json();
    reviewToken = data.token;
    sessionStorage.setItem("quizReviewToken", reviewToken);
    await loadQuiz();
  } catch (err) {
    console.error("Review authentication failed:", err);
  }
}

function shuffle(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

async function getTemplatePath(templateId, templateName) {
  const defaultPath = `/quiz/templates/${templateName}.hbs`;
  if (!templateId || templateId === "default") {
    return defaultPath;
  }
  const overridePath = `/quiz/templates/${templateId}/${templateName}.hbs`;
  const response = await fetch(overridePath, { method: "HEAD" });
  return response.ok ? overridePath : defaultPath;
}

async function renderQuestion(
  question,
  index,
  randomiseOptions,
  review,
  templateId,
) {
  if (question.options && randomiseOptions) {
    question = {
      ...question,
      options: shuffle([...question.options]),
    };
  }
  if (review && question.type === "true-false") {
    question = {
      ...question,
      correctAnswer: String(question.correctAnswer),
    };
  }
  switch (question.type) {
    case "multiple-choice":
    case "true-false":
    case "multi-select":
    case "short-answer":
    case "likert":
      break;
    default:
      console.warn("Unknown question type:", question.type);
      return "";
  }
  console.log("Question passed to template:", question);
  return renderTemplate(await getTemplatePath(templateId, "quiz-question"), {
    ...question,
    index,
    review,
  });
}
document.addEventListener("keydown", (event) => {
  if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === "a") {
    event.preventDefault();
    if (reviewToken) {
      reviewToken = null;
      sessionStorage.removeItem("quizReviewToken");
      document.body.classList.remove("review-mode");
      loadQuiz();
    } else {
      requestReviewCredentials();
    }
  }
});
async function loadQuiz() {
  const deploymentId = getDeploymentId();
  submissionId = sessionStorage.getItem(`quizSubmission:${deploymentId}`);
  if (!deploymentId) {
    quizTitle.textContent = "Quiz not found";
    return;
  }
  try {
    const response = await fetch(
      reviewToken
        ? `/api/quiz/${deploymentId}/review`
        : `/api/quiz/${deploymentId}${submissionId ? `?submissionId=${encodeURIComponent(submissionId)}` : ""}`,
      reviewToken
        ? {
            headers: {
              Authorization: `Bearer ${reviewToken}`,
            },
          }
        : {},
    );
    if (!response.ok) {
      if (response.status === 401 && reviewToken) {
        reviewToken = null;
        sessionStorage.removeItem("quizReviewToken");
        document.body.classList.remove("review-mode");
        await loadQuiz();
        return;
      }
      throw new Error(`HTTP ${response.status}`);
    }
    const quiz = await response.json();
    socket.connect();
    socket.emit("join-deployment", {
      deploymentId,
      submissionId: submissionId || null,
    });
    deploymentStatus = quiz.status;
    document.documentElement.lang = quiz.language || "en-GB";
    quizTemplateId = quiz.template?.id || "default";
    quizTitle.textContent = quiz.name;
    const isCompleted = quiz.submission?.status === "completed";
    if (isCompleted && quiz.presentation?.id === "one-at-a-time") {
      quizQuestions = quiz.questions;
      questionsContainer.innerHTML = "";
      await renderCompletedResults(quiz.submission);
      return;
    }
    document.body.classList.toggle("review-mode", Boolean(reviewToken));
    quizQuestions = quiz.randomiseQuestions
      ? shuffle([...quiz.questions])
      : quiz.questions;

    questionsContainer.innerHTML = "";
    const renderQuestionForPresentation = (question, index) =>
      renderQuestion(
        question,
        index,
        quiz.randomiseOptions,
        Boolean(reviewToken),
        quizTemplateId,
      );
    const presentationModule = await loadPresentation(quiz.presentation?.id);
    await presentationModule.renderPresentation(
      quizQuestions,
      renderQuestionForPresentation,
      submitQuestion,
      resetQuiz,
      quiz.submission?.answers || {},
    );
    if (isCompleted) {
      const submitButton = questionsContainer.querySelector(
        'button[type="submit"]',
      );
      if (submitButton) {
        submitButton.disabled = true;
      }
      await renderCompletedResults(quiz.submission);
    }
  } catch (err) {
    console.error(err);
    quizTitle.textContent = "Unable to load quiz";
  }
}

function prepareQuizResults(result, deploymentStatus) {
  const results = result.results.map((item, index) => {
    const question = quizQuestions.find((q) => q.id === item.questionId);
    return {
      ...item,
      questionText: question ? question.question : `Question ${index + 1}`,
      userAnswer: result.answers[item.questionId],
      questionType: question?.type,
    };
  });
  return {
    score: result.score,
    total: result.total,
    results,
    canStartAgain: deploymentStatus === "active",
  };
}
async function renderCompletedResults(result) {
  const templateData = prepareQuizResults(result, deploymentStatus);
  resultsContainer.innerHTML = await renderTemplate(
    await getTemplatePath(quizTemplateId, "quiz-results"),
    templateData,
  );
  const startAgainButton = resultsContainer.querySelector(".quiz-start-again");
  if (startAgainButton) {
    startAgainButton.addEventListener("click", startAgain);
  }
}

async function startAgain() {
  const deploymentId = getDeploymentId();
  sessionStorage.removeItem(`quizSubmission:${deploymentId}`);
  submissionId = null;
  resultsContainer.innerHTML = "";
  questionsContainer.innerHTML = "";
  await loadQuiz();
}
function collectAnswers() {
  const answers = {};
  quizForm.querySelectorAll("input").forEach((input) => {
    if (input.type === "checkbox") {
      if (input.checked) {
        if (!answers[input.name]) {
          answers[input.name] = [];
        }
        answers[input.name].push(input.value);
      }
    } else if (input.type === "radio") {
      if (input.checked) {
        if (input.dataset.type === "boolean") {
          answers[input.name] = input.value === "true";
        } else {
          answers[input.name] = input.value;
        }
      }
    } else {
      answers[input.name] = input.value;
    }
  });
  return answers;
}

async function submitQuestion(questionId, answer) {
  const deploymentId = getDeploymentId();
  const url = submissionId
    ? `/api/submissions/${submissionId}`
    : "/api/submissions";
  const method = submissionId ? "PATCH" : "POST";
  const body = submissionId
    ? { questionId, answer }
    : { deploymentId, questionId, answer };
  const response = await fetch(url, {
    method,
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const error = await response.json();
    console.error("Submission error:", error);
    throw new Error(`HTTP ${response.status}`);
  }
  const submission = await response.json();
  submissionId = submission._id;
  sessionStorage.setItem(`quizSubmission:${deploymentId}`, submissionId);
  if (submission.status === "completed") {
    await renderCompletedResults(submission);
  }
  return submission;
}

quizForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const answers = collectAnswers();
  const deploymentId = getDeploymentId();
  try {
    const response = await fetch("/api/submit", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        deploymentId,
        answers,
      }),
    });
    if (!response.ok) {
      const error = await response.json();
      console.error("Server error:", error);
      throw new Error(`HTTP ${response.status}`);
    }
    const submitButton = quizForm.querySelector('button[type="submit"]');
    if (submitButton) {
      submitButton.disabled = true;
    }
    quizForm.querySelectorAll("input").forEach((input) => {
      input.disabled = true;
    });

    const result = await response.json();
    submissionId = result._id;
    sessionStorage.setItem(`quizSubmission:${deploymentId}`, submissionId);
    const templateData = prepareQuizResults(result);
    resultsContainer.innerHTML = await renderTemplate(
      await getTemplatePath(quizTemplateId, "quiz-results"),
      templateData,
    );
  } catch (err) {
    console.error("Submission failed:", err);
  }
});
async function resetQuiz() {
  const deploymentId = getDeploymentId();
  const resetButtons = document.querySelectorAll(".quiz-reset");
  resetButtons.forEach((button) => {
    button.disabled = true;
  });
  try {
    if (submissionId) {
      const response = await fetch(`/api/submissions/${submissionId}/abandon`, {
        method: "POST",
      });
      if (!response.ok) {
        const error = await response.json();
        if (
          response.status !== 409 ||
          error.error !== "Submission is no longer in progress"
        ) {
          throw new Error(error.error || `HTTP ${response.status}`);
        }
      }
    }
    sessionStorage.removeItem(`quizSubmission:${deploymentId}`);
    submissionId = null;
    resultsContainer.innerHTML = "";
    questionsContainer.innerHTML = "";
    await loadQuiz();
  } catch (error) {
    console.error("Quiz reset failed:", error);
    resetButtons.forEach((button) => {
      button.disabled = false;
    });
  }
}
loadQuiz();
