import { Router } from "express";
import { authenticate } from "../middleware/authenticate.js";
import { validate } from "../middleware/validate.js";
import {
  createCompanyRuleSchema,
  updateCompanyRuleSchema,
} from "../validators/companyRules.validators.js";
import * as userRulesCtrl from "../controllers/userRules.controller.js";

const router = Router();

router.use(authenticate);

router.get("/", userRulesCtrl.listRules);
router.post("/", validate(createCompanyRuleSchema), userRulesCtrl.createRule);
router.put("/:id", validate(updateCompanyRuleSchema), userRulesCtrl.updateRule);
router.patch("/:id/toggle", userRulesCtrl.toggleRule);
router.delete("/:id", userRulesCtrl.deleteRule);

export default router;
