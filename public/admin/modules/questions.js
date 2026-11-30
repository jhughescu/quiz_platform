import { apiFetch } from "./api.js";
import { resetAdminTimeout, getMaxImagesPerQuestion } from "./session.js";
import { renderTemplate } from "../../js/template.js";

let editingQuestionId = null;
let qType = document.getElementById("q-type");
let selectedImages = [];

export function initNewQuestionButton() {
  const questionDialog = document.getElementById("question-dialog");
  const questionForm = document.getElementById("question-form");
  const questionFormTitle = document.getElementById("question-form-title");
  const questionFormError = document.getElementById("question-form-error");
  document.getElementById("new-question-btn").addEventListener("click", () => {
    editingQuestionId = null;
    qType.disabled = false;
    questionFormTitle.textContent = "New Question";
    questionForm.reset();
    selectedImages.forEach((image) => {
      if (image.type === "new") URL.revokeObjectURL(image.previewUrl);
    });
    selectedImages = [];
    renderImagePreviews();
    updateTypeFields();
    questionFormError.textContent = "";
    questionDialog.showModal();
  });

  document.getElementById("q-image").addEventListener("change", (e) => {
    const files = Array.from(e.target.files || []);
    const maxImages = getMaxImagesPerQuestion();
    const availableSlots = maxImages - selectedImages.length;
    for (const file of files.slice(0, availableSlots)) {
      selectedImages.push({
        type: "new",
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }
    if (files.length > availableSlots) {
      questionFormError.textContent = `You can select a maximum of ${maxImages} images.`;
    } else {
      questionFormError.textContent = "";
    }
    e.target.value = "";
    renderImagePreviews();
  });

  document
    .getElementById("q-image-preview-container")
    .addEventListener("click", (e) => {
      const button = e.target.closest(".q-image-remove-btn");
      if (!button) return;
      const index = Number(button.dataset.imageIndex);
      const [removedImage] = selectedImages.splice(index, 1);
      if (removedImage?.type === "new") {
        URL.revokeObjectURL(removedImage.previewUrl);
      }
      renderImagePreviews();
    });
}
export function initQuestionCancelButton() {
  const questionDialog = document.getElementById("question-dialog");
  document
    .getElementById("question-cancel-btn")
    .addEventListener("click", () => {
      questionDialog.close();
    });
}
export function initQuestionTypeListener() {
  document
    .getElementById("q-type")
    .addEventListener("change", updateTypeFields);
}
export function initQuestionForm({ apiFetch, loadQuestions }) {
  const questionForm = document.getElementById("question-form");
  const questionFormError = document.getElementById("question-form-error");
  const questionDialog = document.getElementById("question-dialog");
  const imagePickerDialog = document.getElementById("image-picker-dialog");
  const imagePickerGallery = document.getElementById("image-picker-gallery");
  const imageInput = document.getElementById("q-image");
  async function openImagePicker() {
    imagePickerGallery.textContent = "Loading images...";
    imagePickerDialog.showModal();
    try {
      const res = await apiFetch("/api/admin/images", {}, true);
      if (!res.ok) {
        throw new Error("Failed to load images");
      }
      const images = await res.json();
      imagePickerGallery.innerHTML = await renderTemplate(
        "/admin/templates/image-gallery.hbs",
        {
          images: images.map((image) => ({
            ...image,
            displayDate: new Date(image.createdAt).toLocaleDateString(),
          })),
        },
      );
      imagePickerGallery.querySelectorAll("[data-image-id]").forEach((item) => {
        item.addEventListener("click", () => {
          const imageId = item.dataset.imageId;
          const alreadySelected = selectedImages.some(
            (image) => image.type === "existing" && image.id === imageId,
          );
          if (alreadySelected) return;
          const maxImages = getMaxImagesPerQuestion();
          if (selectedImages.length >= maxImages) {
            document.getElementById("question-form-error").textContent =
              `You can select a maximum of ${maxImages} images.`;
            return;
          }
          selectedImages.push({
            type: "existing",
            id: imageId,
          });
          document.getElementById("question-form-error").textContent = "";
          renderImagePreviews();
          item.classList.add("selected");
        });
      });
    } catch (err) {
      imagePickerGallery.textContent = err.message;
    }
  }
  document
    .getElementById("q-image-library-btn")
    .addEventListener("click", openImagePicker);
  document
    .getElementById("image-picker-close-btn")
    .addEventListener("click", () => imagePickerDialog.close());
  questionForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    questionFormError.textContent = "";
    try {
      const payload = buildQuestionPayload();
      payload.images = [];

      for (const image of selectedImages) {
        if (image.type === "existing") {
          payload.images.push(image.id);
          continue;
        }

        const formData = new FormData();
        formData.append("image", image.file);
        const uploadRes = await apiFetch(
          "/api/admin/images",
          { method: "POST", body: formData },
          true,
        );
        const uploadData = await uploadRes.json();
        if (!uploadRes.ok) {
          throw new Error(uploadData.error || "Image upload failed");
        }
        payload.images.push(uploadData.id);
      }
      const editingQuestionId = getEditingQuestionId();
      const path = editingQuestionId
        ? `/api/admin/questions/${editingQuestionId}`
        : "/api/admin/questions";
      const method = editingQuestionId ? "PUT" : "POST";
      const res = await apiFetch(
        path,
        { method, body: JSON.stringify(payload) },
        true,
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.details ? data.details.join("; ") : data.error || "Save failed",
        );
      }
      questionDialog.close();
      resetAdminTimeout();
      loadQuestions();
    } catch (err) {
      questionFormError.textContent = err.message;
    }
  });
}
export async function deleteQuestion(id, loadQuestions) {
  if (!confirm("Delete this question?")) return;
  await apiFetch(`/api/admin/questions/${id}`, { method: "DELETE" }, true);
  resetAdminTimeout();
  loadQuestions();
}
export function updateTypeFields() {
  const type = document.getElementById("q-type").value;
  document
    .getElementById("q-options-field")
    .classList.toggle(
      "active",
      type === "multiple-choice" || type === "multi-select",
    );
  document
    .getElementById("q-true-false-field")
    .classList.toggle("active", type === "true-false");
  document
    .getElementById("q-short-answer-field")
    .classList.toggle("active", type === "short-answer");
}
function renderImagePreviews() {
  const previewContainer = document.getElementById("q-image-preview-container");
  previewContainer.replaceChildren();
  selectedImages.forEach((image, index) => {
    const item = document.createElement("div");
    item.className = "q-image-preview-item";
    const preview = document.createElement("img");
    preview.alt = "Question image preview";
    preview.src =
      image.type === "existing" ? `/api/images/${image.id}` : image.previewUrl;
    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.textContent = "Remove image";
    removeButton.dataset.imageIndex = index;
    removeButton.className = "q-image-remove-btn";
    item.append(preview, removeButton);
    previewContainer.appendChild(item);
  });
}

export function openEditDialog(question) {
  editingQuestionId = question._id;
  selectedImages.forEach((image) => {
    if (image.type === "new") URL.revokeObjectURL(image.previewUrl);
  });
  selectedImages = (question.images || []).map((image) => ({
    type: "existing",
    id: image._id || image,
  }));
  document.getElementById("q-image").value = "";
  renderImagePreviews();
  const questionDialog = document.getElementById("question-dialog");
  const questionFormTitle = document.getElementById("question-form-title");
  const questionFormError = document.getElementById("question-form-error");
  const qQuestionBank = document.getElementById("q-question-bank");
  questionFormTitle.textContent = "Edit Question";
  questionFormError.textContent = "";
  qType.value = question.type;
  qType.disabled = true;
  document.getElementById("q-text").value = question.question;
  document.getElementById("q-options").value = (question.options || []).join(
    "\n",
  );
  document.getElementById("q-correct-index").value =
    question.correctIndex ?? "";
  document.getElementById("q-correct-indexes").value = (
    question.correctIndexes || []
  ).join(",");
  document.getElementById("q-correct-boolean").value = String(
    question.correctAnswer ?? "true",
  );
  document.getElementById("q-correct-text").value =
    question.type === "short-answer" ? question.correctAnswer || "" : "";
  document.getElementById("q-case-sensitive").checked = Boolean(
    question.caseSensitive,
  );
  qQuestionBank.value = question.questionBank || "";
  updateTypeFields();
  questionDialog.showModal();
}
export function buildQuestionPayload() {
  const type = document.getElementById("q-type").value;
  const payload = {
    type,
    question: document.getElementById("q-text").value,
    questionBank: document.getElementById("q-question-bank").value || null,
  };
  if (type === "multiple-choice" || type === "multi-select") {
    payload.options = document
      .getElementById("q-options")
      .value.split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (type === "multiple-choice") {
    payload.correctIndex = Number(
      document.getElementById("q-correct-index").value,
    );
  }
  if (type === "multi-select") {
    payload.correctIndexes = document
      .getElementById("q-correct-indexes")
      .value.split(",")
      .map((s) => s.trim())
      .filter((s) => s.length)
      .map(Number);
  }
  if (type === "true-false") {
    payload.correctAnswer =
      document.getElementById("q-correct-boolean").value === "true";
  }
  if (type === "short-answer") {
    payload.correctAnswer = document.getElementById("q-correct-text").value;
    payload.caseSensitive = document.getElementById("q-case-sensitive").checked;
  }
  return payload;
}
export function getEditingQuestionId() {
  return editingQuestionId;
}
