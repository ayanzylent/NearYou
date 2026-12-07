import mongoose, { type ClientSession, Types } from "mongoose";
import { MediaAsset } from "../../db/models/media-asset.model.js";
import { Profile } from "../../db/models/profile.model.js";
import { ProfileReview } from "../../db/models/profile-review.model.js";
import { Users } from "../../db/models/user.model.js";
import { ApiError } from "../../lib/http.js";
import { signProfilePhotos } from "../../lib/member-eligibility.js";
import type { MediaStore } from "../../lib/storage.js";
import { lockAccountActor } from "../../middleware/permissions.middleware.js";
import type { Constants, Role } from "../../plugins/constants.plugin.js";
import { closeChatForRemovedAccount } from "../chat/chat.service.js";
import { readMemberReviewStatus } from "../profile-review/profile-review.service.js";
import type { StatusAction, UserListQuery } from "./account-moderation.schema.js";

export async function listModeratedUsers(
  query: UserListQuery,
  pageSize: number,
  storage: MediaStore,
) {
  type UserFilter = NonNullable<Parameters<typeof Users.find>[0]>;
  const andClauses: UserFilter[] = [{ role: "member" }];
  if (query.status === "active") {
    andClauses.push({ $or: [{ status: "active" }, { status: { $exists: false } }] });
  } else if (query.status) {
    andClauses.push({ status: query.status });
  }
  const trimmedQ = query.q?.trim();
  if (trimmedQ) {
    if (Types.ObjectId.isValid(trimmedQ) && /^[a-f0-9]{24}$/i.test(trimmedQ)) {
      andClauses.push({ _id: new Types.ObjectId(trimmedQ) });
    } else {
      const escaped = trimmedQ.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      andClauses.push({
        $or: [
          { name: { $regex: escaped, $options: "i" } },
          { email: { $regex: escaped, $options: "i" } },
        ],
      });
    }
  }
  if (query.cursor) {
    andClauses.push({ _id: { $lt: new Types.ObjectId(query.cursor) } });
  }

  const filter: UserFilter = andClauses.length > 1 ? { $and: andClauses } : { role: "member" };
  const accounts = await Users.find(filter, {
    projection: { _id: 1, name: 1, email: 1, status: 1, updatedAt: 1 },
  })
    .sort({ _id: -1 })
    .limit(pageSize + 1)
    .toArray();

  const page = accounts.slice(0, pageSize);
  const pageIds = page.map((account) => account._id.toHexString());
  const profiles = pageIds.length
    ? await Profile.find({ _id: { $in: pageIds } }, { _id: 1, profilePicture: 1 }).lean()
    : [];
  const photos = await signProfilePhotos(
    profiles.map((profile) => ({ id: profile._id, profilePicture: profile.profilePicture })),
    storage,
  );

  const items = page.map((account) => {
    const id = account._id.toHexString();
    const photo = photos.get(id);
    return {
      id,
      name: account.name,
      email: account.email ?? "",
      status: account.status ?? "active",
      updatedAt: account.updatedAt?.toISOString(),
      photoUrl: photo?.url,
      photoExpiresAt: photo?.expiresAt,
    };
  });

  return {
    items,
    nextCursor: accounts.length > pageSize ? items.at(-1)?.id : undefined,
  };
}

export async function changeAccountStatus(
  id: string,
  actorId: string,
  action: StatusAction,
  constants: Pick<Constants, "account" | "profile" | "profileReview">,
) {
  const { account } = constants;
  if (actorId === id) throw new ApiError(403, "SELF_RESTRICTION_FORBIDDEN");
  const _id = new Types.ObjectId(id);
  const status = await mongoose.connection.transaction(async (session) => {
    await lockAccountActor(actorId, session, account, "admin");
    const target = await Users.findOne({ _id }, { session });
    if (!target) throw new ApiError(404, "USER_NOT_FOUND");
    if (target.role !== "member") {
      throw new ApiError(403, "STAFF_TARGET_FORBIDDEN");
    }

    if (
      action.status === "restore" &&
      !account.staffStates.some((status) => status === target.status)
    ) {
      return target.status ?? "active";
    }
    const status =
      action.status === "restore"
        ? ((await readMemberReviewStatus(target, new Date(), session, constants)) ?? "active")
        : action.status;
    await Users.updateOne(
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
  userId: string,
  role: Exclude<Role, "member">,
  settings: Constants["account"],
) {
  const _id = new Types.ObjectId(userId);
  await mongoose.connection.transaction(async (session) => {
    const account = await Users.findOne({ _id }, { session });
    if (!account) throw new Error("Account not found. Sign in with Google first.");
    const current = account.status ?? "active";
    const status = settings.unrestrictedMemberStates.some((state) => state === current)
      ? "active"
      : current;
    await Users.updateOne(
      { _id },
      { $set: { role, status }, $currentDate: { updatedAt: true } },
      { session },
    );
  });
}

export async function backfillMemberStatuses(
  now: Date,
  apply: boolean,
  reportIssue: (id: string) => void,
  constants: Pick<Constants, "account" | "profile" | "profileReview">,
) {
  const { unrestrictedMemberStates } = constants.account;
  const filter = {
    role: "member" as const,
    $or: [{ status: { $in: unrestrictedMemberStates } }, { status: { $exists: false } }],
  };
  const totals = { checked: 0, changed: 0, inconsistent: 0 };
  for await (const { _id } of Users.find(filter, { projection: { _id: 1 } })) {
    const outcome = await mongoose.connection.transaction(async (session) => {
      const user = await Users.findOne({ _id, ...filter }, { session });
      if (!user) return null;
      const reviewStatus = await readMemberReviewStatus(user, now, session, constants);
      const status = reviewStatus ?? "active";
      const changed = status !== (user.status ?? "active");
      if (apply && changed) {
        await Users.updateOne(
          { _id },
          { $set: { status }, $currentDate: { updatedAt: true } },
          { session },
        );
      }
      return {
        changed,
        inconsistent: reviewStatus === null || (reviewStatus === "active" && changed),
      };
    });
    if (!outcome) continue;
    totals.checked++;
    if (outcome.changed) totals.changed++;
    if (outcome.inconsistent) {
      totals.inconsistent++;
      reportIssue(_id.toHexString());
    }
  }
  return totals;
}

/** Purges user, auth, profile, review, chat, and media state inside an active transaction. */
export async function purgeAccountData(userId: string, now: Date, session: ClientSession) {
  const db = mongoose.connection.getClient().db();
  const id = new Types.ObjectId(userId);
  const normalizedId = id.toHexString();
  const removed = await Users.deleteOne({ _id: id }, { session });
  await closeChatForRemovedAccount(normalizedId, now, session);
  await db.collection("session").deleteMany({ userId: id }, { session });
  await db.collection("account").deleteMany({ userId: id }, { session });
  await Profile.deleteOne({ _id: normalizedId }, { session });
  await ProfileReview.deleteMany({ profileId: normalizedId }, { session });
  await MediaAsset.updateMany(
    { ownerId: normalizedId, state: "reserved" },
    { $set: { state: "cancelled" } },
    { session },
  );
  await MediaAsset.updateMany(
    { ownerId: normalizedId, state: { $in: ["ready", "attached", "delete_pending"] } },
    { $set: { state: "delete_pending", deleteAfter: now } },
    { session },
  );
  // Reserved uploads keep their uploadExpiredAt deadline so in-flight R2 writes finish before cleanup.
  return Boolean(removed.deletedCount);
}

export async function removeAccount(userId: string, now: Date) {
  return mongoose.connection.transaction((session) => purgeAccountData(userId, now, session));
}
