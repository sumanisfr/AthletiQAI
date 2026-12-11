import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Check, Flag, MessageSquare, PlusCircle, Send, X } from "lucide-react";
import { io } from "socket.io-client";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  EmptyState,
  PageTransition,
  inputClassName,
} from "@/components/ui/Primitives";
import { DashboardLayout } from "@/layouts/DashboardLayout";
import { useAuth } from "@/hooks/useAuth";
import { api, extractApiError, getAccessToken } from "@/services/api";

export function NetworkingPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [msgInput, setMsgInput] = useState("");
  const [infoMsg, setInfoMsg] = useState("");
  const [error, setError] = useState("");

  const connQuery = useQuery({
    queryKey: ["connections"],
    queryFn: async () => (await api.get("/connections")).data.data.connections,
  });

  const convQuery = useQuery({
    queryKey: ["conversations"],
    queryFn: async () => (await api.get("/conversations")).data.data.conversations,
  });

  const messagesQuery = useQuery({
    queryKey: ["messages", selectedConvId],
    queryFn: async () => (await api.get(`/conversations/${selectedConvId}/messages`)).data.data.messages,
    enabled: Boolean(selectedConvId),
  });

  useEffect(() => {
    const token = getAccessToken();
    if (!token || !selectedConvId) return;
    const socket = io("/", { auth: { token } });
    socket.emit("join_conversation", selectedConvId);
    socket.on("message", () => {
      void qc.invalidateQueries({ queryKey: ["messages", selectedConvId] });
    });
    return () => {
      socket.disconnect();
    };
  }, [selectedConvId, qc]);

  const handleDecision = async (connId: string, status: "accepted" | "declined" | "blocked") => {
    setError("");
    setInfoMsg("");
    try {
      await api.patch(`/connections/${connId}`, { status });
      setInfoMsg(`Connection updated to ${status}.`);
      await qc.invalidateQueries({ queryKey: ["connections"] });
      await qc.invalidateQueries({ queryKey: ["conversations"] });
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConvId || !msgInput.trim()) return;
    setError("");
    try {
      await api.post(`/conversations/${selectedConvId}/messages`, { content: msgInput });
      setMsgInput("");
      await qc.invalidateQueries({ queryKey: ["messages", selectedConvId] });
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleReportConversation = async () => {
    if (!selectedConvId) return;
    setError("");
    try {
      await api.post("/user-reports", {
        targetType: "message",
        targetId: selectedConvId,
        reason: "User reported thread for safety review",
      });
      setInfoMsg("Conversation flagged for moderator review.");
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  return (
    <DashboardLayout>
      <PageTransition className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold">Connections & messaging</h1>
          <p className="text-sm text-[#64748B] dark:text-[#A4B7CE]">
            Consent-gated direct threads with rate limits, blocking, and moderation reporting.
          </p>
        </div>

        {error && <AlertBanner type="error" message={error} />}
        {infoMsg && <AlertBanner type="success" message={infoMsg} />}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Connections List */}
          <Card className="space-y-3 lg:col-span-4">
            <h2 className="font-display text-base font-bold">Connections</h2>
            {(connQuery.data ?? []).length === 0 ? (
              <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                No connection requests yet.
              </p>
            ) : (
              (connQuery.data ?? []).map(
                (c: {
                  _id: string;
                  status: string;
                  requesterId: { _id: string; fullName: string; role: string };
                  recipientId: { _id: string; fullName: string; role: string };
                  message?: string;
                }) => {
                  const isRecipient = c.recipientId?._id === user?.id;
                  const other = isRecipient ? c.requesterId : c.recipientId;
                  return (
                    <div
                      key={c._id}
                      className="rounded-xl border border-[#CBD5E1] p-3 text-xs dark:border-[#2C4057] dark:bg-[#0B1322]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold">{other?.fullName}</span>
                        <Badge
                          tone={
                            c.status === "accepted"
                              ? "emerald"
                              : c.status === "pending"
                                ? "amber"
                                : "red"
                          }
                        >
                          {c.status}
                        </Badge>
                      </div>
                      <p className="text-[#64748B] dark:text-[#A4B7CE]">{other?.role}</p>
                      {c.message && (
                        <p className="mt-1 italic text-[#64748B] dark:text-[#A4B7CE]">{c.message}</p>
                      )}
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {c.status === "pending" && isRecipient && (
                          <>
                            <Button size="sm" onClick={() => handleDecision(c._id, "accepted")}>
                              <Check className="h-3 w-3" /> Accept
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleDecision(c._id, "declined")}
                            >
                              <X className="h-3 w-3" /> Decline
                            </Button>
                          </>
                        )}
                        {c.status === "accepted" && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleDecision(c._id, "blocked")}
                          >
                            <Ban className="h-3 w-3" /> Block
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                }
              )
            )}
          </Card>

          {/* Conversations & Real-Time Chat */}
          <Card className="space-y-4 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CBD5E1] pb-3 dark:border-[#2C4057]">
              <div className="flex flex-wrap gap-2">
                {(convQuery.data ?? []).length === 0 ? (
                  <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                    Accept a connection request to unlock secure messaging.
                  </p>
                ) : (
                  (convQuery.data ?? []).map(
                    (conv: {
                      _id: string;
                      participants: Array<{ _id: string; fullName: string }>;
                    }) => {
                      const other = conv.participants.find((p) => p._id !== user?.id);
                      return (
                        <Button
                          key={conv._id}
                          size="sm"
                          variant={selectedConvId === conv._id ? "primary" : "outline"}
                          onClick={() => setSelectedConvId(conv._id)}
                        >
                          <MessageSquare className="h-3.5 w-3.5" />{" "}
                          {other?.fullName ?? "Conversation"}
                        </Button>
                      );
                    }
                  )
                )}
              </div>
              {selectedConvId && (
                <Button size="sm" variant="ghost" onClick={handleReportConversation}>
                  <Flag className="h-3.5 w-3.5" /> Report
                </Button>
              )}
            </div>

            {selectedConvId ? (
              <>
                <div className="max-h-72 space-y-2 overflow-y-auto rounded-xl border border-[#CBD5E1] bg-slate-50 p-3 dark:border-[#2C4057] dark:bg-[#0B1322]">
                  {(messagesQuery.data ?? []).map(
                    (m: { _id: string; senderId: string; content: string; createdAt: string }) => {
                      const mine = m.senderId === user?.id;
                      return (
                        <div
                          key={m._id}
                          className={`max-w-md rounded-xl px-3.5 py-2 text-sm ${
                            mine
                              ? "ml-auto bg-[#087E59] text-white dark:bg-[#44E6B3] dark:text-[#0B1322]"
                              : "bg-white text-[#15283B] dark:bg-[#142235] dark:text-[#EAF1FA]"
                          }`}
                        >
                          <p>{m.content}</p>
                          <p className="mt-1 text-[10px] opacity-75">
                            {new Date(m.createdAt).toLocaleTimeString()}
                          </p>
                        </div>
                      );
                    }
                  )}
                </div>
                <form onSubmit={handleSend} className="flex gap-2">
                  <input
                    value={msgInput}
                    onChange={(e) => setMsgInput(e.target.value)}
                    placeholder="Write a message"
                    className="flex-1 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm dark:border-[#2C4057] dark:bg-[#0B1322]"
                  />
                  <Button type="submit">
                    <Send className="h-4 w-4" /> Send
                  </Button>
                </form>
              </>
            ) : (
              <EmptyState
                title="Select a conversation"
                description="Choose an active connection thread above to inspect history and send messages."
              />
            )}
          </Card>
        </div>
      </PageTransition>
    </DashboardLayout>
  );
}

export function OpportunitiesPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [sportFilter, setSportFilter] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [opportunityType, setOpportunityType] = useState("trial");
  const [sport, setSport] = useState("athletics");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [deadline, setDeadline] = useState("2027-02-01");
  const [eventDate, setEventDate] = useState("2027-02-15");
  const [description, setDescription] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const oppsQuery = useQuery({
    queryKey: ["opportunities", sportFilter],
    queryFn: async () =>
      (await api.get(`/opportunities${sportFilter ? `?sport=${sportFilter}` : ""}`)).data.data
        .opportunities,
  });

  const myAppsQuery = useQuery({
    queryKey: ["my-applications"],
    queryFn: async () => (await api.get("/my-applications")).data.data.applications,
    enabled: user?.role === "athlete",
  });

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMsg("");
    try {
      await api.post("/opportunities", {
        title,
        opportunityType,
        sport,
        city,
        state,
        deadline: new Date(deadline).toISOString(),
        eventDate: new Date(eventDate).toISOString(),
        description,
      });
      setMsg("Opportunity published!");
      setShowCreate(false);
      setTitle("");
      setDescription("");
      await qc.invalidateQueries({ queryKey: ["opportunities"] });
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleApply = async (oppId: string) => {
    setError("");
    setMsg("");
    try {
      await api.post(`/opportunities/${oppId}/applications`, {
        coverNote: "Submitting my verified AthletiQ AI sports profile for consideration.",
      });
      setMsg("Application submitted!");
      await qc.invalidateQueries({ queryKey: ["my-applications"] });
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const myApps = myAppsQuery.data ?? [];
  const appliedIds = new Set(
    myApps.map((a: { opportunityId?: { _id?: string } }) => a.opportunityId?._id)
  );

  return (
    <DashboardLayout>
      <PageTransition className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold">Trials & opportunities</h1>
            <p className="text-sm text-[#64748B] dark:text-[#A4B7CE]">
              Seeded opportunities are labeled synthetic; verified organizers can publish real trials.
            </p>
          </div>
          {["coach", "organization", "admin"].includes(user?.role ?? "") && (
            <Button onClick={() => setShowCreate((v) => !v)}>
              <PlusCircle className="h-4 w-4" /> Publish trial
            </Button>
          )}
        </div>

        {/* Sport filter pills */}
        <div className="flex flex-wrap gap-2">
          {[
            ["", "All sports"],
            ["cricket", "Cricket"],
            ["football", "Football"],
            ["basketball", "Basketball"],
            ["athletics", "Athletics"],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSportFilter(key)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                sportFilter === key
                  ? "bg-[#087E59] text-white dark:bg-[#44E6B3] dark:text-[#0B1322]"
                  : "border border-[#CBD5E1] bg-white text-[#64748B] dark:border-[#2C4057] dark:bg-[#142235] dark:text-[#A4B7CE]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {error && <AlertBanner type="error" message={error} />}
        {msg && <AlertBanner type="success" message={msg} />}

        {showCreate && (
          <Card>
            <form onSubmit={handlePublish} className="grid gap-3 sm:grid-cols-2">
              <input
                required
                placeholder="Title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={inputClassName}
              />
              <select
                value={opportunityType}
                onChange={(e) => setOpportunityType(e.target.value)}
                className={inputClassName}
              >
                <option value="trial">Selection Trial</option>
                <option value="academy_admission">Academy Admission</option>
                <option value="training_camp">Training Camp</option>
                <option value="scholarship">Scholarship</option>
              </select>
              <select value={sport} onChange={(e) => setSport(e.target.value)} className={inputClassName}>
                <option value="athletics">Athletics</option>
                <option value="cricket">Cricket</option>
                <option value="football">Football</option>
                <option value="basketball">Basketball</option>
              </select>
              <input
                placeholder="City"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className={inputClassName}
              />
              <input
                placeholder="State"
                value={state}
                onChange={(e) => setState(e.target.value)}
                className={inputClassName}
              />
              <input
                type="date"
                aria-label="Deadline"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className={inputClassName}
              />
              <input
                type="date"
                aria-label="Event Date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className={inputClassName}
              />
              <textarea
                required
                rows={2}
                placeholder="Eligibility and schedule details..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={`sm:col-span-2 ${inputClassName}`}
              />
              <Button type="submit">Publish Opportunity</Button>
            </form>
          </Card>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          {(oppsQuery.data ?? []).map(
            (o: {
              _id: string;
              title: string;
              organizerName: string;
              opportunityType: string;
              sport: string;
              city: string;
              state: string;
              deadline: string;
              description: string;
              isSyntheticDemo?: boolean;
            }) => (
              <Card key={o._id} className="flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex flex-wrap gap-2">
                    <Badge tone="emerald">{o.sport.toUpperCase()}</Badge>
                    <Badge tone="blue">{o.opportunityType.replace("_", " ")}</Badge>
                    {o.isSyntheticDemo && <Badge tone="amber">Demo Listing</Badge>}
                  </div>
                  <h2 className="mt-2 font-display text-lg font-bold">{o.title}</h2>
                  <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                    {o.organizerName} • {o.city}, {o.state} • Deadline{" "}
                    {new Date(o.deadline).toLocaleDateString()}
                  </p>
                  <p className="mt-2 text-sm text-[#64748B] dark:text-[#A4B7CE]">
                    {o.description}
                  </p>
                </div>
                {user?.role === "athlete" && (
                  <div>
                    {appliedIds.has(o._id) ? (
                      <Badge tone="emerald">Applied</Badge>
                    ) : (
                      <Button size="sm" onClick={() => handleApply(o._id)}>
                        Apply with profile
                      </Button>
                    )}
                  </div>
                )}
              </Card>
            )
          )}
        </div>

        {/* Blueprint Screen 19: My applications table */}
        {user?.role === "athlete" && myApps.length > 0 && (
          <Card>
            <h2 className="mb-3 font-display text-base font-bold">My applications</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#CBD5E1] text-[#64748B] dark:border-[#2C4057] dark:text-[#A4B7CE]">
                    <th className="py-2 pr-3">Opportunity</th>
                    <th className="py-2 pr-3">Sport</th>
                    <th className="py-2 pr-3">Submitted</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {myApps.map(
                    (app: {
                      _id: string;
                      status: string;
                      createdAt: string;
                      opportunityId?: { title?: string; sport?: string };
                    }) => (
                      <tr
                        key={app._id}
                        className="border-b border-slate-200/70 dark:border-[#2C4057]/60"
                      >
                        <td className="py-2 pr-3 font-medium">
                          {app.opportunityId?.title ?? "Trial"}
                        </td>
                        <td className="py-2 pr-3 uppercase">
                          {app.opportunityId?.sport ?? "—"}
                        </td>
                        <td className="py-2 pr-3">
                          {new Date(app.createdAt).toLocaleDateString()}
                        </td>
                        <td className="py-2">
                          <Badge tone={app.status === "selected" ? "emerald" : "blue"}>
                            {app.status.replace("_", " ")}
                          </Badge>
                        </td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </PageTransition>
    </DashboardLayout>
  );
}
