import mongoose from "mongoose";

const { Schema } = mongoose;

const userRuleSchema = new Schema(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    category: {
      type: String,
      enum: ["security", "bug", "quality", "performance", "custom"],
      default: "custom",
      required: true,
      index: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 5000,
    },
    ruleText: {
      type: String,
      required: true,
      trim: true,
      maxlength: 10000,
    },
    severity: {
      type: String,
      enum: ["critical", "high", "medium", "low"],
      default: "medium",
      required: true,
    },
    enabled: {
      type: Boolean,
      default: true,
      index: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    timestamps: true,
    strict: true,
    versionKey: false,
  },
);

userRuleSchema.index({ ownerId: 1, createdAt: -1 });
userRuleSchema.index({ ownerId: 1, enabled: 1 });

export const UserRule =
  mongoose.models.UserRule || mongoose.model("UserRule", userRuleSchema);
