const mongoose = require("mongoose");

const questionBankSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      set: (value) => value.replace(/\s+/g, " "),
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true },
);
questionBankSchema.index(
  { createdBy: 1, name: 1 },
  {
    unique: true,
    collation: { locale: 'en', strength: 2 }
  }
);

module.exports = mongoose.model("QuestionBank", questionBankSchema);
