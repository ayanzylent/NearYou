import { readConfig } from "../src/config/env.js";
import { openDatabase } from "../src/lib/database.js";
import {
  grantStaffRole,
  removeAccount,
} from "../src/modules/account-moderation/account-moderation.service.js";

async function main() {
  const [action, userId, role, ...rest] = process.argv.slice(2);
  if (!userId || !/^[a-f0-9]{24}$/.test(userId) || rest.length) {
    throw new Error("Supply a Better Auth user ID.");
  }
  const config = readConfig();
  if (!config.integration) throw new Error("Configure onboarding before using operator commands.");
  const database = await openDatabase(config.integration.mongoUri);
  try {
    if (action === "staff" && (role === "moderator" || role === "admin")) {
      await grantStaffRole(database, userId, role);
      console.log("Staff role saved.");
    } else if (action === "remove" && role === undefined) {
      const removed = await removeAccount(database, userId, new Date());
      console.log(
        removed ? "Account removed. Media cleanup queued." : "No account found. Cleanup checked.",
      );
    } else {
      throw new Error("Use staff <userId> <moderator|admin> or remove <userId>.");
    }
  } finally {
    await database.connection.close();
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Operator command failed.");
  process.exitCode = 1;
}
