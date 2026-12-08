import { apiFetch } from "./api.js";
import { resetAdminTimeout, getMaxImagesPerQuestion } from "./session.js";
import { renderTemplate } from "../../js/template.js";

let editingQuestionId = null;
let qType = document.getElementById("q-type");
let selectedImages = [];
let advancedOptions = [];
let advancedOptionsEnabled = false;
let activeOptionImageIndex = null;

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
  document.getElementById("q-advanced-toggle").addEventListener("click", () => {
    if (!advancedOptionsEnabled) {
      if (advancedOptions.length === 0) {
        syncSimpleOptionsToAdvanced();
      }
      renderAdvancedOptions();
      setAdvancedOptionsEnabled(true);
      return;
    }
    if (advancedOptions.some((option) => option.image)) {
      if (
        !confirm(
          "Switching to simple options will remove option images. Continue?",
        )
      ) {
        return;
      }
    }
    syncAdvancedOptionsToSimple();
    setAdvancedOptionsEnabled(false);
  });
  document.getElementById("q-add-option").addEventListener("click", () => {
    advancedOptions.push({ text: "", image: null });
    renderAdvancedOptions();
  });
  document
    .getElementById("q-advanced-option-list")
    .addEventListener("input", (e) => {
      const input = e.target.closest(".q-advanced-option-text");
      if (!input) return;
      advancedOptions[Number(input.dataset.optionIndex)].text = input.value;
    });
  document
    .getElementById("q-advanced-option-list")
    .addEventListener("click", (e) => {
      const imageRemoveButton = e.target.closest(
        ".q-advanced-option-image-remove",
      );
      if (imageRemoveButton) {
        const index = Number(imageRemoveButton.dataset.optionIndex);
        if (advancedOptions[index]) {
          advancedOptions[index].image = null;
          renderAdvancedOptions();
        }
        return;
      }
      const button = e.target.closest(".q-advanced-option-remove");
      if (!button) return;
      if (advancedOptions.length <= 2) {
        questionFormError.textContent =
          "A question must have at least two options.";
        return;
      }
      const index = Number(button.dataset.optionIndex);
      advancedOptions.splice(index, 1);
      const correctIndexInput = document.getElementById("q-correct-index");
      const correctIndex = correctIndexInput.value;
      if (correctIndex !== "") {
        const value = Number(correctIndex);
        correctIndexInput.value =
          value === index ? "" : value > index ? value - 1 : value;
      }
      const correctIndexesInput = document.getElementById("q-correct-indexes");
      correctIndexesInput.value = correctIndexesInput.value
        .split(",")
        .map((value) => Number(value.trim()))
        .filter((value) => Number.isInteger(value) && value !== index)
        .map((value) => (value > index ? value - 1 : value))
        .join(",");
      renderAdvancedOptions();
      questionFormError.textContent = "";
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
        item.addEventListener("click", (e) => {
          if (e.target.closest(".image-delete-btn")) return;
          const imageId = item.dataset.imageId;
          if (activeOptionImageIndex !== null) {
            const option = advancedOptions[activeOptionImageIndex];
            if (!option) return;
            option.image = imageId;
            activeOptionImageIndex = null;
            renderAdvancedOptions();
            imagePickerDialog.close();
            document.getElementById("question-form-error").textContent = "";
            return;
          }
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
    .getElementById("q-advanced-option-list")
    .addEventListener("click", (e) => {
      const button = e.target.closest(".q-advanced-option-image-btn");
      if (!button) return;
      activeOptionImageIndex = Number(button.dataset.optionIndex);
      openImagePicker();
    });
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
function renderAdvancedOptions() {
  const container = document.getElementById("q-advanced-option-list");
  container.replaceChildren();
  advancedOptions.forEach((option, index) => {
    const row = document.createElement("div");
    row.className = "q-advanced-option";
    const label = document.createElement("label");
    label.textContent = `Option ${index + 1}`;
    const input = document.createElement("input");
    input.type = "text";
    input.value = option.text;
    input.dataset.optionIndex = index;
    input.className = "q-advanced-option-text";
    const imageButton = document.createElement("button");
    imageButton.type = "button";
    imageButton.textContent = option.image ? "Change image" : "Choose image";
    imageButton.dataset.optionIndex = index;
    imageButton.className = "q-advanced-option-image-btn";
    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.textContent = "Remove option";
    removeButton.dataset.optionIndex = index;
    removeButton.className = "q-advanced-option-remove";
    label.appendChild(input);
    row.append(label, imageButton);
    if (option.image) {
      const preview = document.createElement("img");
      preview.src = `/api/images/${option.image}`;
      preview.alt = `Option ${index + 1} image`;
      preview.className = "q-advanced-option-image-preview";
      const removeImageButton = document.createElement("button");
      removeImageButton.type = "button";
      removeImageButton.textContent = "Remove image";
      removeImageButton.dataset.optionIndex = index;
      removeImageButton.className = "q-advanced-option-image-remove";
      row.append(preview, removeImageButton);
    }
    row.appendChild(removeButton);
    container.appendChild(row);
  });
}
function syncSimpleOptionsToAdvanced() {
  advancedOptions = document
    .getElementById("q-options")
    .value.split("\n")
    .map((text) => text.trim())
    .filter(Boolean)
    .map((text) => ({ text, image: null }));
  if (advancedOptions.length === 0) {
    advancedOptions = [
      { text: "", image: null },
      { text: "", image: null },
    ];
  }
}
function syncAdvancedOptionsToSimple() {
  document.getElementById("q-options").value = advancedOptions
    .map((option) => option.text)
    .join("\n");
}
function setAdvancedOptionsEnabled(enabled) {
  advancedOptionsEnabled = enabled;
  document.getElementById("q-simple-options").hidden = enabled;
  document.getElementById("q-advanced-options").hidden = !enabled;
  document.getElementById("q-advanced-toggle").textContent = enabled
    ? "Use simple options"
    : "Advanced options";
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
  advancedOptions = (question.options || []).map((option) => {
    if (typeof option === "string") {
      return { text: option, image: null };
    }
    return {
      text: option.text,
      image:
        typeof option.image === "object"
          ? option.image?._id || null
          : option.image || null,
    };
  });
  document.getElementById("q-options").value = advancedOptions
    .map((option) => option.text)
    .join("\n");
  const hasOptionImages = advancedOptions.some((option) => option.image);
  renderAdvancedOptions();
  setAdvancedOptionsEnabled(hasOptionImages);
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
    if (advancedOptionsEnabled) {
      payload.options = advancedOptions
        .map((option) => ({
          text: option.text.trim(),
          image: option.image || null,
        }))
        .filter((option) => option.text);
    } else {
      payload.options = document
        .getElementById("q-options")
        .value.split("\n")
        .map((text) => text.trim())
        .filter(Boolean)
        .map((text) => ({
          text,
          image: null,
        }));
    }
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
