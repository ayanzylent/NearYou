import { type ClientSession, Types } from "mongoose";
import { MediaAsset } from "../db/models/media-asset.model.js";
import { type IProfile, Profile } from "../db/models/profile.model.js";
import { type AuthenticatedUser, Users } from "../db/models/user.model.js";
import type { Constants } from "../plugins/constants.plugin.js";
import { clock } from "./clock.js";
import { ApiError } from "./http.js";
import { type MediaStore, signMediaView } from "./storage.js";

export interface ChatMember {
  id: string;
  name: string;
  age: number;
  profile: IProfile;
}

const calendarFormatters = new Map<string, Intl.DateTimeFormat>();

export function calendarDate(now: Date, { ageTimeZone }: Constants["profile"]) {
  let formatter = calendarFormatters.get(ageTimeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: ageTimeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    calendarFormatters.set(ageTimeZone, formatter);
  }
  const parts = formatter.formatToParts(now);
  const year = parts.find(({ type }) => type === "year")?.value;
  const month = parts.find(({ type }) => type === "month")?.value;
  const day = parts.find(({ type }) => type === "day")?.value;
  return `${year}-${month}-${day}`;
}

export function memberAge(dateOfBirth: string, today: string) {
  const age = Number(today.slice(0, 4)) - Number(dateOfBirth.slice(0, 4));
  return age - Number(today.slice(5) < dateOfBirth.slice(5));
}

function birthDateAge(dateOfBirth: string | undefined, now: Date, profile: Constants["profile"]) {
  if (
    typeof dateOfBirth !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) ||
    dateOfBirth.startsWith("0000")
  ) {
    return;
  }
  const date = new Date(`${dateOfBirth}T00:00:00.000Z`);
  if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== dateOfBirth) return;
  return memberAge(dateOfBirth, calendarDate(now, profile));
}

export function adultMemberAge(
  dateOfBirth: string | undefined,
  now: Date,
  profile: Constants["profile"],
) {
  const age = birthDateAge(dateOfBirth, now, profile);
  return age !== undefined && age >= profile.minAge ? age : undefined;
}

export function validateBirthDate(
  dateOfBirth: string | undefined,
  now: Date,
  profile: Constants["profile"],
) {
  const age = birthDateAge(dateOfBirth, now, profile);
  if (age === undefined || age < 0) throw new ApiError(422, "INVALID_BIRTH_DATE");
  if (age < profile.minAge) throw new ApiError(422, "ADULT_REQUIRED");
}

export async function approvedMember(
  user: Pick<AuthenticatedUser, "_id" | "name" | "role" | "status" | "dateOfBirth">,
  now: Date,
  settings: Constants["profile"],
  session?: ClientSession,
): Promise<ChatMember | null> {
  if (user.role !== "member" || user.status !== "approved") return null;
  const age = adultMemberAge(user.dateOfBirth, now, settings);
  if (age === undefined) return null;

  const id = user._id.toHexString();
  const profile = await Profile.findById(id, null, { session }).lean();
  return profile ? { id, name: user.name, age, profile } : null;
}

export type PeerSummary = {
  id: string;
  name: string;
  age?: number;
  photoUrl?: string;
  photoExpiresAt?: string;
};

export type SignedPhotoView = {
  url: string;
  expiresAt: string;
};

async function loadAttachedOwnersByAssetId(
  ids: readonly Types.ObjectId[],
  kind: "profile" | "gallery",
  session?: ClientSession,
) {
  if (!ids.length) return new Map<string, string>();
  const attached = await MediaAsset.find(
    { _id: { $in: ids }, kind, state: "attached" },
    { _id: 1, ownerId: 1 },
    { session },
  ).lean();
  return new Map(attached.map((asset) => [asset._id.toHexString(), asset.ownerId] as const));
}

export async function signProfilePhotos(
  owners: ReadonlyArray<{ id: string; profilePicture?: Types.ObjectId | null }>,
  storage: MediaStore,
  session?: ClientSession,
) {
  const withPhoto = owners.flatMap((entry) =>
    entry.profilePicture ? [{ id: entry.id, photoId: entry.profilePicture }] : [],
  );
  if (!withPhoto.length) return new Map<string, SignedPhotoView>();
  const attachedOwners = await loadAttachedOwnersByAssetId(
    withPhoto.map(({ photoId }) => photoId),
    "profile",
    session,
  );
  const now = clock.now();
  const entries = await Promise.all(
    withPhoto.map(async ({ id, photoId }) => {
      if (attachedOwners.get(photoId.toHexString()) !== id) return null;
      const signed = await signMediaView(storage, photoId, "profile", now);
      return [id, { url: signed.url, expiresAt: signed.expiresAt }] as const;
    }),
  );
  return new Map(entries.filter((entry) => entry !== null));
}

export async function signGalleryPhotos(
  owners: ReadonlyArray<{ id: string; media?: readonly Types.ObjectId[] }>,
  storage: MediaStore,
  session?: ClientSession,
): Promise<Map<string, SignedPhotoView[]>> {
  const allIds = owners.flatMap((owner) => owner.media ?? []);
  if (!allIds.length) return new Map();
  const attachedOwners = await loadAttachedOwnersByAssetId(allIds, "gallery", session);
  const now = clock.now();
  const entries = await Promise.all(
    owners.map(async ({ id, media = [] }) => {
      const validIds = media.filter((photoId) => attachedOwners.get(photoId.toHexString()) === id);
      const signed = await Promise.all(
        validIds.map((photoId) => signMediaView(storage, photoId, "gallery", now)),
      );
      return [id, signed.map(({ url, expiresAt }) => ({ url, expiresAt }))] as const;
    }),
  );
  return new Map(entries);
}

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

export async function loadChatMemberSummaries(
  ids: readonly string[],
  settings: Constants["profile"],
  storage: MediaStore,
  session?: ClientSession,
): Promise<Map<string, PeerSummary>> {
  const uniqueIds = [...new Set(ids)];
  const objectIds = uniqueIds.flatMap((id) =>
    Types.ObjectId.isValid(id) ? [new Types.ObjectId(id)] : [],
  );
  if (!uniqueIds.length) return new Map();

  const normalizedIds = objectIds.map((objectId) => objectId.toHexString());
  const [users, profiles] = await Promise.all([
    objectIds.length
      ? Users.find(
          { _id: { $in: objectIds } },
          { session, projection: { _id: 1, name: 1, role: 1, status: 1, dateOfBirth: 1 } },
        ).toArray()
      : [],
    normalizedIds.length
      ? Profile.find({ _id: { $in: normalizedIds } }, { _id: 1, profilePicture: 1 }, { session })
          .lean()
      : [],
  ]);

  const now = clock.now();
  const userById = new Map(users.map((user) => [user._id.toHexString(), user] as const));
  const profileById = new Map(profiles.map((profile) => [profile._id, profile] as const));
  const approvedOwners: Array<{
    id: string;
    name: string;
    age: number;
    profilePicture?: Types.ObjectId | null;
  }> = [];

  for (const id of uniqueIds) {
    const normalizedId = Types.ObjectId.isValid(id)
      ? new Types.ObjectId(id).toHexString()
      : undefined;
    const user = normalizedId ? userById.get(normalizedId) : undefined;
    if (user?.role !== "member" || user?.status !== "approved") continue;
    const age = adultMemberAge(user.dateOfBirth, now, settings);
    if (age === undefined) continue;
    const profile = profileById.get(user._id.toHexString());
    if (!profile) continue;
    approvedOwners.push({
      id: user._id.toHexString(),
      name: user.name,
      age,
      profilePicture: profile.profilePicture,
    });
  }

  const photos = await signProfilePhotos(approvedOwners, storage, session);
  const approvedById = new Map(approvedOwners.map((owner) => [owner.id, owner] as const));
  const summaries = new Map<string, PeerSummary>();
  for (const id of uniqueIds) {
    const normalizedId = Types.ObjectId.isValid(id)
      ? new Types.ObjectId(id).toHexString()
      : undefined;
    const userExists = Boolean(normalizedId && userById.has(normalizedId));
    if (!userExists || !normalizedId) {
      summaries.set(id, { id, name: "Deleted member" });
      continue;
    }
    const approved = approvedById.get(normalizedId);
    if (!approved) {
      summaries.set(id, { id, name: "Unavailable member" });
      continue;
    }
    const photo = photos.get(normalizedId);
    summaries.set(id, {
      id,
      name: approved.name,
      age: approved.age,
      photoUrl: photo?.url,
      photoExpiresAt: photo?.expiresAt,
    });
  }
  return summaries;
}

export async function loadChatMemberSummary(
  id: string,
  profile: Constants["profile"],
  storage: MediaStore,
  session?: ClientSession,
): Promise<PeerSummary> {
  const summaries = await loadChatMemberSummaries([id], profile, storage, session);
  return summaries.get(id) ?? { id, name: "Deleted member" };
}

export function matchesDiscoverPreferences(viewer: ChatMember, target: ChatMember) {
  return (
    viewer.id !== target.id &&
    !!target.profile.gender &&
    !!viewer.profile.preferences?.genders.includes(target.profile.gender)
  );
}
