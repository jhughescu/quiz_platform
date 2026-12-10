
export function showNotification(message, type = "info", options = {}) {
  const container = document.getElementById("notifications");

  if (!container) {
    console.warn("Notification container not found");
    return () => {};
  }

  const { duration = 5000 } = options;

  const notification = document.createElement("div");
  notification.className = `notification notification-${type}`;
  notification.setAttribute("role", type === "error" ? "alert" : "status");

  const messageElement = document.createElement("span");
  messageElement.textContent = message;

  const dismissButton = document.createElement("button");
  dismissButton.type = "button";
  dismissButton.className = "notification-dismiss";
  dismissButton.textContent = "×";
  dismissButton.setAttribute("aria-label", "Dismiss notification");

  dismissButton.addEventListener("click", () => {
    notification.remove();
  });

  notification.append(messageElement, dismissButton);
  container.appendChild(notification);

  if (duration > 0) {
    setTimeout(() => {
      notification.remove();
    }, duration);
  }
  return () => notification.remove();
}
