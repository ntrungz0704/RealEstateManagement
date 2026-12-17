import { buildApp } from "./app.js";

async function start(): Promise<void> {
  const { app, env } = await buildApp();
  try {
    await app.listen({ host: env.HOST, port: env.PORT });
    app.log.info(
      `Backend local server listening on http://${env.HOST}:${env.PORT}`,
    );
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

void start();
