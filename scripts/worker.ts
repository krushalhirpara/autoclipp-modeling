import { heartbeat, tick } from "../lib/worker";
async function run() {
  const timer = setInterval(
    () => heartbeat().catch(() => console.error("Heartbeat failed")),
    30000,
  );
  try {
    do {
      try {
        await tick();
      } catch {
        console.error(
          "Worker tick failed. Check connectivity and queue leases.",
        );
      }
      if (process.argv.includes("--once")) break;
      await new Promise((resolve) => setTimeout(resolve, 10000));
    } while (true);
  } finally {
    clearInterval(timer);
  }
}
void run();
