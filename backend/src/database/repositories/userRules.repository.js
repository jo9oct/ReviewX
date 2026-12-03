import { UserRule } from "../models/userRule.model.js";

export async function findRules({ ownerId, category, enabled }) {
  const query = { ownerId };

  if (category) query.category = category;
  if (typeof enabled === "boolean") query.enabled = enabled;

  return UserRule.find(query).sort({ createdAt: -1 }).lean().exec();
}

export async function findById(id) {
  return UserRule.findById(id).lean().exec();
}

export async function createRule(data) {
  const rule = new UserRule(data);
  const saved = await rule.save();
  return saved.toObject();
}

export async function updateRule(id, updates) {
  return UserRule.findByIdAndUpdate(
    id,
    { $set: updates },
    { new: true, runValidators: true },
  )
    .lean()
    .exec();
}

export async function deleteRule(id) {
  return UserRule.findByIdAndDelete(id).lean().exec();
}
