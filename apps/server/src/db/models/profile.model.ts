import { type Model, model, Schema, type Types } from "mongoose";
import type { Constants, Gender, Interest } from "../../plugins/constants.plugin.js";

interface IAgeRange {
  min: number;
  max: number;
}

interface IProfilePreferences {
  genders: Gender[];
  ageRange: IAgeRange;
}

export interface IProfile {
  _id: string;
  gender?: Gender | null;
  preferences?: IProfilePreferences | null;
  bio?: string | null;
  interests: Interest[];
  relationshipIntention?: Constants["profile"]["intentions"][number] | null;
  profilePicture?: Types.ObjectId | null;
  media: Types.ObjectId[];
  verificationSelfieId?: Types.ObjectId | null;
  revision: number;
  currentReviewId?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export let Profile: Model<IProfile>;

export function initializeProfileModel({
  genders,
  intentions,
  interests,
  maxGalleryImages,
  minAge,
  maxAge,
}: Pick<
  Constants["profile"],
  "genders" | "intentions" | "interests" | "maxGalleryImages" | "minAge" | "maxAge"
>) {
  if (Profile) return Profile;

  const objectId = Schema.Types.ObjectId;
  const ageRangeSchema = new Schema<IAgeRange>(
    {
      min: { type: Number, required: true, min: minAge, max: maxAge },
      max: { type: Number, required: true, min: minAge, max: maxAge },
    },
    { _id: false },
  );
  const preferencesSchema = new Schema<IProfilePreferences>(
    {
      genders: { type: [String], enum: genders, required: true },
      ageRange: { type: ageRangeSchema, required: true },
    },
    { _id: false },
  );

  const profileSchema = new Schema<IProfile>(
    {
      _id: { type: String, required: true },
      gender: { type: String, enum: genders },
      preferences: preferencesSchema,
      bio: String,
      interests: { type: [String], enum: interests, required: true, default: [] },
      relationshipIntention: { type: String, enum: intentions },
      profilePicture: objectId,
      media: {
        type: [objectId],
        required: true,
        default: [],
        validate: (ids: unknown[]) => ids.length <= maxGalleryImages,
      },
      verificationSelfieId: objectId,
      revision: { type: Number, required: true, default: 1 },
      currentReviewId: objectId,
    },
    { collection: "profiles", versionKey: false, timestamps: true },
  );

  profileSchema.index({ gender: 1, _id: 1 });

  Profile = model<IProfile>("Profile", profileSchema);
  return Profile;
}
