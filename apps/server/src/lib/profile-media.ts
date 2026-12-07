import { type ClientSession, Types } from "mongoose";
import { MediaAsset } from "../db/models/media-asset.model.js";
import { type IProfile, Profile } from "../db/models/profile.model.js";
import { claimReadyAssets, queueAssetRemovals } from "../modules/media/media.service.js";
import { attachedPhoto } from "../modules/profile-review/profile-review.service.js";
import { ApiError } from "./http.js";
import { type MediaStore, signMediaView } from "./storage.js";

/** Verifies attached profile and gallery assets and returns quantized presigned GET views. */
export async function signAttachedProfileMedia({
  ownerId,
  profilePicture,
  media = [],
  storage,
  now,
  session,
  trustAttached = false,
}: {
  ownerId: string;
  profilePicture?: Types.ObjectId | null;
  media?: readonly Types.ObjectId[];
  storage: MediaStore;
  now: Date;
  session?: ClientSession;
  trustAttached?: boolean;
}) {
  const hasProfilePicture = Boolean(
    profilePicture &&
      (trustAttached ||
        (await MediaAsset.exists({
          _id: profilePicture,
          ...attachedPhoto(ownerId, "profile"),
        }).session(session ?? null))),
  );
  let visibleGalleryIds = [...media];
  if (media.length && !trustAttached) {
    const verifiedGallery = await MediaAsset.find(
      { _id: { $in: media }, ...attachedPhoto(ownerId, "gallery") },
      { _id: 1 },
      { session },
    ).lean();
    const verifiedSet = new Set(verifiedGallery.map(({ _id }) => _id.toHexString()));
    visibleGalleryIds = media.filter((id) => verifiedSet.has(id.toHexString()));
  }
  const [profilePictureView, mediaViews] = await Promise.all([
    hasProfilePicture && profilePicture
      ? signMediaView(storage, profilePicture, "profile", now)
      : undefined,
    Promise.all(visibleGalleryIds.map((id) => signMediaView(storage, id, "gallery", now))),
  ]);
  return { hasProfilePicture, profilePictureView, mediaViews };
}

/** Atomically claims newly ready photos, queues removals for replaced media, and bumps revision. */
export async function applyProfilePhotoUpdates({
  ownerId,
  profile,
  profilePictureId,
  galleryIds,
  now,
  session,
}: {
  ownerId: string;
  profile: Pick<IProfile, "profilePicture" | "media" | "revision">;
  profilePictureId: string;
  galleryIds: readonly string[];
  now: Date;
  session: ClientSession;
}) {
  const requestedProfileId = new Types.ObjectId(profilePictureId);
  const currentProfileId = profile.profilePicture ?? undefined;
  if (currentProfileId?.equals(requestedProfileId)) {
    const exists = await MediaAsset.exists({
      _id: requestedProfileId,
      ...attachedPhoto(ownerId, "profile"),
    }).session(session);
    if (!exists) throw new ApiError(422, "INVALID_MEDIA");
  } else {
    const claimed = await claimReadyAssets(ownerId, "profile", [requestedProfileId], session);
    if (!claimed) throw new ApiError(422, "INVALID_MEDIA");
    if (currentProfileId) {
      await queueAssetRemovals(ownerId, "profile", [currentProfileId], now, session);
    }
  }

  const currentMedia = profile.media ?? [];
  const currentById = new Map(currentMedia.map((id) => [id.toHexString(), id] as const));
  const retainedIds: Types.ObjectId[] = [];
  const newGalleryIds: Types.ObjectId[] = [];
  const requestedSet = new Set(galleryIds);

  for (const id of galleryIds) {
    const existing = currentById.get(id);
    if (existing) retainedIds.push(existing);
    else newGalleryIds.push(new Types.ObjectId(id));
  }

  if (retainedIds.length > 0) {
    const attachedCount = await MediaAsset.countDocuments({
      _id: { $in: retainedIds },
      ...attachedPhoto(ownerId, "gallery"),
    }).session(session);
    if (attachedCount !== retainedIds.length) throw new ApiError(422, "INVALID_MEDIA");
  }
  if (newGalleryIds.length > 0) {
    const claimed = await claimReadyAssets(ownerId, "gallery", newGalleryIds, session);
    if (!claimed) throw new ApiError(422, "INVALID_MEDIA");
  }

  const removedGalleryIds = currentMedia.filter((id) => !requestedSet.has(id.toHexString()));
  await queueAssetRemovals(ownerId, "gallery", removedGalleryIds, now, session);

  const nextMediaIds = galleryIds.map((id) => new Types.ObjectId(id));
  const updated = await Profile.updateOne(
    { _id: ownerId, revision: profile.revision },
    {
      $set: { profilePicture: requestedProfileId, media: nextMediaIds },
      $inc: { revision: 1 },
    },
    { session, runValidators: true },
  );
  if (!updated.matchedCount) throw new ApiError(412, "STALE_REVISION");
}
