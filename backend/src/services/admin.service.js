import { User } from "../database/models/user.model.js";
import { Review } from "../database/models/review.model.js";
import { Finding } from "../database/models/finding.model.js";
import { CompanyRule } from "../database/models/companyRule.model.js";
import { Feedback } from "../database/models/feedback.model.js";
import { Payment } from "../database/models/payment.model.js";
import { ApiError } from "../utils/ApiError.js";
import { createFreeSubscription } from "./subscription.service.js";
import { config } from "../config/env.js";

async function getCompanySummaries() {
  const tenantGroups = await User.aggregate([
    { $match: { company: { $ne: null } } },
    {
      $group: {
        _id: "$company",
        memberIds: { $push: "$_id" },
        members: { $sum: 1 },
        companyAdmins: {
          $sum: { $cond: [{ $eq: ["$role", "company_admin"] }, 1, 0] },
        },
      },
    },
  ]);

  return Promise.all(
    tenantGroups.map(async (tenant) => {
      const memberIds = tenant.memberIds.map((id) => id.toString());
      const reviewFilter = {
        $or: [
          { company: tenant._id },
          { ownerId: { $in: memberIds } },
        ],
      };
      const [rulesCount, reviewStats] = await Promise.all([
        CompanyRule.countDocuments({ company: tenant._id }),
        Review.aggregate([
          { $match: reviewFilter },
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              completed: {
                $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] },
              },
            },
          },
        ]),
      ]);
      const id = tenant._id.toString();
      const reviewsCount = reviewStats[0]?.total ?? 0;
      const health = reviewsCount
        ? Math.round((reviewStats[0].completed / reviewsCount) * 100)
        : 0;

      return {
        id,
        name: `Workspace ${id.slice(-6).toUpperCase()}`,
        plan: tenant.companyAdmins > 0 ? "Enterprise" : "Team",
        members: tenant.members,
        rulesCount,
        reviewsCount,
        health,
      };
    }),
  );
}

function buildSystemEvents(recentReviews, recentUsers) {
  const events = [];

  for (const review of recentReviews) {
    const time = new Date(review.createdAt);
    if (Number.isNaN(time.getTime())) continue;

    const reviewId = String(review.reviewId || review._id || "");
    const label = review.fileName || `REV-${reviewId.slice(-6).toUpperCase()}`;
    const score = typeof review.score === "number" ? ` · score ${review.score}` : "";
    events.push({
      id: `rev-${review._id}`,
      text: `Review ${label} ${review.status}${score}`,
      time: time.toISOString(),
      icon: "rev",
    });
  }

  for (const user of recentUsers) {
    const time = new Date(user.createdAt);
    if (Number.isNaN(time.getTime())) continue;

    events.push({
      id: `usr-${user._id}`,
      text: `New user registered: ${user.name} (${user.email})`,
      time: time.toISOString(),
      icon: "usr",
    });
  }

  return events.sort((a, b) => new Date(b.time) - new Date(a.time)).slice(0, 10);
}

export async function getPlatformActivity() {
  const [recentReviews, recentUsers] = await Promise.all([
    Review.find()
      .sort({ createdAt: -1 })
      .limit(10)
      .select("reviewId fileName status score createdAt")
      .lean(),
    User.find()
      .sort({ createdAt: -1 })
      .limit(10)
      .select("name email createdAt")
      .lean(),
  ]);

  return { events: buildSystemEvents(recentReviews, recentUsers) };
}

export async function getPlatformStats() {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [
    totalUsers,
    newUsersThisMonth,
    totalReviews,
    completedReviews,
    failedReviews,
    totalFindings,
    criticalFindings,
    highFindings,
    recentReviews,
    recentUsers,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ createdAt: { $gte: thirtyDaysAgo } }),
    Review.countDocuments(),
    Review.countDocuments({ status: "completed" }),
    Review.countDocuments({ status: "failed" }),
    Finding.countDocuments(),
    Finding.countDocuments({ severity: "critical" }),
    Finding.countDocuments({ severity: "high" }),
    Review.find()
      .sort({ createdAt: -1 })
      .limit(6)
      .select("reviewId fileName status score createdAt")
      .lean(),
    User.find()
      .sort({ createdAt: -1 })
      .limit(6)
      .select("name email role createdAt")
      .lean(),
  ]);

  const completionRate =
    totalReviews > 0
      ? Math.round((completedReviews / totalReviews) * 100)
      : 100;

  const events = buildSystemEvents(recentReviews, recentUsers);

  // 6-month review activity trend
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const now = new Date();
  const sixMonths = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    sixMonths.push({
      year: d.getFullYear(),
      monthIndex: d.getMonth(),
      month: monthNames[d.getMonth()],
      count: 0,
      completed: 0,
    });
  }

  const startPeriod = new Date(sixMonths[0].year, sixMonths[0].monthIndex, 1);

  const monthlyReviewStats = await Review.aggregate([
    { $match: { createdAt: { $gte: startPeriod } } },
    {
      $group: {
        _id: {
          year: { $year: "$createdAt" },
          month: { $month: "$createdAt" },
        },
        count: { $sum: 1 },
        completed: {
          $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] },
        },
      },
    },
  ]);

  for (const stat of monthlyReviewStats) {
    const target = sixMonths.find(
      (m) => m.year === stat._id.year && m.monthIndex === stat._id.month - 1
    );
    if (target) {
      target.count = stat.count;
      target.completed = stat.completed;
    }
  }

  const activityTrend = sixMonths.map(({ month, count, completed }) => ({
    month,
    count,
    completed,
  }));

  const topTenants = (await getCompanySummaries()).map((tenant) => ({
    id: tenant.id,
    name: tenant.name,
    plan: tenant.plan,
    members: tenant.members,
    rules: tenant.rulesCount,
    reviews: tenant.reviewsCount,
    health: tenant.health,
  }));

  return {
    kpis: {
      totalUsers,
      newUsersThisMonth,
      totalReviews,
      completedReviews,
      failedReviews,
      completionRate,
      totalFindings,
      criticalFindings,
      highFindings,
      activeEnvironment: config.nodeEnv,
      uptimeSeconds: Math.floor(process.uptime()),
    },
    activityTrend,
    topTenants,
    systemEvents: events,
  };
}

export async function listCompanies() {
  const companies = await getCompanySummaries();

  return { companies, total: companies.length };
}

export async function listFeedback() {
  const feedback = await Feedback.find()
    .sort({ createdAt: -1 })
    .select("userId userName email category message createdAt")
    .lean();

  return {
    feedback: feedback.map((item) => ({
      id: item._id.toString(),
      userId: item.userId?.toString() || null,
      userName: item.userName,
      email: item.email,
      category: item.category,
      message: item.message,
      createdAt: item.createdAt,
    })),
    total: feedback.length,
  };
}

export async function listPayments(query = {}) {
  const limit = Math.min(Math.max(Number(query.limit) || 25, 1), 100);
  const page = Math.max(Number(query.page) || 1, 1);
  const skip = (page - 1) * limit;

  const [payments, total] = await Promise.all([
    Payment.find()
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate("userId", "name userName email")
      .lean(),
    Payment.countDocuments(),
  ]);

  return {
    payments: payments.map((payment) => ({
      id: payment._id.toString(),
      userId: payment.userId?._id?.toString() || null,
      customerName: payment.userId?.name || payment.userId?.userName || null,
      customerEmail: payment.userId?.email || null,
      plan: payment.plan,
      amount: payment.amount,
      currency: payment.currency,
      status: payment.status,
      txRef: payment.txRef,
      chapaReference: payment.chapaReference,
      createdAt: payment.createdAt,
      verifiedAt: payment.verifiedAt,
    })),
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
  };
}

export async function listUsers(query = {}) {
  const filter = {};

  if (query.role && query.role !== "all") {
    filter.role = query.role;
  }

  if (query.search && typeof query.search === "string" && query.search.trim()) {
    const s = query.search.trim();
    filter.$or = [
      { name: { $regex: s, $options: "i" } },
      { email: { $regex: s, $options: "i" } },
    ];
  }

  const limit = Math.min(Math.max(Number(query.limit) || 50, 1), 100);
  const page = Math.max(Number(query.page) || 1, 1);
  const skip = (page - 1) * limit;

  const [users, total] = await Promise.all([
    User.find(filter)
      .select("-passwordHash")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  const sanitized = users.map((u) => ({
    id: u._id.toString(),
    _id: u._id.toString(),
    name: u.name,
    email: u.email,
    role: u.role,
    company: u.company || null,
    isActive: u.isActive !== false,
    lastLoginAt: u.lastLoginAt || null,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  }));

  return {
    users: sanitized,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
  };
}

export async function updateUserRole(userId, newRole) {
  const VALID_ROLES = ["member", "company_admin", "platform_admin"];
  if (!VALID_ROLES.includes(newRole)) {
    throw ApiError.badRequest(`Role must be one of: ${VALID_ROLES.join(", ")}`);
  }

  const user = await User.findByIdAndUpdate(
    userId,
    { $set: { role: newRole } },
    { new: true }
  ).select("-passwordHash");

  if (!user) {
    throw ApiError.notFound("User not found");
  }

  if (user.role === "platform_admin") {
    await createFreeSubscription(user._id);
  }

  return {
    id: user._id.toString(),
    _id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    company: user.company || null,
    isActive: user.isActive,
    updatedAt: user.updatedAt,
  };
}

export async function toggleUserStatus(userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw ApiError.notFound("User not found");
  }

  user.isActive = !user.isActive;
  await user.save();

  return {
    id: user._id.toString(),
    _id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    company: user.company || null,
    isActive: user.isActive,
    updatedAt: user.updatedAt,
  };
}
