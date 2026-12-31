import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.resolve(__dirname, "../../../.env") });
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const cookieSameSite: "none" | "lax" =
  process.env.COOKIE_SAME_SITE === "none" ? "none" : "lax";

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  // Railway injects PORT for each service. Keep the service-specific variable
  // as a fallback for local development and non-Railway deployments.
  port: Number(process.env.PORT || process.env.BACKEND_PORT || 4000),
  databaseUrl:
    process.env.DATABASE_URL ||
    "postgresql://syncwrite:syncwrite_dev_password@localhost:5432/syncwrite?schema=public",
  jwtSecret: process.env.JWT_SECRET || "syncwrite_dev_jwt_secret_change_me",
  wsTokenSecret: process.env.WS_TOKEN_SECRET || "syncwrite_dev_ws_secret_change_me",
  cookieName: process.env.COOKIE_NAME || "syncwrite_session",
  // Use "none" only when frontend and API are on different sites (for example,
  // separate railway.app domains). Prefer "lax" with same-site custom domains.
  cookieSameSite,
  sessionTtlDays: Number(process.env.SESSION_TTL_DAYS || 7),
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:3000",
  collabUrl: process.env.NEXT_PUBLIC_COLLAB_URL || "ws://localhost:1234",
};
