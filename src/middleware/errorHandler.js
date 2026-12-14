function errorHandler(err, req, res, next) {
  console.error(err);
  if (
    err.message ===
    "A one-at-a-time deployment must contain at least two questions"
  ) {
    return res.status(400).json({ error: err.message });
  }
  if (
    err.message === "Question already submitted" ||
    err.message === "Submission is no longer in progress" ||
    err.message === "Deployment references an invalid template" ||
    err.message === "Deployment references an invalid presentation"
  ) {
    return res.status(409).json({ error: err.message });
  }
  if (err.code === 11000 && err.keyPattern?.name) {
    return res.status(409).json({
      error: "You already have a question bank with that name",
    });
  }
  res.status(500).json({ error: "Internal server error" });
}
module.exports = errorHandler;
