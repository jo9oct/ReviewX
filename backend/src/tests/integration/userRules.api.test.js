import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";

import app from "../../app.js";
import { config } from "../../config/env.js";
import { Subscription } from "../../database/models/subscription.model.js";
import { User } from "../../database/models/user.model.js";
import { UserRule } from "../../database/models/userRule.model.js";

async function startTestServer() {
  return new Promise((resolve) => {
    const server = app.listen(0, () => resolve(server));
  });
}

function createToken(userId, role) {
  return jwt.sign({ userId: userId.toString(), role }, config.jwtSecret, {
    expiresIn: "1h",
  });
}

test("personal rules are private and require an active Pro or Enterprise subscription", async (t) => {
  let server;
  let owner;
  let otherUser;
  let freeUser;

  t.before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.mongoUri);
    }

    server = await startTestServer();
    owner = await User.create({
      name: "Personal Rules Owner",
      passwordHash: "dummyHash123",
      email: `personal-rules-owner-${Date.now()}@test.com`,
      role: "member",
    });
    otherUser = await User.create({
      name: "Personal Rules Other",
      passwordHash: "dummyHash123",
      email: `personal-rules-other-${Date.now()}@test.com`,
      role: "member",
    });
    freeUser = await User.create({
      name: "Personal Rules Free",
      passwordHash: "dummyHash123",
      email: `personal-rules-free-${Date.now()}@test.com`,
      role: "member",
    });

    await Subscription.insertMany([
      { userId: owner._id, plan: "pro", status: "active" },
      { userId: otherUser._id, plan: "enterprise", status: "active" },
    ]);
  });

  t.after(async () => {
    const ownerIds = [owner?._id, otherUser?._id, freeUser?._id].filter(Boolean);
    if (ownerIds.length) {
      await UserRule.deleteMany({ ownerId: { $in: ownerIds } });
      await Subscription.deleteMany({ userId: { $in: ownerIds } });
      await User.deleteMany({ _id: { $in: ownerIds } });
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  const baseUrl = () => `http://127.0.0.1:${server.address().port}/api/v1/user-rules`;

  await t.test("Pro user can create personal rules and other users cannot access them", async () => {
    const createResponse = await fetch(baseUrl(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${createToken(owner._id, owner.role)}`,
      },
      body: JSON.stringify({
        name: "No console output",
        category: "quality",
        description: "Avoid console output in production code.",
        ruleText: "console.log",
        severity: "low",
      }),
    });

    assert.equal(createResponse.status, 201);
    const created = (await createResponse.json()).data;
    assert.equal(created.ownerId, owner._id.toString());

    const ownRules = await fetch(baseUrl(), {
      headers: { Authorization: `Bearer ${createToken(owner._id, owner.role)}` },
    });
    assert.equal(ownRules.status, 200);
    assert.equal((await ownRules.json()).data.length, 1);

    const otherRules = await fetch(baseUrl(), {
      headers: { Authorization: `Bearer ${createToken(otherUser._id, otherUser.role)}` },
    });
    assert.equal(otherRules.status, 200);
    assert.equal((await otherRules.json()).data.length, 0);

    const crossUserUpdate = await fetch(`${baseUrl()}/${created._id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${createToken(otherUser._id, otherUser.role)}`,
      },
      body: JSON.stringify({ name: "Changed by another user" }),
    });
    assert.equal(crossUserUpdate.status, 404);
  });

  await t.test("free user cannot list personal rules", async () => {
    const response = await fetch(baseUrl(), {
      headers: { Authorization: `Bearer ${createToken(freeUser._id, freeUser.role)}` },
    });
    assert.equal(response.status, 403);
  });
});
