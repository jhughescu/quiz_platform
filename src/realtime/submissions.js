const Deployment = require("../models/Deployment");
const { getIO } = require("./index");

async function broadcastSubmissionChange(submission, changeType) {
  try {
    const deployment = await Deployment.findById(
      submission.deploymentId,
    ).select("createdBy");
    if (!deployment) {
      return;
    }
    const payload = {
      submissionId: String(submission._id),
      deploymentId: String(submission.deploymentId),
      status: submission.status,
      changeType,
    };
    const io = getIO();
    io.to(`admin:${deployment.createdBy}`).emit(
      "submission-changed",
      payload,
    );
    io.to("superusers").emit("submission-changed", payload);
  } catch (err) {
    console.error("Submission event broadcast failed:", err.message);
  }
}

module.exports = {
  broadcastSubmissionChange,
};