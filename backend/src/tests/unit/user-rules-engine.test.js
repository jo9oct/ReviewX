import test from "node:test";
import assert from "node:assert/strict";

import { reviewEngine } from "../../engine/reviewEngine.js";

test("review engine applies enabled personal rules as literal source-text matches", async () => {
  const result = await reviewEngine.run({
    source: {
      type: "paste",
      files: [
        {
          path: "src/app.js",
          content: "const output = console.log('ready');",
        },
      ],
    },
    personalRules: [
      {
        _id: "personal-rule-1",
        name: "Disallow console output",
        category: "quality",
        description: "Use the application logger instead.",
        ruleText: "console.log",
        severity: "medium",
        enabled: true,
      },
      {
        _id: "personal-rule-2",
        name: "Disabled rule",
        category: "quality",
        description: "This rule should not run.",
        ruleText: "console.log",
        severity: "low",
        enabled: false,
      },
    ],
  });

  assert.equal(result.findings.filter((finding) => finding.ruleId === "personal.personal-rule-1").length, 1);
  assert.equal(result.findings.some((finding) => finding.ruleId === "personal.personal-rule-2"), false);
});
