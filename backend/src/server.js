// STATUS: UPDATED

import 'dotenv/config';

import http from 'node:http';

import express from 'express';

import cookieParser from 'cookie-parser';

import passport from 'passport';

import environment from './config/environment.js';
import {
  createCorsMiddleware,
  isProductionEnvironment,
  resolveFrontendOrigin,
} from './config/cors.config.js';

import {
  connectDatabase,
  disconnectDatabase,
} from './database/connection.js';

import authRoutes from './routes/auth.routes.js';

import adminRoutes from './routes/admin.routes.js';

import companyRulesRoutes from './routes/companyRules.routes.js';

import userRulesRoutes from './routes/userRules.routes.js';

import feedbackRoutes from './routes/feedback.routes.js';

import googleAuthRoutes from './routes/google-auth.routes.js';

import reviewRoutes from './routes/review.routes.js';

import reportRoutes from './routes/report.routes.js';

import githubRoutes from './routes/github.routes.js';

import scheduledReviewRoutes from './routes/scheduledReview.routes.js';

import projectRoutes from './routes/project.routes.js';

import subscriptionRoutes from './routes/subscription.routes.js';

import paymentRoutes from './routes/payment.routes.js';

import {
  notFoundMiddleware,
} from './middleware/notFound.middleware.js';

import {
  errorMiddleware,
} from './middleware/error.middleware.js';

import {
  securityMiddleware,
} from './middleware/security.middleware.js';

import {
  createResponse,
} from './utils/response.js';

const app = express();

// Configure the trusted reverse proxy for Render.
// Assumes the application receives traffic through one trusted proxy hop.
app.set('trust proxy', 1);

const {
  app: appConfig,
  http: httpConfig,
} = environment;

app.disable(
  'x-powered-by',
);

app.use(
  securityMiddleware,
);

const frontendOrigin = resolveFrontendOrigin(
  environment.payment.frontendUrl,
  isProductionEnvironment(),
);

process.stdout.write(
  `CORS allowed origin configured from FRONTEND_URL: ${frontendOrigin}\n`,
);

app.use(
  createCorsMiddleware(frontendOrigin),
);

app.use(
  express.json({
    limit:
      httpConfig.bodyLimit,
  }),
);

app.use(
  express.urlencoded({
    extended: false,
    limit:
      httpConfig.bodyLimit,
    parameterLimit:
      httpConfig.parameterLimit,
  }),
);

app.use(cookieParser());
app.use(passport.initialize());

app.get(
  '/health',
  (req, res) => {
    return res.status(200).json(
      createResponse({
        success: true,
        data: {
          status: 'ok',
          service:
            appConfig.name,
          version:
            appConfig.version,
        },
        meta: {
          requestId:
            req.requestId,
        },
      }),
    );
  },
);

/*
 * Authentication routes
 * Both /api/v1/auth and /api/auth supported
 */
app.use(
  '/api/v1/auth',
  authRoutes,
);

app.use(
  '/api/auth',
  authRoutes,
);

app.use(
  '/api/v1/feedback',
  feedbackRoutes,
);

app.use(
  '/api/v1/company-rules',
  companyRulesRoutes,
);

app.use(
  '/api/company-rules',
  companyRulesRoutes,
);

app.use(
  '/api/v1/user-rules',
  userRulesRoutes,
);

app.use(
  '/api/user-rules',
  userRulesRoutes,
);

app.use(
  '/api/v1/admin',
  adminRoutes,
);

app.use(
  '/api/admin',
  adminRoutes,
);

/*
 * Google OAuth routes
 */
app.use(
  '/',
  googleAuthRoutes,
);

app.use(
  '/api/v1/auth',
  googleAuthRoutes,
);

app.use(
  '/api/v1/reviews',
  reviewRoutes,
);

app.use(
  '/api/v1',
  reportRoutes,
);

app.use(
  '/api/v1/github',
  githubRoutes,
);

app.use(
  '/api/v1/scheduled-reviews',
  scheduledReviewRoutes,
);

app.use(
  '/api/v1/projects',
  projectRoutes,
);

app.use(
  '/api/v1/subscriptions',
  subscriptionRoutes,
);

app.use(
  '/api/v1/payment',
  paymentRoutes,
);

app.use(
  notFoundMiddleware,
);

app.use(
  errorMiddleware,
);

const server =
  http.createServer(app);

server.requestTimeout =
  httpConfig.requestTimeout;

server.keepAliveTimeout =
  httpConfig.keepAliveTimeout;

server.headersTimeout =
  httpConfig.headersTimeout;

let shuttingDown = false;

const shutdown = async (
  signal,
) => {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;

  process.stdout.write(
    `Received ${signal}. Shutting down HTTP server...\n`,
  );

  server.close(
    async (serverError) => {
      if (serverError) {
        process.stderr.write(
          `HTTP server shutdown failed: ${serverError.message}\n`,
        );

        process.exitCode = 1;

        return;
      }

      try {
        await disconnectDatabase();

        process.stdout.write(
          'MongoDB connection closed.\n',
        );

        process.stdout.write(
          'HTTP server stopped.\n',
        );

        process.exitCode = 0;
      } catch (error) {
        process.stderr.write(
          `Database shutdown failed: ${
            error instanceof Error
              ? error.message
              : String(error)
          }\n`,
        );

        process.exitCode = 1;
      }
    },
  );
};

process.once(
  'SIGINT',
  () => shutdown('SIGINT'),
);

process.once(
  'SIGTERM',
  () => shutdown('SIGTERM'),
);

process.once(
  'uncaughtException',
  (error) => {
    process.stderr.write(
      `Uncaught exception: ${
        error.stack ||
        error.message
      }\n`,
    );

    shutdown(
      'uncaughtException',
    );
  },
);

process.once(
  'unhandledRejection',
  (reason) => {
    const message =
      reason instanceof Error
        ? reason.stack ||
          reason.message
        : String(reason);

    process.stderr.write(
      `Unhandled rejection: ${message}\n`,
    );

    shutdown(
      'unhandledRejection',
    );
  },
);

server.on(
  'error',
  (error) => {
    process.stderr.write(
      `HTTP server error: ${error.message}\n`,
    );

    process.exitCode = 1;
  },
);

const startServer =
  async () => {
    try {
      await connectDatabase();

      process.stdout.write(
        'MongoDB connected successfully.\n',
      );

      server.listen(
        appConfig.port,
        appConfig.host,
        () => {
          process.stdout.write(
            `${appConfig.name} listening on ${appConfig.host}:${appConfig.port} (${environment.payment.backendUrl})\n`,
          );
        },
      );
    } catch (error) {
      process.stderr.write(
        `Database connection failed: ${
          error instanceof Error
            ? error.stack ||
              error.message
            : String(error)
        }\n`,
      );

      process.exitCode = 1;
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  };

startServer();

export {
  app,
  server,
};
