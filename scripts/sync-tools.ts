import { registry, providers } from "../lib/registry";
import { services, doc } from "../lib/server";
async function sync() {
  const live = process.argv.includes("--apply");
  const demo =
    process.env.FIREBASE_PROJECT_ID === "demo-autoclipp" &&
    process.env.FIRESTORE_EMULATOR_HOST === "127.0.0.1:8080";
  if (
    !demo &&
    (process.env.FIREBASE_PROJECT_ID !== "autoclipp-ai-e17a7" ||
      process.env.FIRESTORE_EMULATOR_HOST ||
      process.env.AI_GENERATION_ENABLED !== "false" ||
      process.env.GEMINI_IMAGE_MODEL !== providers.gemini.model)
  )
    throw Error("Check target and activation");
  const { db } = services();
  const target = registry.find((t) => t.tryOn)!;
  if (
    !target.providers.includes("gemini") ||
    target.capability !== "multi-reference"
  )
    throw Error("Incompatible model");
  const cfg = doc("aiConfig", target.slug);
  const refs = registry.map((t) => doc("aiTools", t.slug));
  await db.runTransaction(async (tx) => {
    const [config, ...snapshots] = await tx.getAll(cfg, ...refs);
    for (const [i, t] of registry.entries()) {
      const old = snapshots[i];
      const fields = {
        registryVersion: 3,
        requiredInputs: t.required,
        capability: t.capability,
        supportedProviders: t.providers,
        defaultCreditCost: t.creditCost,
      };
      if (live)
        tx.set(
          refs[i],
          {
            ...fields,
            ...(!old.exists
              ? {
                  name: t.name,
                  category: t.category,
                  slug: t.slug,
                  isActive: false,
                  creditCost: t.creditCost,
                }
              : {}),
            ...(t.tryOn && !config.exists
              ? {
                  creditCost: old.get("creditCost") || target.creditCost,
                  isActive: true,
                }
              : {}),
          },
          { merge: true },
        );
    }
    if (live && !config.exists)
      tx.create(cfg, {
        enabled: true,
        model: providers.gemini.model,
        provider: "gemini",
        cost:
          snapshots[registry.indexOf(target)].get("creditCost") ||
          target.creditCost,
        outputs: 1,
      });
  });
  if (live) {
    const saved = await cfg.get();
    console.log(
      "Virtual Try-On setting",
      saved.get("enabled"),
      "credits",
      saved.get("cost"),
    );
  }
  console.log(
    live ? "Registry synchronized" : "Dry run only",
    registry.length,
    "tools. Existing admin configurations preserved.",
  );
}
sync().catch(() => {
  console.error("Sync failed. Verify project and permissions.");
  process.exitCode = 1;
});
