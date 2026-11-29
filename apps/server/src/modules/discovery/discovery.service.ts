import mongoose, { type ClientSession, Types } from "mongoose";
import { ChatConversation, ChatInvite, chatPairKey } from "../../db/models/chat.model.js";
import { MediaAsset } from "../../db/models/media-asset.model.js";
import { Profile } from "../../db/models/profile.model.js";
import { Users } from "../../db/models/user.model.js";
import { clock } from "../../lib/clock.js";
import { ApiError } from "../../lib/http.js";
import {
  approvedMember,
  type ChatMember,
  calendarDate,
  memberAge,
} from "../../lib/member-eligibility.js";
import type { Constants } from "../../plugins/constants.plugin.js";

type Relation = "available" | "incoming" | "outgoing" | "active";

type DiscoverCandidate = {
  _id: string;
  bio?: string;
  profilePicture?: Types.ObjectId;
  name: string;
  dateOfBirth: string;
  conversation?: { _id: Types.ObjectId; state: string; pendingInviteId?: Types.ObjectId };
  invitation?: { _id: Types.ObjectId; senderId: string };
};

export async function loadChatMember(
  id: string,
  profile: Constants["profile"],
  session?: ClientSession,
) {
  if (!Types.ObjectId.isValid(id)) return null;
  const user = await Users.findOne(
    { _id: new Types.ObjectId(id) },
    { session, projection: { _id: 1, name: 1, role: 1, status: 1, dateOfBirth: 1 } },
  );
  return user ? approvedMember(user, clock.now(), profile, session) : null;
}

export async function requireChatPeer(
  id: string,
  profile: Constants["profile"],
  session?: ClientSession,
) {
  const member = await loadChatMember(id, profile, session);
  if (!member) throw new ApiError(404, "MEMBER_UNAVAILABLE");
  return member;
}

export async function loadChatMemberSummary(
  id: string,
  profile: Constants["profile"],
  session?: ClientSession,
): Promise<{ id: string; name: string; age?: number; photoUrl?: string }> {
  const user = await Users.findOne({ _id: new Types.ObjectId(id) }, { session });
  if (!user) return { id, name: "Deleted member" };
  const member = await approvedMember(user, clock.now(), profile, session);
  if (!member) return { id, name: "Unavailable member" };
  return {
    id,
    name: member.name,
    age: member.age,
    photoUrl: member.profile.profilePicture ? chatPhotoUrl(id) : undefined,
  };
}

function chatPhotoUrl(id: string) {
  return `/api/v1/user/chat/discover/${id}/photo`;
}

export function matchesDiscoverPreferences(viewer: ChatMember, target: ChatMember) {
  return (
    viewer.id !== target.id &&
    !!target.profile.gender &&
    !!viewer.profile.preferences?.genders.includes(target.profile.gender)
  );
}

export async function listDiscover(
  viewer: ChatMember,
  limit: number,
  profile: Constants["profile"],
  cursor?: string,
) {
  if (cursor && !/^[a-f0-9]{24}$/.test(cursor)) throw new ApiError(400, "INVALID_CURSOR");
  const genders = viewer.profile.preferences?.genders;
  if (!genders?.length) return { items: [], nextCursor: undefined };
  const today = calendarDate(clock.now(), profile);
  const adultBirthYear = Number(today.slice(0, 4)) - profile.minAge;
  const adultBirthDate = `${adultBirthYear}${today.slice(4)}`;
  const candidates = await Profile.aggregate<DiscoverCandidate>([
    {
      $match: {
        _id: { $ne: viewer.id, ...(cursor && { $gt: cursor }) },
        gender: { $in: genders },
      },
    },
    { $sort: { _id: 1 } },
    {
      $set: {
        userId: { $convert: { input: "$_id", to: "objectId", onError: null } },
        pairKey: {
          $cond: [
            { $lt: ["$_id", viewer.id] },
            { $concat: ["$_id", ":", viewer.id] },
            { $concat: [viewer.id, ":", "$_id"] },
          ],
        },
      },
    },
    {
      $lookup: {
        from: Users.collectionName,
        localField: "userId",
        foreignField: "_id",
        as: "user",
        pipeline: [{ $project: { name: 1, dateOfBirth: 1, role: 1, status: 1 } }],
      },
    },
    { $unwind: "$user" },
    {
      $match: {
        "user.status": "approved",
        "user.role": "member",
        "user.dateOfBirth": { $regex: /^\d{4}-\d{2}-\d{2}$/, $lte: adultBirthDate },
      },
    },
    {
      $lookup: {
        from: ChatConversation.collection.name,
        localField: "pairKey",
        foreignField: "pairKey",
        as: "conversation",
        pipeline: [{ $project: { state: 1, pendingInviteId: 1 } }],
      },
    },
    { $unwind: { path: "$conversation", preserveNullAndEmptyArrays: true } },
    { $match: { "conversation.state": { $ne: "blocked" } } },
    { $limit: limit + 1 },
    {
      $lookup: {
        from: ChatInvite.collection.name,
        localField: "conversation.pendingInviteId",
        foreignField: "_id",
        as: "invitation",
        pipeline: [{ $match: { status: "pending" } }, { $project: { senderId: 1 } }],
      },
    },
    { $unwind: { path: "$invitation", preserveNullAndEmptyArrays: true } },
    {
      $project: {
        bio: 1,
        profilePicture: 1,
        name: "$user.name",
        dateOfBirth: "$user.dateOfBirth",
        conversation: 1,
        invitation: 1,
      },
    },
  ]);
  const page = candidates.slice(0, limit);
  return {
    items: page.map((candidate) => {
      const {
        _id: id,
        bio,
        name,
        dateOfBirth,
        profilePicture,
        invitation,
        conversation,
      } = candidate;
      let relation: Relation = "available";
      if (conversation?.state === "active") relation = "active";
      else if (invitation) relation = invitation.senderId === viewer.id ? "outgoing" : "incoming";
      return {
        id,
        name,
        age: memberAge(dateOfBirth, today),
        bio,
        photoUrl: profilePicture ? chatPhotoUrl(id) : undefined,
        relation,
        invitationId: invitation?._id.toHexString(),
        conversationId: relation === "active" ? conversation?._id.toHexString() : undefined,
      };
    }),
    nextCursor: candidates.length > limit ? page.at(-1)?._id : undefined,
  };
}

export async function getDiscoverPhoto(
  viewer: ChatMember,
  targetId: string,
  profile: Constants["profile"],
) {
  const asset = await mongoose.connection.transaction(async (session) => {
    const target = await loadChatMember(targetId, profile, session);
    if (!target?.profile.profilePicture || viewer.id === targetId) return null;
    const pair = await ChatConversation.findOne(
      { pairKey: chatPairKey(viewer.id, targetId) },
      null,
      { session },
    ).lean();
    if (pair?.state === "blocked") return null;
    const knownContact = pair?.firstOpenedAt || pair?.pendingInviteId;
    if (!knownContact && !matchesDiscoverPreferences(viewer, target)) return null;
    return MediaAsset.findOne(
      {
        _id: target.profile.profilePicture,
        ownerId: targetId,
        kind: "profile_photo",
        state: "attached",
      },
      null,
      { session },
    ).lean();
  });
  if (!asset) throw new ApiError(404, "IMAGE_NOT_FOUND");
  return asset;
}
