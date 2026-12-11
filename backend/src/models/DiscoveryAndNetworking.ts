import mongoose, { Schema, Document, Types } from "mongoose";

export interface IShortlist extends Document {
  ownerUserId: Types.ObjectId;
  name: string;
  sport?: string;
  description?: string;
}

const ShortlistSchema = new Schema<IShortlist>(
  {
    ownerUserId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true },
    sport: { type: String, default: "" },
    description: { type: String, default: "" },
  },
  { timestamps: true, collection: "shortlists" }
);

export const ShortlistModel = mongoose.model<IShortlist>("Shortlist", ShortlistSchema);

export interface IShortlistItem extends Document {
  shortlistId: Types.ObjectId;
  ownerUserId: Types.ObjectId;
  athleteId: Types.ObjectId;
  stage: "shortlisted" | "watching" | "trial_invited" | "selected";
  priority: "low" | "medium" | "high";
}

const ShortlistItemSchema = new Schema<IShortlistItem>(
  {
    shortlistId: { type: Schema.Types.ObjectId, ref: "Shortlist", required: true },
    ownerUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    athleteId: { type: Schema.Types.ObjectId, ref: "AthleteProfile", required: true },
    stage: {
      type: String,
      enum: ["shortlisted", "watching", "trial_invited", "selected"],
      default: "shortlisted",
    },
    priority: { type: String, enum: ["low", "medium", "high"], default: "medium" },
  },
  { timestamps: true, collection: "shortlist_items" }
);

ShortlistItemSchema.index({ shortlistId: 1, athleteId: 1 }, { unique: true });

export const ShortlistItemModel = mongoose.model<IShortlistItem>(
  "ShortlistItem",
  ShortlistItemSchema
);

export interface ISavedSearch extends Document {
  ownerUserId: Types.ObjectId;
  name: string;
  filters: Record<string, unknown>;
}

const SavedSearchSchema = new Schema<ISavedSearch>(
  {
    ownerUserId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true },
    filters: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true, collection: "saved_searches" }
);

export const SavedSearchModel = mongoose.model<ISavedSearch>("SavedSearch", SavedSearchSchema);

export interface IScoutingNote extends Document {
  authorUserId: Types.ObjectId;
  athleteId: Types.ObjectId;
  content: string;
  isPrivate: boolean;
}

const ScoutingNoteSchema = new Schema<IScoutingNote>(
  {
    authorUserId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    athleteId: { type: Schema.Types.ObjectId, ref: "AthleteProfile", required: true, index: true },
    content: { type: String, required: true, maxlength: 3000 },
    isPrivate: { type: Boolean, default: true },
  },
  { timestamps: true, collection: "scouting_notes" }
);

export const ScoutingNoteModel = mongoose.model<IScoutingNote>(
  "ScoutingNote",
  ScoutingNoteSchema
);

export interface IConnection extends Document {
  requesterId: Types.ObjectId;
  recipientId: Types.ObjectId;
  participants: Types.ObjectId[];
  status: "pending" | "accepted" | "declined" | "cancelled" | "blocked";
  message?: string;
  blockedByUserId?: Types.ObjectId | null;
}

const ConnectionSchema = new Schema<IConnection>(
  {
    requesterId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    recipientId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    participants: [{ type: Schema.Types.ObjectId, ref: "User" }],
    status: {
      type: String,
      enum: ["pending", "accepted", "declined", "cancelled", "blocked"],
      default: "pending",
      index: true,
    },
    message: { type: String, default: "", maxlength: 500 },
    blockedByUserId: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true, collection: "connections" }
);

ConnectionSchema.index({ requesterId: 1, recipientId: 1 }, { unique: true });

export const ConnectionModel = mongoose.model<IConnection>("Connection", ConnectionSchema);

export interface IConversation extends Document {
  participants: Types.ObjectId[];
  connectionId: Types.ObjectId;
  lastMessageAt: Date;
  lastMessagePreview: string;
}

const ConversationSchema = new Schema<IConversation>(
  {
    participants: [{ type: Schema.Types.ObjectId, ref: "User", required: true }],
    connectionId: { type: Schema.Types.ObjectId, ref: "Connection", required: true, unique: true },
    lastMessageAt: { type: Date, default: Date.now },
    lastMessagePreview: { type: String, default: "" },
  },
  { timestamps: true, collection: "conversations" }
);

ConversationSchema.index({ participants: 1 });

export const ConversationModel = mongoose.model<IConversation>(
  "Conversation",
  ConversationSchema
);

export interface IMessage extends Document {
  conversationId: Types.ObjectId;
  senderId: Types.ObjectId;
  content: string;
  readBy: Types.ObjectId[];
  createdAt: Date;
}

const MessageSchema = new Schema<IMessage>(
  {
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      index: true,
    },
    senderId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    content: { type: String, required: true, maxlength: 2000 },
    readBy: [{ type: Schema.Types.ObjectId, ref: "User" }],
  },
  { timestamps: true, collection: "messages" }
);

export const MessageModel = mongoose.model<IMessage>("Message", MessageSchema);

export interface IOpportunity extends Document {
  organizerUserId: Types.ObjectId;
  organizerName: string;
  organizerRole: string;
  title: string;
  opportunityType:
    | "trial"
    | "academy_admission"
    | "training_camp"
    | "competition"
    | "scholarship"
    | "recruitment";
  sport: string;
  state: string;
  city: string;
  eligibility: string;
  deadline: Date;
  eventDate: Date;
  description: string;
  contactMethod: string;
  isVerifiedOrganizer: boolean;
  isSyntheticDemo: boolean;
  status: "open" | "closed" | "archived";
}

const OpportunitySchema = new Schema<IOpportunity>(
  {
    organizerUserId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    organizerName: { type: String, required: true },
    organizerRole: { type: String, required: true },
    title: { type: String, required: true, trim: true },
    opportunityType: {
      type: String,
      enum: [
        "trial",
        "academy_admission",
        "training_camp",
        "competition",
        "scholarship",
        "recruitment",
      ],
      required: true,
    },
    sport: { type: String, required: true, index: true },
    state: { type: String, default: "" },
    city: { type: String, default: "" },
    eligibility: { type: String, default: "Open Adult" },
    deadline: { type: Date, required: true, index: true },
    eventDate: { type: Date, required: true },
    description: { type: String, required: true },
    contactMethod: { type: String, default: "In-platform application" },
    isVerifiedOrganizer: { type: Boolean, default: false },
    isSyntheticDemo: { type: Boolean, default: false },
    status: { type: String, enum: ["open", "closed", "archived"], default: "open", index: true },
  },
  { timestamps: true, collection: "opportunities" }
);

export const OpportunityModel = mongoose.model<IOpportunity>("Opportunity", OpportunitySchema);

export interface IApplication extends Document {
  opportunityId: Types.ObjectId;
  athleteId: Types.ObjectId;
  athleteUserId: Types.ObjectId;
  coverNote: string;
  status:
    | "applied"
    | "under_review"
    | "shortlisted"
    | "trial_invited"
    | "selected"
    | "rejected"
    | "withdrawn";
  reviewerNotes?: string;
}

const ApplicationSchema = new Schema<IApplication>(
  {
    opportunityId: { type: Schema.Types.ObjectId, ref: "Opportunity", required: true },
    athleteId: { type: Schema.Types.ObjectId, ref: "AthleteProfile", required: true },
    athleteUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    coverNote: { type: String, default: "", maxlength: 1500 },
    status: {
      type: String,
      enum: [
        "applied",
        "under_review",
        "shortlisted",
        "trial_invited",
        "selected",
        "rejected",
        "withdrawn",
      ],
      default: "applied",
    },
    reviewerNotes: { type: String, default: "" },
  },
  { timestamps: true, collection: "applications" }
);

ApplicationSchema.index({ opportunityId: 1, athleteUserId: 1 }, { unique: true });

export const ApplicationModel = mongoose.model<IApplication>("Application", ApplicationSchema);

export interface INotification extends Document {
  userId: Types.ObjectId;
  type: string;
  title: string;
  body: string;
  link?: string;
  read: boolean;
  createdAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: { type: String, required: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    link: { type: String, default: "" },
    read: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, collection: "notifications" }
);

export const NotificationModel = mongoose.model<INotification>(
  "Notification",
  NotificationSchema
);

export interface IUserReport extends Document {
  reporterUserId: Types.ObjectId;
  targetType: "user" | "performance_record" | "evidence_document" | "message";
  targetId: string;
  reason: string;
  details: string;
  status: "open" | "under_review" | "resolved" | "dismissed";
  moderatorId?: Types.ObjectId | null;
  resolutionNotes?: string;
}

const UserReportSchema = new Schema<IUserReport>(
  {
    reporterUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    targetType: {
      type: String,
      enum: ["user", "performance_record", "evidence_document", "message"],
      required: true,
    },
    targetId: { type: String, required: true },
    reason: { type: String, required: true },
    details: { type: String, default: "" },
    status: {
      type: String,
      enum: ["open", "under_review", "resolved", "dismissed"],
      default: "open",
      index: true,
    },
    moderatorId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    resolutionNotes: { type: String, default: "" },
  },
  { timestamps: true, collection: "user_reports" }
);

export const UserReportModel = mongoose.model<IUserReport>("UserReport", UserReportSchema);
