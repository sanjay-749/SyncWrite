import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.resolve(__dirname, "../../../.env") });
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  // Railway injects PORT for each service. Keep the service-specific variable
  // as a fallback for local development and non-Railway deployments.
  port: Number(process.env.PORT || process.env.COLLAB_PORT || 1234),
  databaseUrl:
    process.env.DATABASE_URL ||
    "postgresql://syncwrite:syncwrite_dev_password@localhost:5432/syncwrite?schema=public",
  wsTokenSecret: process.env.WS_TOKEN_SECRET || "syncwrite_dev_ws_secret_change_me",
  cookieName: process.env.COOKIE_NAME || "syncwrite_session",
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:3000",
  redisUrl: process.env.REDIS_URL || "",
};
