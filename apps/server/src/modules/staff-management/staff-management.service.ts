import mongoose, { Types } from "mongoose";
import { IsEmail } from "typebox/format";
import { type AuthenticatedUser, Users } from "../../db/models/user.model.js";
import { ApiError } from "../../lib/http.js";
import { lockAccountActor } from "../../middleware/permissions.middleware.js";
import type { Constants } from "../../plugins/constants.plugin.js";
import { readMemberReviewStatus } from "../profile-review/profile-review.service.js";

type StaffRoles = Constants["account"]["staffRoles"];

function staffRow(account: AuthenticatedUser, role: StaffRoles[number]) {
  return {
    id: account._id.toHexString(),
    name: account.name,
    email: account.email ?? "",
    role,
    status: account.status ?? "active",
  } as const;
}

export async function listStaff(staffRoles: StaffRoles, pageSize: number, cursor?: string) {
  const accounts = await Users.find(
    {
      role: { $in: staffRoles },
      ...(cursor && { _id: { $gt: new Types.ObjectId(cursor) } }),
    },
    { projection: { name: 1, email: 1, role: 1, status: 1 } },
  )
    .sort({ _id: 1 })
    .limit(pageSize + 1)
    .toArray();
  const items = accounts
    .slice(0, pageSize)
    .map((account) => staffRow(account, account.role === "admin" ? "admin" : "staff"));
  return { items, nextCursor: accounts.length > pageSize ? items.at(-1)?.id : undefined };
}

export async function addStaff(actorId: string, email: string, permissions: Constants["account"]) {
  const normalizedEmail = email.trim().toLowerCase();
  if (!IsEmail(normalizedEmail)) throw new ApiError(400, "INVALID_REQUEST");

  return mongoose.connection.transaction(async (session) => {
    await lockAccountActor(actorId, session, permissions, "admin");
    const account = await Users.findOne({ email: normalizedEmail }, { session });
    if (!account) throw new ApiError(404, "STAFF_ACCOUNT_NOT_FOUND");

    const { role } = account;
    if (role === "admin") throw new ApiError(409, "STAFF_ADMIN_PROTECTED");
    if (role === "staff") throw new ApiError(409, "STAFF_ROLE_ALREADY_ASSIGNED");
    if (
      !permissions.unrestrictedMemberStates.some((state) => state === (account.status ?? "active"))
    ) {
      throw new ApiError(409, "STAFF_ACCOUNT_INACTIVE");
    }
    if (!account.emailVerified) throw new ApiError(409, "STAFF_EMAIL_UNVERIFIED");

    await Users.updateOne(
      { _id: account._id },
      { $set: { role: "staff", status: "active" }, $currentDate: { updatedAt: true } },
      { session },
    );
    return staffRow({ ...account, status: "active" }, "staff");
  });
}

export async function revokeStaff(
  actorId: string,
  id: string,
  constants: Pick<Constants, "account" | "profile" | "profileReview">,
) {
  const _id = new Types.ObjectId(id);
  return mongoose.connection.transaction(async (session) => {
    await lockAccountActor(actorId, session, constants.account, "admin");
    const account = await Users.findOne({ _id }, { session });
    if (!account) throw new ApiError(404, "STAFF_ACCOUNT_NOT_FOUND");

    const { role } = account;
    if (role === "admin") throw new ApiError(409, "STAFF_ADMIN_PROTECTED");
    if (role === "staff") {
      const current = account.status ?? "active";
      const status = constants.account.unrestrictedMemberStates.some((state) => state === current)
        ? ((await readMemberReviewStatus(account, new Date(), session, constants)) ?? "active")
        : current;
      await Users.updateOne(
        { _id },
        { $set: { role: "member", status }, $currentDate: { updatedAt: true } },
        { session },
      );
    }
    return { id };
  });
}
