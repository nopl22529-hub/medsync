import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { ArrowLeft, Mail, MapPin, MessageCircle, Phone, Send } from "lucide-react";
import { api, apiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Empty, ErrorBox, Loading } from "../components/Layout";

interface OrgContact {
  id: number; name: string; type: string;
  city: string | null; phone: string | null; email: string | null;
}
interface Conversation {
  id: number; other_org: OrgContact; order_id: number | null;
  last_message: { body: string; created_at: string; sender_org_id: number } | null;
  unread_count: number; updated_at: string;
}
interface ChatMessage {
  id: number; conversation_id: number; sender_org_id: number; sender_user_id: number;
  sender_name: string | null; body: string; created_at: string; read_at: string | null;
}

function fmtTime(iso: string) {
  const d = new Date(iso.endsWith("Z") || iso.includes("+") ? iso : `${iso}Z`);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function ContactLine({ org }: { org: OrgContact }) {
  const parts: { icon: typeof Phone; text: string }[] = [];
  if (org.phone) parts.push({ icon: Phone, text: org.phone });
  if (org.email) parts.push({ icon: Mail, text: org.email });
  if (org.city) parts.push({ icon: MapPin, text: org.city });
  if (parts.length === 0) return null;
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {parts.map((p, i) => (
        <span key={i} className="inline-flex items-center gap-1.5">
          <p.icon size={13} className="text-teal-bright" aria-hidden="true" />{p.text}
        </span>
      ))}
    </span>
  );
}

export default function MessagesPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [conversations, setConversations] = useState<Conversation[] | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(() => {
    const c = Number(searchParams.get("c"));
    return Number.isFinite(c) && c > 0 ? c : null;
  });
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const myOrgId = user?.organization_id ?? null;

  const selected = conversations?.find((c) => c.id === selectedId) ?? null;

  async function loadAll() {
    try {
      const r = await api.get("/messages/conversations");
      setConversations(r.data as Conversation[]);
    } catch (e) { setErr(apiError(e)); }
    if (selectedId) {
      try {
        const r = await api.get(`/messages/conversations/${selectedId}/messages`);
        setMessages(r.data as ChatMessage[]);
      } catch (e) { setErr(apiError(e)); }
    }
  }

  useEffect(() => {
    loadAll();
    const id = setInterval(loadAll, 10000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  function select(id: number | null) {
    setSelectedId(id);
    setMessages([]);
    setSearchParams(id ? { c: String(id) } : {});
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body || !selectedId || sending) return;
    setSending(true); setErr("");
    try {
      const r = await api.post(`/messages/conversations/${selectedId}/messages`, { body });
      setMessages((m) => [...m, r.data as ChatMessage]);
      setDraft("");
      api.get("/messages/conversations").then((x) => setConversations(x.data as Conversation[])).catch(() => {});
    } catch (ex) { setErr(apiError(ex)); }
    finally { setSending(false); }
  }

  return (
    <div className="space-y-5">
      <header>
        <p className="eyebrow">{t("messages")}</p>
        <h1 className="page-title mt-1.5">{t("messages")}</h1>
        <p className="page-sub">{t("descMessages")}</p>
      </header>
      {err && <ErrorBox text={err} />}
      {conversations === null ? <Loading /> : conversations.length === 0 && !selectedId ? (
        <Empty text={t("noConversations")} />
      ) : (
        <div className="grid lg:grid-cols-[340px_1fr] gap-5 items-start">
          {/* ---------- Conversation list ---------- */}
          <div className={`card !p-0 overflow-hidden ${selected ? "hidden lg:block" : ""}`}>
            {conversations.length === 0 ? (
              <p className="text-sm text-paper/50 p-5">{t("noConversations")}</p>
            ) : (
              <ul className="divide-y divide-mint/[0.07]">
                {conversations.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => select(c.id)}
                      className={`w-full text-start px-4 py-3.5 transition hover:bg-paper/[0.04] ${c.id === selectedId ? "bg-teal-bright/10" : ""}`}
                      aria-current={c.id === selectedId ? "true" : undefined}
                    >
                      <span className="flex items-center gap-2">
                        <strong className="font-display text-paper truncate flex-1">{c.other_org.name}</strong>
                        {c.unread_count > 0 && (
                          <span className="min-w-5 h-5 px-1 grid place-items-center rounded-full bg-teal-bright text-onaccent text-[11px] font-bold shrink-0">
                            {c.unread_count > 99 ? "99+" : c.unread_count}
                          </span>
                        )}
                      </span>
                      <span className="block text-[11px] uppercase tracking-wider text-mint/50 mt-0.5">
                        {c.other_org.type.replaceAll("_", " ")}{c.order_id ? ` · #${c.order_id}` : ""}
                      </span>
                      {c.last_message && (
                        <span className={`block text-sm truncate mt-1 ${c.unread_count > 0 ? "text-paper font-medium" : "text-paper/55"}`}>
                          {c.last_message.sender_org_id === myOrgId ? `${t("you")}: ` : ""}{c.last_message.body}
                        </span>
                      )}
                      <span className="block text-xs text-paper/40 mt-1">{fmtTime(c.updated_at)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* ---------- Thread ---------- */}
          <div className={`card !p-0 overflow-hidden flex-col h-[72vh] lg:h-[calc(100vh-240px)] ${selected ? "flex" : "hidden lg:flex"}`}>
            {!selected ? (
              <div className="flex-1 grid place-items-center p-8 text-center">
                <div>
                  <MessageCircle size={30} className="mx-auto text-mint/40" aria-hidden="true" />
                  <p className="text-sm text-paper/55 mt-3">{t("selectConversation")}</p>
                </div>
              </div>
            ) : (
              <>
                <div className="px-4 sm:px-5 py-3.5 border-b border-mint/10 flex items-center gap-3">
                  <button
                    type="button"
                    aria-label={t("back")}
                    className="lg:hidden grid place-items-center w-9 h-9 rounded-xl glass-quiet text-paper/85 shrink-0"
                    onClick={() => select(null)}
                  >
                    <ArrowLeft size={16} aria-hidden="true" />
                  </button>
                  <div className="min-w-0">
                    <div className="font-display font-semibold text-paper truncate">{selected.other_org.name}</div>
                    <div className="text-xs text-paper/55 mt-0.5"><ContactLine org={selected.other_org} /></div>
                  </div>
                </div>
                <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3" aria-live="polite">
                  {messages.length === 0 ? (
                    <p className="text-sm text-paper/50 text-center py-10">{t("noMessages")}</p>
                  ) : messages.map((m) => {
                    const mine = m.sender_org_id === myOrgId;
                    return (
                      <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                        <div className={`max-w-[82%] sm:max-w-[70%] rounded-2xl px-3.5 py-2.5 ${
                          mine
                            ? "bg-teal-brand/60 border border-teal-bright/30 text-paper"
                            : "bg-paper/[0.06] border border-mint/10 text-paper/85"
                        }`}>
                          {!mine && m.sender_name && (
                            <div className="text-[11px] font-semibold text-mint/80 mb-0.5">{m.sender_name}</div>
                          )}
                          <p className="text-sm whitespace-pre-wrap break-words">{m.body}</p>
                          <div className={`text-[10px] mt-1 ${mine ? "text-paper/55" : "text-paper/40"}`}>{fmtTime(m.created_at)}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <form onSubmit={send} className="border-t border-mint/10 p-3 flex gap-2">
                  <input
                    className="input flex-1"
                    placeholder={t("typeMessage")}
                    value={draft}
                    maxLength={2000}
                    onChange={(e) => setDraft(e.target.value)}
                    aria-label={t("typeMessage")}
                  />
                  <button className="btn-primary !px-4" disabled={!draft.trim() || sending} aria-label={t("send")}>
                    <Send size={16} aria-hidden="true" />
                    <span className="hidden sm:inline">{t("send")}</span>
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
