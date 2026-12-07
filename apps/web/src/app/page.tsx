'use client';

import React, { useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  Activity,
  Bot,
  BookOpen,
  Briefcase,
  Calendar,
  FileText,
  Inbox,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  QrCode,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { apiFetch, clearToken, getToken, setToken } from '@/lib/api';

type NavTab =
  | 'overview'
  | 'whatsapp'
  | 'inbox'
  | 'knowledge'
  | 'services'
  | 'leads'
  | 'appointments'
  | 'quotations'
  | 'playground'
  | 'rag'
  | 'settings'
  | 'health';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'whatsapp', label: 'WhatsApp', icon: QrCode },
  { id: 'inbox', label: 'Inbox', icon: Inbox },
  { id: 'knowledge', label: 'Knowledge Base', icon: BookOpen },
  { id: 'services', label: 'Services & Pricing', icon: Briefcase },
  { id: 'leads', label: 'Leads / CRM', icon: Users },
  { id: 'appointments', label: 'Appointments', icon: Calendar },
  { id: 'quotations', label: 'Quotations', icon: FileText },
  { id: 'playground', label: 'AI Playground', icon: Sparkles },
  { id: 'rag', label: 'RAG Testing', icon: Search },
  { id: 'settings', label: 'AI Settings', icon: Settings },
  { id: 'health', label: 'System Health', icon: Activity },
];

export default function DashboardPage() {
  const [token, setAuthToken] = useState<string | null>('direct-access');
  const [email, setEmail] = useState('admin@adhritverse.com');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [activeTab, setActiveTab] = useState<NavTab>('overview');

  // Live data states
  const [waState, setWaState] = useState<any>({ state: 'DISCONNECTED' });
  const [overview, setOverview] = useState<any>({});
  const [health, setHealth] = useState<any>(null);
  const [conversations, setConversations] = useState<any[]>([]);
  const [selectedConv, setSelectedConv] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [replyText, setReplyText] = useState('');
  const [knowledgeDocs, setKnowledgeDocs] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [leads, setLeads] = useState<any[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [quotations, setQuotations] = useState<any[]>([]);
  const [aiSettings, setAiSettings] = useState<any>(null);

  // Forms
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocContent, setNewDocContent] = useState('');
  const [playgroundPrompt, setPlaygroundPrompt] = useState('');
  const [playgroundResult, setPlaygroundResult] = useState<any>(null);
  const [ragQuery, setRagQuery] = useState('');
  const [ragResult, setRagResult] = useState<any>(null);

  useEffect(() => {
    const existing = getToken();
    if (existing) setAuthToken(existing);
  }, []);

  useEffect(() => {
    if (!token) return;
    const wsUrl = process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:4000';
    const socket: Socket = io(wsUrl, { auth: { token } });

    socket.on('whatsapp:state', (payload) => {
      setWaState((prev: any) => ({ ...prev, ...payload }));
    });

    socket.on('message:new', ({ conversationId, message }) => {
      setConversations((prev) =>
        prev.map((c) =>
          c._id === conversationId
            ? { ...c, lastMessagePreview: message.content, lastMessageAt: message.createdAt }
            : c
        )
      );
      setSelectedConv((curr: any) => {
        if (curr?._id === conversationId) {
          setMessages((m) => (m.some((x) => x._id === message._id) ? m : [...m, message]));
        }
        return curr;
      });
    });

    return () => {
      socket.disconnect();
    };
  }, [token]);

  useEffect(() => {
    if (!token) return;
    void loadTabData(activeTab);
  }, [token, activeTab]);

  async function loadTabData(tab: NavTab) {
    try {
      if (tab === 'overview') {
        const [ov, wa] = await Promise.all([
          apiFetch('/analytics/overview'),
          apiFetch('/whatsapp/status'),
        ]);
        setOverview(ov);
        setWaState(wa);
      } else if (tab === 'whatsapp') {
        setWaState(await apiFetch('/whatsapp/status'));
      } else if (tab === 'inbox') {
        setConversations(await apiFetch('/conversations'));
      } else if (tab === 'knowledge') {
        setKnowledgeDocs(await apiFetch('/knowledge'));
      } else if (tab === 'services') {
        setServices(await apiFetch('/services'));
      } else if (tab === 'leads') {
        setLeads(await apiFetch('/leads'));
      } else if (tab === 'appointments') {
        setAppointments(await apiFetch('/appointments'));
      } else if (tab === 'quotations') {
        setQuotations(await apiFetch('/quotations'));
      } else if (tab === 'settings') {
        setAiSettings(await apiFetch('/ai/settings'));
      } else if (tab === 'health') {
        setHealth(await apiFetch('/system/health'));
      }
    } catch (err) {
      console.error(err);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError('');
    try {
      const data = await apiFetch<{ token: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setToken(data.token);
      setAuthToken(data.token);
    } catch (err: any) {
      setLoginError(err.message);
    }
  }

  async function selectConversation(conv: any) {
    setSelectedConv(conv);
    const msgs = await apiFetch<any[]>(`/conversations/${conv._id}/messages`);
    setMessages(msgs);
  }

  async function sendManualReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedConv || !replyText.trim()) return;
    const msg = await apiFetch(`/conversations/${selectedConv._id}/reply`, {
      method: 'POST',
      body: JSON.stringify({ content: replyText }),
    });
    setMessages((prev) => (prev.some((x) => x._id === msg._id) ? prev : [...prev, msg]));
    setReplyText('');
  }

  async function changeMode(mode: 'AUTO' | 'REVIEW' | 'HUMAN') {
    if (!selectedConv) return;
    const updated = await apiFetch(`/conversations/${selectedConv._id}/mode`, {
      method: 'PATCH',
      body: JSON.stringify({ mode }),
    });
    setSelectedConv(updated);
  }

  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-primary px-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-md bg-white rounded-xl shadow-xl p-8 space-y-5 border border-slate-200"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center text-white">
              <Bot className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-primary">Adhritverse AI</h1>
              <p className="text-xs text-muted">WhatsApp Automation &amp; CRM Console</p>
            </div>
          </div>
          {loginError && (
            <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">
              {loginError}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-ink mb-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-accent"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink mb-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-accent"
              required
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 bg-primary hover:bg-secondary text-white rounded-lg text-sm font-medium transition"
          >
            Sign In
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-canvas">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col bg-primary text-white">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-white/10">
          <Bot className="w-6 h-6 text-accent" />
          <div>
            <div className="font-semibold text-sm">Adhritverse AI</div>
            <div className="text-[11px] text-slate-300">v3.0 Production</div>
          </div>
        </div>
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition ${
                  active ? 'bg-secondary text-white font-medium' : 'text-slate-300 hover:bg-white/5'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </nav>
        <div className="p-3 border-t border-white/10 text-xs text-slate-400">
          Adhritverse Admin
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 pb-16 md:pb-0">
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-primary capitalize">
            {NAV_ITEMS.find((n) => n.id === activeTab)?.label}
          </h2>
          <div className="flex items-center gap-3 text-xs">
            <span
              className={`px-2.5 py-1 rounded-md font-medium ${
                waState.state === 'CONNECTED'
                  ? 'bg-green-50 text-green-700 border border-green-200'
                  : 'bg-amber-50 text-amber-700 border border-amber-200'
              }`}
            >
              WhatsApp: {waState.state}
            </span>
          </div>
        </header>

        <div className="p-6 flex-1 overflow-y-auto">
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'Conversations', value: overview.totalConversations ?? 0 },
                { label: 'Total Messages', value: overview.totalMessages ?? 0 },
                { label: 'AI Responses', value: overview.aiResponses ?? 0 },
                { label: 'Total Leads', value: overview.totalLeads ?? 0 },
                { label: 'Qualified Leads', value: overview.qualifiedLeads ?? 0 },
                { label: 'Converted Leads', value: overview.convertedLeads ?? 0 },
                { label: 'Pending Quotations', value: overview.pendingQuotations ?? 0 },
                { label: 'Failed Messages', value: overview.failedMessages ?? 0 },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm"
                >
                  <div className="text-xs text-muted">{stat.label}</div>
                  <div className="text-2xl font-semibold text-primary mt-1">{stat.value}</div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'whatsapp' && (
            <div className="max-w-xl bg-white rounded-xl border border-slate-200 p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-primary">WhatsApp Web Connection</h3>
                  <p className="text-xs text-muted mt-0.5">
                    Scan the QR code using WhatsApp Linked Devices
                  </p>
                </div>
                <span className="text-xs font-medium px-2.5 py-1 rounded-md bg-slate-100 text-ink">
                  {waState.state}
                </span>
              </div>

              {waState.qrCode && (
                <div className="flex flex-col items-center p-4 bg-canvas rounded-xl border border-slate-200">
                  <img src={waState.qrCode} alt="WhatsApp QR" className="w-64 h-64 rounded-lg" />
                  <p className="text-xs text-muted mt-2">Scan with WhatsApp &rarr; Linked Devices</p>
                </div>
              )}

              {waState.phoneNumber && (
                <div className="text-sm bg-green-50 border border-green-200 rounded-lg p-3 text-green-800">
                  Connected Number: <strong>{waState.phoneNumber}</strong>
                </div>
              )}

              <div className="flex gap-3">
                <button
                  onClick={() => apiFetch('/whatsapp/connect', { method: 'POST' })}
                  className="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-secondary"
                >
                  Connect WhatsApp
                </button>
                <button
                  onClick={() => apiFetch('/whatsapp/reconnect', { method: 'POST' })}
                  className="px-4 py-2 bg-white border border-slate-300 text-ink rounded-lg text-sm font-medium hover:bg-slate-50"
                >
                  Reconnect
                </button>
                <button
                  onClick={() => apiFetch('/whatsapp/disconnect', { method: 'POST' })}
                  className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700"
                >
                  Disconnect
                </button>
              </div>
            </div>
          )}

          {activeTab === 'inbox' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-[calc(100vh-11rem)]">
              <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 overflow-y-auto">
                {conversations.length === 0 ? (
                  <div className="p-6 text-sm text-muted">No conversations yet.</div>
                ) : (
                  conversations.map((c) => (
                    <button
                      key={c._id}
                      onClick={() => selectConversation(c)}
                      className={`w-full text-left p-4 border-b border-slate-100 hover:bg-slate-50 ${
                        selectedConv?._id === c._id ? 'bg-slate-50' : ''
                      }`}
                    >
                      <div className="flex justify-between items-center">
                        <span className="font-medium text-sm text-primary">
                          {c.customerName || c.customerPhone}
                        </span>
                        <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-muted">
                          {c.automationMode}
                        </span>
                      </div>
                      <p className="text-xs text-muted truncate mt-1">{c.lastMessagePreview}</p>
                    </button>
                  ))
                )}
              </div>

              <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 flex flex-col">
                {selectedConv ? (
                  <>
                    <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-sm text-primary">
                          {selectedConv.customerName || selectedConv.customerPhone}
                        </div>
                        <div className="text-xs text-muted">Stage: {selectedConv.customerStage}</div>
                      </div>
                      <div className="flex gap-1.5">
                        {(['AUTO', 'REVIEW', 'HUMAN'] as const).map((m) => (
                          <button
                            key={m}
                            onClick={() => changeMode(m)}
                            className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                              selectedConv.automationMode === m
                                ? 'bg-primary text-white'
                                : 'bg-slate-100 text-ink'
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex-1 p-4 overflow-y-auto space-y-3">
                      {messages.map((m) => (
                        <div
                          key={m._id}
                          className={`max-w-[75%] p-3 rounded-xl text-sm ${
                            m.direction === 'INBOUND'
                              ? 'bg-slate-100 text-ink'
                              : 'bg-primary text-white ml-auto'
                          }`}
                        >
                          <div>{m.content}</div>
                          <div className="text-[10px] opacity-70 mt-1">
                            {m.senderType} &bull; {m.state}
                          </div>
                        </div>
                      ))}
                    </div>
                    <form onSubmit={sendManualReply} className="p-3 border-t border-slate-200 flex gap-2">
                      <input
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Type a manual reply..."
                        className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 bg-primary text-white rounded-lg text-sm flex items-center gap-1.5"
                      >
                        <Send className="w-4 h-4" /> Send
                      </button>
                    </form>
                  </>
                ) : (
                  <div className="flex-1 flex items-center justify-center text-sm text-muted">
                    Select a conversation to view messages
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'knowledge' && (
            <div className="space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 max-w-2xl">
                <h3 className="font-semibold text-sm text-primary">Add Knowledge Document</h3>
                <input
                  value={newDocTitle}
                  onChange={(e) => setNewDocTitle(e.target.value)}
                  placeholder="Document title"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
                <textarea
                  value={newDocContent}
                  onChange={(e) => setNewDocContent(e.target.value)}
                  placeholder="Paste approved company knowledge, pricing, or FAQs..."
                  rows={4}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
                <button
                  onClick={async () => {
                    await apiFetch('/knowledge', {
                      method: 'POST',
                      body: JSON.stringify({
                        title: newDocTitle,
                        content: newDocContent,
                        category: 'Company Profile',
                      }),
                    });
                    setNewDocTitle('');
                    setNewDocContent('');
                    setKnowledgeDocs(await apiFetch('/knowledge'));
                  }}
                  className="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium"
                >
                  Save &amp; Index
                </button>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
                {knowledgeDocs.map((d) => (
                  <div key={d._id} className="p-4 flex justify-between items-center">
                    <div>
                      <div className="font-medium text-sm text-primary">{d.title}</div>
                      <div className="text-xs text-muted">
                        {d.category} &bull; {d.chunkCount} chunks &bull; {d.status}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'services' && (
            <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
              {services.length === 0 ? (
                <div className="p-6 text-sm text-muted">No services configured yet.</div>
              ) : (
                services.map((s) => (
                  <div key={s._id} className="p-4 flex justify-between items-center">
                    <div>
                      <div className="font-medium text-sm text-primary">{s.name}</div>
                      <div className="text-xs text-muted">{s.description}</div>
                    </div>
                    <div className="text-sm font-semibold text-primary">
                      {s.currency} {s.startingPrice ?? s.minimumPrice ?? 'Custom'}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'leads' && (
            <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
              {leads.length === 0 ? (
                <div className="p-6 text-sm text-muted">No leads captured yet.</div>
              ) : (
                leads.map((l) => (
                  <div key={l._id} className="p-4 flex justify-between items-center">
                    <div>
                      <div className="font-medium text-sm text-primary">
                        {l.customerName || l.whatsappNumber}
                      </div>
                      <div className="text-xs text-muted">
                        {l.requiredService || 'General Enquiry'} &bull; Score: {l.leadScore}
                      </div>
                    </div>
                    <span className="text-xs px-2.5 py-1 rounded bg-slate-100 text-ink">
                      {l.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'appointments' && (
            <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
              {appointments.length === 0 ? (
                <div className="p-6 text-sm text-muted">No appointments booked yet.</div>
              ) : (
                appointments.map((a) => (
                  <div key={a._id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="font-medium text-sm text-primary">
                        {a.bookingId} &bull; {a.customerName} ({a.customerPhone})
                      </div>
                      <div className="text-xs text-muted mt-0.5">
                        {a.meetingPurpose} &bull; {a.meetingMode} &bull;{' '}
                        {new Date(a.scheduledStartAt).toLocaleString('en-IN', {
                          timeZone: a.timezone || 'Asia/Kolkata',
                        })}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs px-2.5 py-1 rounded bg-slate-100 text-ink font-medium">
                        {a.status}
                      </span>
                      {a.status === 'PENDING_APPROVAL' && (
                        <button
                          onClick={async () => {
                            await apiFetch(`/appointments/${a._id}/approve`, { method: 'POST' });
                            setAppointments(await apiFetch('/appointments'));
                          }}
                          className="px-2.5 py-1 bg-green-600 text-white rounded text-xs font-medium"
                        >
                          Approve
                        </button>
                      )}
                      {a.status !== 'CANCELLED' && (
                        <button
                          onClick={async () => {
                            await apiFetch(`/appointments/${a._id}/cancel`, {
                              method: 'POST',
                              body: JSON.stringify({ reason: 'Cancelled by admin' }),
                            });
                            setAppointments(await apiFetch('/appointments'));
                          }}
                          className="px-2.5 py-1 bg-red-600 text-white rounded text-xs font-medium"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'quotations' && (
            <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
              {quotations.length === 0 ? (
                <div className="p-6 text-sm text-muted">No quotations yet.</div>
              ) : (
                quotations.map((q) => (
                  <div key={q._id} className="p-4 flex justify-between items-center">
                    <div>
                      <div className="font-medium text-sm text-primary">{q.title}</div>
                      <div className="text-xs text-muted">
                        {q.currency} {q.estimatedAmount ?? 'TBD'}
                      </div>
                    </div>
                    <span className="text-xs px-2.5 py-1 rounded bg-slate-100 text-ink">
                      {q.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'playground' && (
            <div className="max-w-2xl bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <textarea
                value={playgroundPrompt}
                onChange={(e) => setPlaygroundPrompt(e.target.value)}
                placeholder="Test a customer message in English, Hindi, or Hinglish..."
                rows={3}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
              <button
                onClick={async () => {
                  const res = await apiFetch('/ai/test', {
                    method: 'POST',
                    body: JSON.stringify({ message: playgroundPrompt, useRag: true }),
                  });
                  setPlaygroundResult(res);
                }}
                className="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium"
              >
                Run AI Test
              </button>
              {playgroundResult && (
                <pre className="p-4 bg-canvas rounded-lg text-xs overflow-x-auto border border-slate-200">
                  {JSON.stringify(playgroundResult, null, 2)}
                </pre>
              )}
            </div>
          )}

          {activeTab === 'rag' && (
            <div className="max-w-2xl bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <div className="flex gap-2">
                <input
                  value={ragQuery}
                  onChange={(e) => setRagQuery(e.target.value)}
                  placeholder="Enter a RAG test query..."
                  className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
                <button
                  onClick={async () => {
                    const res = await apiFetch('/rag/evaluate', {
                      method: 'POST',
                      body: JSON.stringify({ query: ragQuery }),
                    });
                    setRagResult(res);
                  }}
                  className="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium"
                >
                  Evaluate
                </button>
              </div>
              {ragResult && (
                <pre className="p-4 bg-canvas rounded-lg text-xs overflow-x-auto border border-slate-200">
                  {JSON.stringify(ragResult, null, 2)}
                </pre>
              )}
            </div>
          )}

          {activeTab === 'settings' && aiSettings && (
            <div className="max-w-2xl bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-ink mb-1">Groq Model</label>
                <input
                  value={aiSettings.groqModel}
                  onChange={(e) => setAiSettings({ ...aiSettings, groqModel: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink mb-1">System Prompt</label>
                <textarea
                  value={aiSettings.systemPrompt}
                  onChange={(e) => setAiSettings({ ...aiSettings, systemPrompt: e.target.value })}
                  rows={8}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <button
                onClick={async () => {
                  const updated = await apiFetch('/ai/settings', {
                    method: 'PATCH',
                    body: JSON.stringify(aiSettings),
                  });
                  setAiSettings(updated);
                }}
                className="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium"
              >
                Save AI Settings
              </button>
            </div>
          )}

          {activeTab === 'health' && health && (
            <div className="max-w-xl bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-primary">
                <ShieldCheck className="w-5 h-5 text-green-600" />
                System Status: {health.status}
              </div>
              <div className="divide-y divide-slate-100 text-sm">
                {Object.entries(health.services || {}).map(([k, v]) => (
                  <div key={k} className="py-2 flex justify-between">
                    <span className="capitalize text-muted">{k}</span>
                    <span className="font-medium text-ink">{String(v)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 flex justify-around py-2">
        {[
          { id: 'overview' as NavTab, icon: LayoutDashboard, label: 'Home' },
          { id: 'whatsapp' as NavTab, icon: QrCode, label: 'WA' },
          { id: 'inbox' as NavTab, icon: MessageSquare, label: 'Inbox' },
          { id: 'leads' as NavTab, icon: Users, label: 'Leads' },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center text-[11px] ${
                activeTab === item.id ? 'text-primary font-semibold' : 'text-muted'
              }`}
            >
              <Icon className="w-5 h-5" />
              {item.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
