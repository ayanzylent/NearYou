import { buildServer } from "./app.js";
import { readConfig } from "./config/env.js";

try {
  const config = readConfig();
  const app = await buildServer(config);
  let closing = false;
  const close = async (signal: NodeJS.Signals) => {
    if (closing) return;
    closing = true;
    app.log.info({ signal }, "Closing API server");
    try {
      await app.close();
    } catch {
      app.log.error("Failed to close API server");
      process.exitCode = 1;
    }
  };
  process.once("SIGINT", () => void close("SIGINT"));
  process.once("SIGTERM", () => void close("SIGTERM"));
  try {
    await app.listen({ host: config.host, port: config.port });
  } catch (error) {
    await app.close();
    throw error;
  }
} catch (error) {
  console.error("Failed to start API server", error instanceof Error ? error.name : "");
  process.exitCode = 1;
}
