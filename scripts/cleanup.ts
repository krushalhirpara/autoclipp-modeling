import { services } from "../lib/server";
import { erase, owned } from "../lib/assets";
async function main() {
  for (const status of ["pending", "deleting"]) {
    const rows = await services()
      .db.collection("assets")
      .where("uploadStatus", "==", status)
      .where("createdAt", "<", new Date(Date.now() - 3600000))
      .orderBy("createdAt", "desc")
      .limit(100)
      .get();
    for (const row of rows.docs) {
      console.log(status, row.id);
      if (process.argv.includes("--apply"))
        await erase(await owned(row.get("userId"), row.id), true);
    }
  }
}
main().catch(() => {
  process.exitCode = 1;
});
