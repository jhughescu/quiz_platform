const socketIoScript = document.createElement("script");
socketIoScript.src = "/socket.io/socket.io.js";

await new Promise((resolve, reject) => {
  socketIoScript.onload = resolve;
  socketIoScript.onerror = reject;
  document.head.appendChild(socketIoScript);
});

const socket = window.io({
  autoConnect: false,
});

socket.on("connect", () => {
  console.log("Real-time connection established:", socket.id);
});

socket.on("disconnect", () => {
  console.log("Real-time connection disconnected");
});
export function setSocketToken(token) {
  socket.auth = token ? { token } : {};
  if (socket.connected) {
    socket.disconnect();
  }
  socket.connect();
}
export { socket };