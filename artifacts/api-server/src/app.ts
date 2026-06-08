import express, { type Express, type ErrorRequestHandler } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import { clerkMiddleware } from "@clerk/express";
import { publishableKeyFromHost } from "@clerk/shared/keys";
import {
  CLERK_PROXY_PATH,
  clerkProxyMiddleware,
  getClerkProxyHost,
} from "./middlewares/clerkProxyMiddleware";
import router from "./routes";
import { logger } from "./lib/logger";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);

app.use(CLERK_PROXY_PATH, clerkProxyMiddleware());

app.use(cors({ credentials: true, origin: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

/**
 * Strip Authorization headers that are malformed JWTs before Clerk middleware
 * sees them. Clerk throws SyntaxError on bad base64 instead of setting
 * userId = null, which propagates to a 500. We pre-validate: strip the header
 * if the token doesn't have exactly 3 base64url-encoded segments where the
 * first segment decodes to valid JSON with an "alg" field.
 *
 * Our own HS256 tokens are well-formed and will pass through — Clerk will
 * attempt to verify them (they fail kid/alg checks), set userId = null, and
 * requireAuth then picks them up via verifyApiToken().
 */
app.use((req, _res, next) => {
  const auth = req.headers.authorization;
  if (auth?.startsWith("Bearer ")) {
    const token = auth.slice(7);
    const parts = token.split(".");
    let valid = parts.length === 3;
    if (valid) {
      try {
        const header = JSON.parse(Buffer.from(parts[0]!, "base64url").toString("utf8")) as unknown;
        valid = typeof header === "object" && header !== null && "alg" in header;
      } catch {
        valid = false;
      }
    }
    if (!valid) {
      delete req.headers.authorization;
    }
  }
  next();
});

app.use(
  clerkMiddleware((req) => ({
    publishableKey: publishableKeyFromHost(
      getClerkProxyHost(req) ?? "",
      process.env.CLERK_PUBLISHABLE_KEY,
    ),
  })),
);

app.use("/api", router);

const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  req.log.error({ err }, "Unhandled error");
  const status =
    err?.status === 401 || err?.name === "UnauthorizedError" ? 401 : 500;
  res.status(status).json({ error: status === 401 ? "Unauthorized" : "Internal server error" });
};
app.use(errorHandler);

export default app;
