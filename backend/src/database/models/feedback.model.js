import mongoose from "mongoose";

const feedbackSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    userName: {
      type: String,
      trim: true,
      default: "",
      maxlength: 80,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
      maxlength: 254,
    },
    category: {
      type: String,
      enum: ["general", "bug", "feature"],
      required: true,
    },
    message: {
      type: String,
      trim: true,
      required: true,
      minlength: 5,
      maxlength: 5000,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

feedbackSchema.index({ createdAt: -1 });

export const Feedback =
  mongoose.models.Feedback || mongoose.model("Feedback", feedbackSchema);
export default Feedback;
