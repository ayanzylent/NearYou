import { type ClientSession, Types } from "mongoose";
import { type IProfile, Profile } from "../db/models/profile.model.js";
import { type AuthenticatedUser, Users } from "../db/models/user.model.js";
import type { Constants } from "../plugins/constants.plugin.js";
import { clock } from "./clock.js";
import { ApiError } from "./http.js";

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

export function discoverPhotoUrl(id: string) {
  return `/api/v1/discover/${id}/photo`;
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
    photoUrl: member.profile.profilePicture ? discoverPhotoUrl(id) : undefined,
  };
}

export function matchesDiscoverPreferences(viewer: ChatMember, target: ChatMember) {
  return (
    viewer.id !== target.id &&
    !!target.profile.gender &&
    !!viewer.profile.preferences?.genders.includes(target.profile.gender)
  );
}
