import { apiFetch } from "./api.js";
import { renderTemplate } from "../../js/template.js";
import { resetAdminTimeout } from "./session.js";
import { socket } from "../../js/realtime.js";

const deploymentConnectionCounts = new Map();
socket.on("deployment-connection-count", ({ deploymentId, count }) => {
  deploymentConnectionCounts.set(deploymentId, count);
  document
    .querySelectorAll(".deployment-connection-count")
    .forEach((element) => {
      if (element.dataset.deploymentId === deploymentId) {
        element.textContent = count;
      }
    });
});
socket.on("connect", () => {
  if (document.getElementById("deployments-container")) {
    console.log("Connected to server, requesting deployment connection counts");
    socket.emit("get-deployment-connection-counts");
  }
});
async function renderSelectPlaceholder(label) {
  return renderTemplate("/admin/templates/select-placeholder.hbs", { label });
}

export function initDeployments({ renderDeploymentQuestionBanks }) {
  const fuzzyMatchingCheckbox = document.getElementById(
    "deployment-fuzzy-matching",
  );
  const fuzzyThresholdField = document.getElementById(
    "deployment-fuzzy-threshold-field",
  );
  fuzzyMatchingCheckbox.addEventListener("change", () => {
    fuzzyThresholdField.hidden = !fuzzyMatchingCheckbox.checked;
  });
  document
    .getElementById("new-deployment-btn")
    .addEventListener("click", async () => {
      document.getElementById("deployment-form").reset();
      document.getElementById("deployment-form-error").textContent = "";
      fuzzyThresholdField.hidden = !fuzzyMatchingCheckbox.checked;
      await renderDeploymentQuestionBanks();
      await loadTemplates();
      await loadPresentations();
      document.getElementById("deployment-dialog").showModal();
    });
  document
    .getElementById("deployment-template")
    .addEventListener("change", async () => {
      const templateSelect = document.getElementById("deployment-template");
      const versionSelect = document.getElementById(
        "deployment-template-version",
      );
      // templateSelect.innerHTML = await renderSelectPlaceholder("template");
      versionSelect.innerHTML = await renderSelectPlaceholder("version");

      const selectedOption = templateSelect.selectedOptions[0];
      if (!selectedOption || !selectedOption.dataset.version) return;
      const option = document.createElement("option");
      option.value = selectedOption.dataset.version;
      option.textContent = selectedOption.dataset.version;
      versionSelect.appendChild(option);
      versionSelect.value = selectedOption.dataset.version;
    });
  document
    .getElementById("deployment-cancel-btn")
    .addEventListener("click", () => {
      document.getElementById("deployment-dialog").close();
    });
  document
    .getElementById("deployment-details-close-btn")
    .addEventListener("click", () => {
      document.getElementById("deployment-details-dialog").close();
    });
  document
    .getElementById("deployment-form")
    .addEventListener("submit", async (e) => {
      e.preventDefault();
      const errorElement = document.getElementById("deployment-form-error");
      errorElement.textContent = "";

      const payload = {
        name: document.getElementById("deployment-name").value.trim(),
        language: document.getElementById("deployment-language").value,
        questionBankId: document.getElementById("deployment-question-bank")
          .value,
        template: {
          id: document.getElementById("deployment-template").value.trim(),
          version: document
            .getElementById("deployment-template-version")
            .value.trim(),
        },
        presentation: {
          id: document.getElementById("deployment-presentation").value.trim(),
          version: "1.0",
        },
        randomiseOptions: document.getElementById(
          "deployment-randomise-options",
        ).checked,
        randomiseQuestions: document.getElementById(
          "deployment-randomise-questions",
        ).checked,
        fuzzyMatching: document.getElementById("deployment-fuzzy-matching")
          .checked,
        fuzzyThreshold: Number(
          document.getElementById("deployment-fuzzy-threshold").value,
        ),
      };

      try {
        const response = await apiFetch(
          "/api/admin/deployments",
          {
            method: "POST",
            body: JSON.stringify(payload),
          },
          true,
        );
        const data = await response.json();
        if (!response.ok) {
          throw new Error(
            data.details
              ? data.details.join("; ")
              : data.error || "Failed to create deployment",
          );
        }
        document.getElementById("deployment-dialog").close();
        resetAdminTimeout();
        loadDeployments();
      } catch (err) {
        errorElement.textContent = err.message;
      }
    });
}
export async function loadDeployments(userActivity = false) {
  const container = document.getElementById("deployments-container");
  if (!container) return;
  container.textContent = "Loading deployments...";
  if (socket.connected) {
    socket.emit("get-deployment-connection-counts");
  }
  try {
    const response = await apiFetch("/api/admin/deployments", {}, userActivity);
    const deployments = await response.json();
    if (!deployments.length) {
      container.textContent = "No deployments found.";
      return;
    }
    container.innerHTML = "";
    for (const deployment of deployments) {
      const html = await renderTemplate(
        "/admin/templates/deployment-item.hbs",
        {
          ...deployment,
          created: new Date(deployment.createdAt).toLocaleString(),
          connectionCount:
            deploymentConnectionCounts.get(String(deployment._id)) || 0,
          url: `${window.location.origin}/quiz/?id=${deployment._id}`,
        },
      );
      const item = document.createRange().createContextualFragment(html);
      item
        .querySelector(".deployment-view-btn")
        .addEventListener("click", async () => {
          viewDeployment(deployment._id);
        });
      item
        .querySelector(".deployment-status-btn")
        .addEventListener("click", async () => {
          const newStatus =
            deployment.status === "active" ? "closed" : "active";
          const action = newStatus === "closed" ? "deactivate" : "activate";
          if (
            !confirm(
              `Are you sure you wish to ${action} deployment "${deployment.name}"?`,
            )
          )
            return;
          try {
            const response = await apiFetch(
              `/api/admin/deployments/${deployment._id}/status`,
              {
                method: "PATCH",
                body: JSON.stringify({ status: newStatus }),
              },
              true,
            );
            if (!response.ok) {
              const data = await response.json();
              throw new Error(
                data.error || "Failed to update deployment status",
              );
            }
            resetAdminTimeout();
            await loadDeployments();
          } catch (err) {
            console.error("Deployment status update failed:", err);
            alert(err.message || "Failed to update deployment status");
          }
        });
      item
        .querySelector(".deployment-delete-btn")
        .addEventListener("click", async () => {
          if (
            !confirm(
              `Are you sure you wish to delete deployment "${deployment.name}"?`,
            )
          )
            return;
          try {
            const response = await apiFetch(
              `/api/admin/deployments/${deployment._id}`,
              { method: "DELETE" },
              true,
            );
            if (!response.ok) {
              const data = await response.json();
              throw new Error(data.error || "Failed to delete deployment");
            }
            resetAdminTimeout();
            await loadDeployments();
          } catch (err) {
            console.error("Deployment deletion failed:", err);
            alert(err.message || "Failed to delete deployment");
          }
        });
      container.appendChild(item);
    }
  } catch (err) {
    console.error("Failed to load deployments:", err);
    container.textContent = "Failed to load deployments.";
  }
}
export async function viewDeployment(deploymentId) {
  const dialog = document.getElementById("deployment-details-dialog");
  const nameElement = document.getElementById("deployment-details-name");
  const contentElement = document.getElementById("deployment-details-content");
  nameElement.textContent = "";
  dialog.showModal();
  try {
    contentElement.innerHTML = await renderTemplate(
      "/admin/templates/deployment-loading.hbs",
    );
    const response = await apiFetch(`/api/admin/deployments/${deploymentId}`);
    if (!response.ok) {
      const result = await response.json();
      throw new Error(result.error || "Failed to load deployment");
    }
    const deployment = await response.json();
    nameElement.textContent = deployment.name;
    contentElement.innerHTML = await renderTemplate(
      "/admin/templates/deployment-details.hbs",
      {
        ...deployment,
        created: new Date(deployment.createdAt).toLocaleString(),
      },
    );
  } catch (err) {
    console.error("Failed to load deployment details:", err);
    contentElement.innerHTML = await renderTemplate(
      "/admin/templates/deployment-error.hbs",
    );
  }
}
export async function loadTemplates() {
  const response = await apiFetch("/api/admin/templates");
  if (!response.ok) {
    throw new Error("Failed to load templates");
  }
  const templates = await response.json();
  const templateSelect = document.getElementById("deployment-template");
  const versionSelect = document.getElementById("deployment-template-version");

  templateSelect.innerHTML = await renderSelectPlaceholder("template");
  versionSelect.innerHTML = await renderSelectPlaceholder("version");
  templates.forEach((template) => {
    const option = document.createElement("option");
    option.value = template.id;
    option.textContent = template.name;
    option.dataset.version = template.version;
    templateSelect.appendChild(option);
  });
  templateSelect.value = "default";
  templateSelect.dispatchEvent(new Event("change"));
}
export async function loadPresentations() {
  const response = await apiFetch("/api/admin/presentations");
  if (!response.ok) {
    throw new Error("Failed to load presentations");
  }
  const presentations = await response.json();
  const select = document.getElementById("deployment-presentation");
  select.innerHTML = await renderSelectPlaceholder("presentation");
  presentations.forEach((presentation) => {
    const option = document.createElement("option");
    option.value = presentation.id;
    option.textContent = presentation.name;
    select.appendChild(option);
  });
  select.value = "default";
}
