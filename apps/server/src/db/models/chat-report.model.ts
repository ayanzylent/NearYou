import { type Model, model, Schema, type Types } from "mongoose";
import type { Constants } from "../../plugins/constants.plugin.js";

export interface IChatReport {
  reporterId: string;
  reportedUserId: string;
  conversationId?: Types.ObjectId | null;
  messageId?: Types.ObjectId | null;
  reason: string;
  status: Constants["chatReports"]["statuses"][number];
  createdAt: Date;
  resolvedAt?: Date | null;
  resolvedById?: string | null;
}

export let ChatReport: Model<IChatReport>;

export function initializeChatReportModel({
  maxReasonLength,
  statuses,
}: Pick<Constants["chatReports"], "maxReasonLength" | "statuses">) {
  if (ChatReport) return ChatReport;

  const chatReportSchema = new Schema<IChatReport>(
    {
      reporterId: { type: String, required: true },
      reportedUserId: { type: String, required: true },
      conversationId: Schema.Types.ObjectId,
      messageId: Schema.Types.ObjectId,
      reason: { type: String, required: true, maxlength: maxReasonLength },
      status: { type: String, enum: statuses, required: true, default: "open" },
      createdAt: { type: Date, required: true },
      resolvedAt: Date,
      resolvedById: String,
    },
    { collection: "chat_reports", versionKey: false },
  );

  chatReportSchema.index({ status: 1, createdAt: 1, _id: 1 });

  ChatReport = model<IChatReport>("ChatReport", chatReportSchema);
  return ChatReport;
}
