import { Types } from "mongoose";
import { staffStates } from "../../constants/domain.js";
import type { Database } from "../../lib/database.js";
import { ApiError } from "../../lib/http.js";
import type { Services } from "../../types/services.js";
import type { StatusAction } from "./account-moderation.schema.js";

export async function changeAccountStatus(
  services: Services,
  id: string,
  actorId: string,
  action: StatusAction,
) {
  if (actorId === id) throw new ApiError(403, "SELF_RESTRICTION_FORBIDDEN");
  const { connection, users } = services.database;
  const _id = new Types.ObjectId(id);
  const status = await connection.transaction(async (session) => {
    const target = await users.findOne({ _id }, { session });
    if (!target) throw new ApiError(404, "USER_NOT_FOUND");
    if (target.role && target.role !== "member") {
      throw new ApiError(403, "STAFF_TARGET_FORBIDDEN");
    }

    if (action.status === "restore" && !staffStates.some((status) => status === target.status)) {
      return target.status ?? "active";
    }
    const status = action.status === "restore" ? "active" : action.status;
    await users.updateOne(
      { _id },
      { $set: { status }, $currentDate: { updatedAt: true } },
      {
        session,
      },
    );
    return status;
  });
  return { id, status };
}

export async function grantStaffRole(
  database: Database,
  userId: string,
  role: "moderator" | "admin",
) {
  const result = await database.users.updateOne(
    { _id: new Types.ObjectId(userId) },
    { $set: { role }, $currentDate: { updatedAt: true } },
  );
  if (!result.matchedCount) throw new Error("Account not found. Sign in with Google first.");
}

export async function removeAccount(database: Database, userId: string, now: Date) {
  const { connection, db, models, users } = database;
  const id = new Types.ObjectId(userId);
  return connection.transaction(async (session) => {
    const removed = await users.deleteOne({ _id: id }, { session });
    await db.collection("session").deleteMany({ userId: id }, { session });
    await db.collection("account").deleteMany({ userId: id }, { session });
    await models.Profile.deleteOne({ _id: userId }, { session });
    await models.Review.deleteMany({ profileId: userId }, { session });
    await models.Media.updateMany(
      { ownerId: userId, state: { $in: ["attached", "delete_pending"] } },
      { $set: { state: "delete_pending", deleteAfter: now } },
      { session },
    );
    // Uploads in progress keep their deadline so their R2 write can finish before cleanup.
    return Boolean(removed.deletedCount);
  });
}
