import { buildApp } from "./app";
import { env } from "./config/env";

async function main() {
  const app = await buildApp();

  // Graceful shutdown: stop accepting connections, let in-flight requests
  // finish, then close Postgres and Redis through the onClose hooks. A hard
  // deadline keeps a stuck request from blocking the deploy forever.
  let shuttingDown = false;
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => {
      if (shuttingDown) return;
      shuttingDown = true;
      app.log.info({ signal }, "shutting down");
      const deadline = setTimeout(() => {
        app.log.error("shutdown timed out; exiting");
        process.exit(1);
      }, 10_000);
      deadline.unref();
      app
        .close()
        .then(() => process.exit(0))
        .catch((err) => {
          app.log.error({ err }, "shutdown failed");
          process.exit(1);
        });
    });
  }

  const address = await app.listen({ port: env.PORT, host: env.HOST });
  app.log.info(`@nutrifree/api listening at ${address}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
