import { once } from "node:events";
import { buildApp } from "./app.js";

async function start() {
  const app = await buildApp();

  try {
    const address = await app.listen({ host: app.env.HOST.trim(), port: app.env.PORT });
    const bound = app.server.address();
    const port = typeof bound === "object" && bound ? bound.port : app.env.PORT;
    app.log.info({ port, address }, `Server is running at port ${port}`);
    await Promise.race([once(process, "SIGINT"), once(process, "SIGTERM")]);
  } finally {
    await app.close().catch((error: unknown) => {
      app.log.error({ err: error }, "Failed to close API server");
      process.exitCode = 1;
    });
  }
}

await start().catch((error: unknown) => {
  console.error("Failed to start API server", error);
  process.exitCode = 1;
});
