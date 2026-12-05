import mongoose, { Types } from "mongoose";
import { ChatConversation, ChatMessage, chatPairKey } from "../../db/models/chat.model.js";
import { ChatReport, type IChatReport } from "../../db/models/chat-report.model.js";
import { Users } from "../../db/models/user.model.js";
import { clock } from "../../lib/clock.js";
import { ApiError } from "../../lib/http.js";
import { loadChatMember, matchesDiscoverPreferences } from "../../lib/member-eligibility.js";
import { lockAccountActor } from "../../middleware/permissions.middleware.js";
import type { Constants } from "../../plugins/constants.plugin.js";
import type { ReportInput } from "./chat-reports.schema.js";

type Report = IChatReport & { _id: Types.ObjectId };
type ReportStatus = IChatReport["status"];

export async function createChatReport(
  reporterId: string,
  input: ReportInput,
  profile: Constants["profile"],
) {
  const reason = input.reason.trim();
  if (!reason) throw new ApiError(422, "REPORT_REASON_REQUIRED");
  if (reporterId === input.targetUserId) throw new ApiError(422, "CANNOT_REPORT_SELF");
  return mongoose.connection.transaction(async (session) => {
    const pair = await ChatConversation.findOne(
      { pairKey: chatPairKey(reporterId, input.targetUserId) },
      null,
      { session },
    ).lean();
    if (input.conversationId && !pair?._id.equals(input.conversationId)) {
      throw new ApiError(404, "CONVERSATION_NOT_FOUND");
    }
    let conversationId: Types.ObjectId | undefined;
    let messageId: Types.ObjectId | undefined;
    if (input.messageId) {
      const participant = pair?.participants.find(({ userId }) => userId === reporterId);
      if (!pair?.firstOpenedAt || !participant) throw new ApiError(404, "MESSAGE_NOT_FOUND");
      const message = await ChatMessage.findOne(
        {
          _id: input.messageId,
          conversationId: pair._id,
          senderId: input.targetUserId,
          seq: { $gt: participant.clearedThroughSeq },
        },
        { _id: 1 },
        { session },
      ).lean();
      if (!message) throw new ApiError(404, "MESSAGE_NOT_FOUND");
      messageId = message._id;
      conversationId = pair._id;
    } else if (pair?.firstOpenedAt || pair?.pendingInviteId) {
      conversationId = pair._id;
    } else {
      const reporter = await loadChatMember(reporterId, profile, session);
      const target = await loadChatMember(input.targetUserId, profile, session);
      if (
        pair?.state === "blocked" ||
        !reporter ||
        !target ||
        !matchesDiscoverPreferences(reporter, target)
      ) {
        throw new ApiError(404, "MEMBER_UNAVAILABLE");
      }
    }
    const report = new ChatReport({
      reporterId,
      reportedUserId: input.targetUserId,
      conversationId,
      messageId,
      reason,
      status: "open",
      createdAt: clock.now(),
    });
    await report.save({ session });
    return { id: report._id.toHexString() };
  });
}

function presentReport(report: Report) {
  return {
    id: report._id.toHexString(),
    reporterId: report.reporterId,
    targetUserId: report.reportedUserId,
    conversationId: report.conversationId?.toHexString(),
    messageId: report.messageId?.toHexString(),
    reason: report.reason,
    status: report.status,
    createdAt: report.createdAt.toISOString(),
    resolvedAt: report.resolvedAt?.toISOString(),
    resolvedById: report.resolvedById ?? undefined,
  };
}

export async function listChatReports(status: ReportStatus, limit: number, cursor?: string) {
  if (cursor && !/^[a-f0-9]{24}$/.test(cursor)) throw new ApiError(400, "INVALID_CURSOR");
  const anchor = cursor ? await ChatReport.findById(cursor).lean() : null;
  if (cursor && !anchor) throw new ApiError(400, "INVALID_CURSOR");
  const reports = await ChatReport.find({
    status,
    ...(anchor && {
      $or: [
        { createdAt: { $gt: anchor.createdAt } },
        { createdAt: anchor.createdAt, _id: { $gt: anchor._id } },
      ],
    }),
  })
    .sort({ createdAt: 1, _id: 1 })
    .limit(limit + 1)
    .lean();
  const page = reports.slice(0, limit);
  const messageIds = page.flatMap(({ messageId }) => (messageId ? [messageId] : []));
  const userIds = [
    ...new Set(page.flatMap((report) => [report.reporterId, report.reportedUserId])),
  ];
  const userObjectIds = userIds.flatMap((id) =>
    Types.ObjectId.isValid(id) ? [new Types.ObjectId(id)] : [],
  );
  const [messages, users] = await Promise.all([
    messageIds.length
      ? ChatMessage.find({ _id: { $in: messageIds } }, { text: 1, createdAt: 1 }).lean()
      : [],
    userObjectIds.length
      ? Users.find(
          { _id: { $in: userObjectIds } },
          { projection: { _id: 1, name: 1, status: 1 } },
        ).toArray()
      : [],
  ]);
  const evidence = new Map(
    messages.map((message) => [
      message._id.toHexString(),
      { text: message.text, createdAt: message.createdAt.toISOString() },
    ]),
  );
  const userById = new Map(users.map((user) => [user._id.toHexString(), user] as const));
  return {
    items: page.map((report) => {
      const reporter = userById.get(report.reporterId);
      const target = userById.get(report.reportedUserId);
      return {
        ...presentReport(report),
        reporter: reporter ? { id: report.reporterId, name: reporter.name } : undefined,
        targetUser: target
          ? {
              id: report.reportedUserId,
              name: target.name,
              status: target.status ?? "active",
            }
          : undefined,
        message: report.messageId ? evidence.get(report.messageId.toHexString()) : undefined,
      };
    }),
    nextCursor: reports.length > limit ? page.at(-1)?._id.toHexString() : undefined,
  };
}

export async function countOpenReports() {
  const open = await ChatReport.countDocuments({ status: "open" });
  return { open };
}

export async function resolveChatReport(
  reportId: string,
  actorId: string,
  account: Constants["account"],
) {
  return mongoose.connection.transaction(async (session) => {
    await lockAccountActor(actorId, session, account, "staff", "admin");
    const updated = await ChatReport.findOneAndUpdate(
      { _id: reportId, status: "open" },
      { $set: { status: "resolved", resolvedAt: clock.now(), resolvedById: actorId } },
      { session, returnDocument: "after", runValidators: true },
    ).lean();
    const report =
      updated ??
      (await ChatReport.findOne({ _id: reportId, status: "resolved" }).session(session).lean());
    if (!report?.resolvedAt) throw new ApiError(404, "REPORT_NOT_FOUND");
    return {
      id: report._id.toHexString(),
      status: "resolved" as const,
      resolvedAt: report.resolvedAt.toISOString(),
    };
  });
}
