import type { Server as SocketIOServer } from "socket.io";
import { AuditLogModel } from "../models/User.js";
import { NotificationModel } from "../models/DiscoveryAndNetworking.js";

let ioInstance: SocketIOServer | null = null;

export function setSocketIO(io: SocketIOServer): void {
  ioInstance = io;
}

export function getSocketIO(): SocketIOServer | null {
  return ioInstance;
}

export async function recordAudit(params: {
  actorId?: string | null;
  actorRole?: string;
  action: string;
  targetType: string;
  targetId?: string;
  details?: Record<string, unknown>;
  correlationId?: string;
  ipAddress?: string;
}): Promise<void> {
  await AuditLogModel.create({
    actorId: params.actorId ?? null,
    actorRole: params.actorRole ?? "system",
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId,
    details: params.details ?? {},
    correlationId: params.correlationId,
    ipAddress: params.ipAddress,
  });
}

export async function pushNotification(params: {
  userId: string;
  type: string;
  title: string;
  body: string;
  link?: string;
}): Promise<void> {
  const doc = await NotificationModel.create({
    userId: params.userId,
    type: params.type,
    title: params.title,
    body: params.body,
    link: params.link ?? "",
    read: false,
  });

  if (ioInstance) {
    ioInstance.to(`user:${params.userId}`).emit("notification", {
      id: doc._id.toString(),
      type: doc.type,
      title: doc.title,
      body: doc.body,
      link: doc.link,
      read: false,
      createdAt: doc.createdAt,
    });
  }
}
