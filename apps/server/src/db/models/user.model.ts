import mongoose, { type Types } from "mongoose";
import type { AccountStatus, Role } from "../../plugins/constants.plugin.js";

export interface AuthUserDocument {
  name: string;
  email?: string;
  emailVerified?: boolean;
  updatedAt: Date;
  dateOfBirth?: string;
  role: Role;
  status?: AccountStatus;
  onboardingMutationVersion?: number;
}

export type AuthenticatedUser = AuthUserDocument & { _id: Types.ObjectId };

export const Users = mongoose.connection.collection<AuthUserDocument>("user");
