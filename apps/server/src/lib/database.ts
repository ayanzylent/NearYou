import mongoose from "mongoose";
import { models } from "../db/models/index.js";
import type { AuthUserDocument } from "../plugins/auth.js";

export async function openDatabase(uri: string) {
  const { connection } = await mongoose.connect(uri);
  const db = connection.getClient().db();
  return { connection, db, models, users: db.collection<AuthUserDocument>("user") };
}

export type Database = Awaited<ReturnType<typeof openDatabase>>;
