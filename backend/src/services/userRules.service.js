import mongoose from "mongoose";

import { getTierPolicy } from "../access/subscription.service.js";
import * as subscriptionService from "./subscription.service.js";
import * as subscriptionRepo from "../database/repositories/subscription.repositories.js";
import * as userRulesRepo from "../database/repositories/userRules.repository.js";
import { ApiError } from "../utils/ApiError.js";

function hasActiveRulesAccess(subscription) {
  if (
    !subscription ||
    subscription.status !== "active"
  ) {
    return false;
  }

  const isNotExpired =
    !subscription.expiresAt || new Date(subscription.expiresAt).getTime() > Date.now();
  return isNotExpired && getTierPolicy(subscription.plan).personalRules === true;
}

async function requireRulesAccess(user) {
  const ownerId = user?._id || user?.id;
  if (!ownerId || !mongoose.Types.ObjectId.isValid(ownerId)) {
    throw ApiError.unauthorized("A valid signed-in user is required.");
  }

  const subscription = await subscriptionService.getSubscription(ownerId);
  if (!hasActiveRulesAccess(subscription)) {
    throw ApiError.forbidden("Personal Rules Engine requires an active Pro or Enterprise plan.");
  }

  return ownerId.toString();
}

async function findOwnedRule(ownerId, id) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.notFound("Personal rule not found.");
  }

  const rule = await userRulesRepo.findById(id);
  if (!rule || rule.ownerId.toString() !== ownerId) {
    throw ApiError.notFound("Personal rule not found.");
  }

  return rule;
}

export async function getUserRules(user, query = {}) {
  const ownerId = await requireRulesAccess(user);
  const filter = { ownerId };

  if (query.category && query.category !== "all") {
    filter.category = query.category;
  }
  if (query.enabled === "true" || query.enabled === true) {
    filter.enabled = true;
  } else if (query.enabled === "false" || query.enabled === false) {
    filter.enabled = false;
  }

  return userRulesRepo.findRules(filter);
}

export async function createUserRule(user, data) {
  const ownerId = await requireRulesAccess(user);
  return userRulesRepo.createRule({
    ownerId,
    createdBy: ownerId,
    name: data.name,
    category: data.category,
    description: data.description,
    ruleText: data.ruleText,
    severity: data.severity,
    enabled: typeof data.enabled === "boolean" ? data.enabled : true,
  });
}

export async function updateUserRule(user, id, data) {
  const ownerId = await requireRulesAccess(user);
  await findOwnedRule(ownerId, id);

  const updates = {};
  for (const field of ["name", "category", "description", "ruleText", "severity", "enabled"]) {
    if (data[field] !== undefined) updates[field] = data[field];
  }

  return userRulesRepo.updateRule(id, updates);
}

export async function toggleUserRule(user, id) {
  const ownerId = await requireRulesAccess(user);
  const rule = await findOwnedRule(ownerId, id);
  return userRulesRepo.updateRule(id, { enabled: !rule.enabled });
}

export async function deleteUserRule(user, id) {
  const ownerId = await requireRulesAccess(user);
  await findOwnedRule(ownerId, id);
  await userRulesRepo.deleteRule(id);
  return { id, deleted: true };
}

export async function getEnabledUserRulesForReview(ownerId) {
  if (!ownerId || !mongoose.Types.ObjectId.isValid(ownerId)) return [];

  const subscription = await subscriptionRepo.findByUserId(ownerId);
  if (!hasActiveRulesAccess(subscription)) return [];

  return userRulesRepo.findRules({
    ownerId: ownerId.toString(),
    enabled: true,
  });
}
