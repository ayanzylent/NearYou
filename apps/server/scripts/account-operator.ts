import Fastify from "fastify";
import {
  backfillMemberStatuses,
  grantStaffRole,
  removeAccount,
} from "../src/modules/account-moderation/account-moderation.service.js";
import { constantsPlugin } from "../src/plugins/constants.plugin.js";
import { envPlugin } from "../src/plugins/env.plugin.js";
import { mongoosePlugin } from "../src/plugins/mongoose.plugin.js";

async function main() {
  const [action, argument, role, ...rest] = process.argv.slice(2);
  if (rest.length) throw new Error("Unexpected arguments.");
  const id = argument && /^[a-f0-9]{24}$/.test(argument) ? argument : undefined;
  const grant = action === "staff" && id && (role === "staff" || role === "admin");
  const remove = action === "remove" && id && role === undefined;
  const backfill =
    action === "backfill-status" && (argument === undefined || argument === "--apply") && !role;
  if (!grant && !remove && !backfill) {
    throw new Error(
      "Use staff <userId> <staff|admin>, remove <userId>, or backfill-status [--apply].",
    );
  }
  const app = Fastify({ pluginTimeout: 0 });
  try {
    await app.register(constantsPlugin);
    await app.register(envPlugin);
    await app.register(mongoosePlugin);
    if (grant) {
      await grantStaffRole(id, role, app.constants.account);
      console.log("Staff role saved.");
    } else if (remove) {
      const removed = await removeAccount(id, new Date());
      console.log(
        removed ? "Account removed. Media cleanup queued." : "No account found. Cleanup checked.",
      );
    } else {
      const apply = argument === "--apply";
      const { checked, changed, inconsistent } = await backfillMemberStatuses(
        new Date(),
        apply,
        (userId) => console.warn(`Check the current review or date of birth for member ${userId}.`),
        app.constants,
      );
      console.log(
        `${apply ? "Applied" : "Dry run"}. Checked ${checked}, ${apply ? "updated" : "would update"} ${changed}, flagged ${inconsistent}.`,
      );
    }
  } finally {
    await app.close();
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Operator command failed.");
  process.exitCode = 1;
}
