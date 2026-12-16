import {
  getQuestionBanks,
  openQuestionBankDialog,
  deleteQuestionBank,
} from "./question-banks.js";
import { openEditDialog, deleteQuestion } from "./questions.js";
import { renderTemplate } from "../../js/template.js";
import { previewQuestion } from "./question-preview.js";

const QUESTION_GROUP_STORAGE_KEY = "quizAdminExpandedQuestionGroups";
function getSavedQuestionGroupStates() {
  try {
    return JSON.parse(
      sessionStorage.getItem(QUESTION_GROUP_STORAGE_KEY) || "{}",
    );
  } catch {
    return {};
  }
}
function saveQuestionGroupState(id, expanded) {
  const states = getSavedQuestionGroupStates();
  states[id] = expanded;
  sessionStorage.setItem(QUESTION_GROUP_STORAGE_KEY, JSON.stringify(states));
}

export async function renderQuestionGroups(
  questions,
  { questionGroups, loadQuestions, exportQuestionBank, showOwner },
) {
  const unbankedQuestions = questions.filter(
    (question) => !question.questionBank,
  );
  const groups = [
    {
      name: "Unbanked Questions",
      questions: unbankedQuestions,
      bank: null,
    },
    ...getQuestionBanks().map((bank) => ({
      name: bank.name,
      questions: questions.filter(
        (question) => question.questionBank === bank._id,
      ),
      bank,
    })),
  ];
  const groupData = groups.map((group) => ({
    ...group,
    showOwner,
    ownerEmail: group.bank?.createdBy?.email || "Unknown",
    questions: group.questions.map((question) => ({
      ...question,
      ownerEmail: question.createdBy?.email || "Unknown",
    })),
  }));
  questionGroups.innerHTML = await renderTemplate(
    "/admin/templates/question-groups.hbs",
    {
      groups: groupData,
      showOwner,
    },
  );
  const savedGroupStates = getSavedQuestionGroupStates();
  questionGroups
    .querySelectorAll(".question-group-toggle")
    .forEach((button) => {
      const id = button.dataset.groupId;
      const expanded = savedGroupStates[id] === true;
      const content = document.getElementById(
        button.getAttribute("aria-controls"),
      );
      content.hidden = !expanded;
      button.setAttribute("aria-expanded", String(expanded));
      button.querySelector(".group-toggle-icon").textContent = expanded
        ? "▼"
        : "▶";
      button.addEventListener("click", () => {
        const isExpanded = button.getAttribute("aria-expanded") === "true";
        content.hidden = isExpanded;
        button.setAttribute("aria-expanded", String(!isExpanded));
        button.querySelector(".group-toggle-icon").textContent = isExpanded
          ? "▶"
          : "▼";
        saveQuestionGroupState(id, !isExpanded);
      });
    });
  questionGroups.querySelectorAll("tr[data-id]").forEach((row) => {
    const id = row.dataset.id;
    const question = questions.find((q) => q._id === id);
    row
      .querySelector(".preview-btn")
      .addEventListener("click", () => previewQuestion(question));
    row
      .querySelector(".edit-btn")
      .addEventListener("click", () => openEditDialog(question));
    row
      .querySelector(".delete-btn")
      .addEventListener("click", () => deleteQuestion(id, loadQuestions));
  });
  questionGroups.querySelectorAll(".export-bank-btn").forEach((button) => {
    button.addEventListener("click", () =>
      exportQuestionBank(button.dataset.id),
    );
  });
  questionGroups.querySelectorAll(".edit-bank-btn").forEach((button) => {
    button.addEventListener("click", () =>
      openQuestionBankDialog(
        getQuestionBanks().find((bank) => bank._id === button.dataset.id),
      ),
    );
  });
  questionGroups.querySelectorAll(".delete-bank-btn").forEach((button) => {
    button.addEventListener("click", () =>
      deleteQuestionBank(button.dataset.id, loadQuestions),
    );
  });
}
