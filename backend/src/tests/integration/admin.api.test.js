import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";

import app from "../../app.js";
import { config } from "../../config/env.js";
import { User } from "../../database/models/user.model.js";
import { Review } from "../../database/models/review.model.js";
import { Feedback } from "../../database/models/feedback.model.js";
import { Payment } from "../../database/models/payment.model.js";

async function startTestServer() {
  return new Promise((resolve) => {
    const server = app.listen(0, () => resolve(server));
  });
}

function createToken(userId, role) {
  return jwt.sign(
    { userId: userId.toString(), role },
    config.jwtSecret,
    { expiresIn: "1h" }
  );
}

test("Admin API Integration Tests", async (t) => {
  let server;
  let baseUrl;

  let platformAdminUser;
  let memberUser;
  let targetUser;
  let companyReview;

  let adminToken;
  let memberToken;

  t.before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.mongoUri);
    }

    server = await startTestServer();
    baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/admin`;

    platformAdminUser = await User.create({
      name: "Super Admin",
      passwordHash: "dummyHash123",
      email: `admin_${Date.now()}@test.com`,
      role: "platform_admin",
    });
    adminToken = createToken(platformAdminUser._id, platformAdminUser.role);

    memberUser = await User.create({
      name: "Regular Dev",
      passwordHash: "dummyHash123",
      email: `member_${Date.now()}@test.com`,
      role: "member",
    });
    memberToken = createToken(memberUser._id, memberUser.role);

    targetUser = await User.create({
      name: "Target User",
      passwordHash: "dummyHash123",
      email: `target_${Date.now()}@test.com`,
      role: "member",
      company: new mongoose.Types.ObjectId(),
    });
    companyReview = await Review.create({
      ownerId: targetUser._id.toString(),
      company: targetUser.company,
      fileName: "company-review.js",
      status: "completed",
    });
  });

  t.after(async () => {
    if (companyReview) await Review.deleteOne({ _id: companyReview._id });
    if (platformAdminUser) await User.deleteOne({ _id: platformAdminUser._id });
    if (memberUser) await User.deleteOne({ _id: memberUser._id });
    if (targetUser) await User.deleteOne({ _id: targetUser._id });

    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  await t.test("GET /api/admin/stats - returns live KPIs and events for platform_admin", async () => {
    const res = await fetch(`${baseUrl}/stats`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.ok(body.data.kpis);
    assert.ok(typeof body.data.kpis.totalUsers === "number");
    assert.ok(typeof body.data.kpis.totalReviews === "number");
    assert.ok(Array.isArray(body.data.systemEvents));
    assert.ok(Array.isArray(body.data.activityTrend));
    assert.equal(body.data.activityTrend.length, 6);
    assert.ok(Array.isArray(body.data.topTenants));
    const company = body.data.topTenants.find(
      (item) => item.id === targetUser.company.toString(),
    );
    assert.ok(company);
    assert.equal(company.members, 1);
    assert.equal(company.reviews, 1);
  });

  await t.test("GET /api/admin/activity - returns recent system events", async () => {
    const res = await fetch(`${baseUrl}/activity`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.ok(Array.isArray(body.data.events));
    assert.ok(
      body.data.events.some((event) => event.text.includes(companyReview.fileName)),
    );
    assert.ok(body.data.events.some((event) => event.text.includes(targetUser.email)));
  });

  await t.test("GET /api/admin/companies - returns platform tenant companies", async () => {
    const res = await fetch(`${baseUrl}/companies`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.ok(Array.isArray(body.data.companies));
    const company = body.data.companies.find(
      (item) => item.id === targetUser.company.toString(),
    );
    assert.ok(company);
    assert.equal(company.members, 1);
    assert.equal(company.reviewsCount, 1);
  });

  await t.test("GET /api/admin/users - returns real users list", async () => {
    const res = await fetch(`${baseUrl}/users`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.ok(Array.isArray(body.data.users));
    assert.ok(body.data.total >= 3);
    assert.ok(body.data.users.some((u) => u.email === platformAdminUser.email));
  });

  await t.test("GET /api/admin/feedback - returns submitted feedback for platform_admin", async () => {
    const feedback = await Feedback.create({
      userId: memberUser._id,
      userName: memberUser.name,
      email: memberUser.email,
      category: "feature",
      message: "Please add support for another language.",
    });

    try {
      const res = await fetch(`${baseUrl}/feedback`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });

      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.success, true);
      assert.ok(Array.isArray(body.data.feedback));
      const listedFeedback = body.data.feedback.find((item) => item.id === feedback._id.toString());
      assert.ok(listedFeedback);
      assert.equal(listedFeedback.userName, memberUser.name);
      assert.equal(listedFeedback.email, memberUser.email);
      assert.equal(listedFeedback.message, "Please add support for another language.");
    } finally {
      await Feedback.deleteOne({ _id: feedback._id });
    }
  });

  await t.test("GET /api/admin/payments - returns user payment records for platform_admin", async () => {
    const payment = await Payment.create({
      userId: memberUser._id,
      plan: "pro",
      amount: 500,
      currency: "ETB",
      txRef: `test-payment-${Date.now()}`,
      status: "paid",
      verifiedAt: new Date(),
    });

    try {
      const res = await fetch(`${baseUrl}/payments?page=1&limit=25`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });

      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.success, true);
      assert.ok(Array.isArray(body.data.payments));
      const listedPayment = body.data.payments.find((item) => item.id === payment._id.toString());
      assert.ok(listedPayment);
      assert.equal(listedPayment.customerName, memberUser.name);
      assert.equal(listedPayment.customerEmail, memberUser.email);
      assert.equal(listedPayment.status, "paid");
      assert.ok(body.data.total >= 1);
      assert.ok(body.data.totalPages >= 1);
    } finally {
      await Payment.deleteOne({ _id: payment._id });
    }
  });

  await t.test("PATCH /api/admin/users/:id/role - updates user role", async () => {
    const res = await fetch(`${baseUrl}/users/${targetUser._id}/role`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ role: "company_admin" }),
    });

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.role, "company_admin");
  });

  await t.test("PATCH /api/admin/users/:id/status - toggles user active status", async () => {
    const res = await fetch(`${baseUrl}/users/${targetUser._id}/status`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.isActive, false);
  });

  await t.test("Access control: member role is forbidden (403)", async () => {
    const resStats = await fetch(`${baseUrl}/stats`, {
      headers: { Authorization: `Bearer ${memberToken}` },
    });
    assert.equal(resStats.status, 403);

    const resUsers = await fetch(`${baseUrl}/users`, {
      headers: { Authorization: `Bearer ${memberToken}` },
    });
    assert.equal(resUsers.status, 403);

    const resFeedback = await fetch(`${baseUrl}/feedback`, {
      headers: { Authorization: `Bearer ${memberToken}` },
    });
    assert.equal(resFeedback.status, 403);

    const resPayments = await fetch(`${baseUrl}/payments`, {
      headers: { Authorization: `Bearer ${memberToken}` },
    });
    assert.equal(resPayments.status, 403);
  });
});
