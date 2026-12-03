import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";

import app from "../../app.js";
import { config } from "../../config/env.js";
import Finding from "../../database/models/finding.model.js";
import Review from "../../database/models/review.model.js";
import { User } from "../../database/models/user.model.js";

async function startTestServer() {
  return new Promise((resolve) => {
    const server = app.listen(0, () => resolve(server));
  });
}

function createToken(userId, role) {
  return jwt.sign(
    { userId: userId.toString(), role },
    config.jwtSecret,
    { expiresIn: "1h" },
  );
}

test("finding search returns matching findings only from the authenticated user's reviews", async (t) => {
  let server;
  let owner;
  let otherUser;
  let ownerReview;
  let otherReview;

  t.before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.mongoUri);
    }

    server = await startTestServer();
    owner = await User.create({
      name: "Finding Search Owner",
      passwordHash: "dummyHash123",
      email: `finding-search-owner-${Date.now()}@test.com`,
      role: "member",
    });
    otherUser = await User.create({
      name: "Finding Search Other User",
      passwordHash: "dummyHash123",
      email: `finding-search-other-${Date.now()}@test.com`,
      role: "member",
    });

    ownerReview = await Review.create({
      ownerId: owner._id.toString(),
      status: "completed",
      fileName: "owner-review.js",
    });
    otherReview = await Review.create({
      ownerId: otherUser._id.toString(),
      status: "completed",
      fileName: "other-review.js",
    });

    const findings = [ownerReview, otherReview].map((review) => ({
      reviewId: review._id,
      category: "security",
      ruleId: "hardcoded-credential",
      title: "Credential is hardcoded [test]",
      description: "A credential is embedded directly in source.",
      severity: "high",
      confidence: "high",
      filePath: "src/config.js",
      lineStart: 12,
    }));
    await Finding.insertMany(findings);
  });

  t.after(async () => {
    const reviewIds = [ownerReview?._id, otherReview?._id].filter(Boolean);
    if (reviewIds.length) {
      await Finding.deleteMany({ reviewId: { $in: reviewIds } });
      await Review.deleteMany({ _id: { $in: reviewIds } });
    }
    if (owner) await User.deleteOne({ _id: owner._id });
    if (otherUser) await User.deleteOne({ _id: otherUser._id });
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  const baseUrl = () => `http://127.0.0.1:${server.address().port}/api/v1/reviews/findings/search`;

  await t.test("matches literal search text and excludes another user's finding", async () => {
    const query = new URLSearchParams({ q: "hardcoded [" });
    const response = await fetch(`${baseUrl()}?${query}`, {
      headers: { Authorization: `Bearer ${createToken(owner._id, owner.role)}` },
    });

    assert.equal(response.status, 200, await response.clone().text());
    const body = await response.json();
    assert.equal(body.success, true);
    assert.equal(body.data.total, 1);
    assert.equal(body.data.results.length, 1);
    assert.equal(body.data.results[0].reviewId, ownerReview._id.toString());
    assert.equal(body.data.results[0].reviewName, "owner-review.js");
  });

  await t.test("rejects search text shorter than two characters", async () => {
    const query = new URLSearchParams({ q: "a" });
    const response = await fetch(`${baseUrl()}?${query}`, {
      headers: { Authorization: `Bearer ${createToken(owner._id, owner.role)}` },
    });

    assert.equal(response.status, 400);
  });
});
