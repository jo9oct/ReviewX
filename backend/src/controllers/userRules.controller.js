import * as userRulesService from "../services/userRules.service.js";

export async function listRules(req, res, next) {
  try {
    const rules = await userRulesService.getUserRules(req.user, req.query);
    return res.status(200).json({ success: true, data: rules });
  } catch (error) {
    return next(error);
  }
}

export async function createRule(req, res, next) {
  try {
    const rule = await userRulesService.createUserRule(req.user, req.body);
    return res.status(201).json({ success: true, data: rule });
  } catch (error) {
    return next(error);
  }
}

export async function updateRule(req, res, next) {
  try {
    const rule = await userRulesService.updateUserRule(req.user, req.params.id, req.body);
    return res.status(200).json({ success: true, data: rule });
  } catch (error) {
    return next(error);
  }
}

export async function toggleRule(req, res, next) {
  try {
    const rule = await userRulesService.toggleUserRule(req.user, req.params.id);
    return res.status(200).json({ success: true, data: rule });
  } catch (error) {
    return next(error);
  }
}

export async function deleteRule(req, res, next) {
  try {
    const result = await userRulesService.deleteUserRule(req.user, req.params.id);
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    return next(error);
  }
}
