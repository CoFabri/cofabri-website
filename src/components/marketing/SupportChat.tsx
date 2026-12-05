'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Turnstile from './Turnstile';
import { readChatStream, type ChatEvent } from '@/lib/chat/stream';
import { buildHistory } from '@/lib/chat/history';
import { ChatMarkdown } from '@/lib/chat/markdown';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  citations?: { slug: string; title: string }[];
  // A flagged exchange: shown in the log but not sent as history on later messages.
  excluded?: boolean;
}

interface TicketDraft {
  summary: string;
  appId: string | null;
}

type ChatStatus = 'ok' | 'unavailable' | 'limit';

const UNAVAILABLE = "Chat isn't available right now. Use the form below.";
const LIMIT = "You've reached the chat limit for now. Use the form below.";
const STREAM_FAILED = 'Something went wrong. You can use the form below.';
const TOO_LONG = 'This conversation got too long. Start a new one.';
const TICKET_ONLY = "I've prepared a message for the support team below.";

// The normal Turnstile widget is 300px wide, which clips inside the card on phones (390px and narrower).
function useTurnstileSize(): 'normal' | 'compact' {
  const [size, setSize] = useState<'normal' | 'compact'>('normal');
  useEffect(() => {
    const query = window.matchMedia('(max-width: 420px)');
    const update = () => setSize(query.matches ? 'compact' : 'normal');
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return size;
}

function turnstileSiteKey(): string | undefined {
  if (process.env.NODE_ENV === 'development') return '1x00000000000000000000AA';
  return process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
}

export default function SupportChat() {
  const searchParams = useSearchParams();
  const appParam = (searchParams?.get('app') ?? '').split(',')[0]?.trim() || undefined;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const turnstileSize = useTurnstileSize();
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<ChatStatus>('ok');
  const [notice, setNotice] = useState('');
  const [verified, setVerified] = useState(false);
  const [chatToken, setChatToken] = useState('');
  const [draft, setDraft] = useState<TicketDraft | null>(null);
  // Bumped on every ticket event: a new draft remounts a fresh card (even after one was sent).
  const [ticketSeq, setTicketSeq] = useState(0);
  const [offerTicket, setOfferTicket] = useState(false);
  const [chatAttempt, setChatAttempt] = useState(0);
  const [tooLong, setTooLong] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inFlight = useRef(false);

  const siteKey = turnstileSiteKey();

  // Stable identities: Turnstile's effect depends on these and resets the widget when they change.
  const onChatVerify = useCallback((t: string) => setChatToken(t), []);
  const onChatLost = useCallback(() => setChatToken(''), []);

  const scrollDown = useCallback(() => {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
    });
  }, []);

  async function send() {
    const text = input.trim();
    if (!text || busy || inFlight.current || status !== 'ok') return;
    if (!verified && !chatToken) {
      setNotice('Please complete the security check, then send your message.');
      return;
    }

    const history: ChatMessage[] = [...messages, { role: 'user', content: text }];
    setMessages([...history, { role: 'assistant', content: '' }]);
    setInput('');
    setNotice('');
    inFlight.current = true;
    setBusy(true);
    scrollDown();

    const finish = (patch: (m: ChatMessage) => ChatMessage) =>
      setMessages((prev) => prev.map((m, i) => (i === prev.length - 1 ? patch(m) : m)));

    // A spent Turnstile token cannot be reused: remount the widget for a fresh one.
    const refreshWidget = () => {
      setChatToken('');
      setChatAttempt((n) => n + 1);
    };
    let streaming = false;

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: buildHistory(history),
          appId: appParam,
          turnstileToken: verified ? undefined : chatToken,
        }),
      });

      if (response.status === 401) {
        // The chat cookie expired (or was never set): ask again, keep the message.
        setVerified(false);
        refreshWidget();
        setMessages(history.slice(0, -1));
        setInput(text);
        setNotice('Please complete the security check again, then send your message.');
        return;
      }
      if (response.status === 429) {
        // Too many messages in a short time: keep the typed text so it can be sent shortly.
        if (!verified) refreshWidget();
        setMessages(history.slice(0, -1));
        setInput(text);
        setNotice('You are sending messages quickly. Please wait a few minutes and try again.');
        return;
      }
      if (response.status === 400) {
        // Conversation too long or invalid: not an outage. Offer a fresh start, keep the typed text.
        if (!verified) refreshWidget();
        setMessages(history.slice(0, -1));
        setInput(text);
        setNotice(TOO_LONG);
        setTooLong(true);
        return;
      }
      if (!response.ok) {
        if (!verified) refreshWidget();
        setStatus('unavailable');
        finish((m) => ({ ...m, content: UNAVAILABLE }));
        return;
      }

      setVerified(true);
      setChatToken('');
      streaming = true;
      let sawText = false;
      let sawTicket = false;

      await readChatStream(response, (event: ChatEvent) => {
        if (event.type === 'text') {
          sawText = true;
          finish((m) => ({ ...m, content: m.content + event.delta }));
          scrollDown();
        } else if (event.type === 'citations') {
          finish((m) => ({ ...m, citations: event.items }));
        } else if (event.type === 'ticket') {
          sawTicket = true;
          setDraft({ summary: event.summary, appId: event.appId });
          setTicketSeq((n) => n + 1);
        } else if (event.type === 'done') {
          if (event.offerTicket) {
            sawTicket = true;
            setOfferTicket(true);
          }
          if (event.flagged) {
            // Keep this exchange visible but out of the history sent from now on.
            setMessages((prev) => prev.map((m, i) => (i >= prev.length - 2 ? { ...m, excluded: true } : m)));
          }
        } else if (event.type === 'limit') {
          setStatus('limit');
          finish((m) => ({ ...m, content: LIMIT }));
        } else if (event.type === 'unavailable') {
          setStatus('unavailable');
          finish((m) => ({ ...m, content: UNAVAILABLE }));
        } else if (event.type === 'error') {
          // Keep whatever text already arrived, and point at the form.
          finish((m) => ({ ...m, content: m.content ? `${m.content}\n\n${STREAM_FAILED}` : STREAM_FAILED }));
        }
      });
      if (!sawText) finish((m) => (m.content ? m : { ...m, content: sawTicket ? TICKET_ONLY : STREAM_FAILED }));
    } catch {
      if (streaming) {
        // Mid-stream read failure: keep the partial answer, like an 'error' event.
        finish((m) => ({ ...m, content: m.content ? `${m.content}\n\n${STREAM_FAILED}` : STREAM_FAILED }));
      } else {
        if (!verified) refreshWidget();
        setStatus('unavailable');
        finish((m) => ({ ...m, content: UNAVAILABLE }));
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
      scrollDown();
    }
  }

  function startOver() {
    setMessages([]);
    setInput('');
    setDraft(null);
    setOfferTicket(false);
    setNotice('');
    setTooLong(false);
  }

  const showTicketCard = draft !== null || offerTicket;

  return (
    <section aria-label="Support chat" className="mb-8 rounded-2xl border border-border p-6 sm:p-9">
      <h2 className="text-2xl font-semibold">Ask a Question</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Ask about anything in our help articles. If we can&apos;t answer, we&apos;ll help you send a message to the team.{' '}
        <a href="#support-form" className="text-primary hover:underline">
          Prefer a Form?
        </a>
      </p>

      <div ref={scrollRef} role="log" aria-live="polite" aria-relevant="additions" className="mt-6 max-h-[420px] space-y-4 overflow-y-auto">
        {messages.map((m, i) => (
          <div key={i} className={m.role === 'user' ? 'text-right' : ''}>
            <div
              className={`inline-block max-w-[90%] min-w-0 whitespace-pre-wrap break-words rounded-xl px-4 py-3 text-sm ${
                m.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'
              }`}
            >
              {!m.content ? (busy && i === messages.length - 1 ? '…' : '') : m.role === 'assistant' ? <ChatMarkdown text={m.content} /> : m.content}
            </div>
            {m.citations && m.citations.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-2 text-xs">
                {m.citations.map((c) => (
                  <li key={c.slug}>
                    <a href={`/knowledge-base/${encodeURIComponent(c.slug)}`} className="inline-block py-1 text-primary hover:underline">
                      {c.title}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>

      {status === 'ok' && siteKey ? (
        <div className="mt-6 space-y-3">
          {!verified && siteKey && (
            <div className="max-w-full overflow-x-auto">
              <Turnstile
                key={`chat-turnstile-${chatAttempt}`}
                siteKey={siteKey}
                onVerify={onChatVerify}
                onError={onChatLost}
                onExpire={onChatLost}
                theme="light"
                size={turnstileSize}
                className="flex justify-start"
              />
            </div>
          )}
          {notice && <p role="alert" className="text-sm text-danger">{notice}</p>}
          {tooLong && (
            <button type="button" onClick={startOver} className="rounded-lg border border-border-strong px-4 py-2 text-sm font-medium">
              Start Over
            </button>
          )}
          <div className="flex gap-3">
            <textarea
              aria-label="Your message"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              maxLength={2000}
              rows={2}
              placeholder="Type your question…"
              className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-border-strong px-4 py-3 text-base sm:text-sm focus:border-primary focus:ring-2 focus:ring-ring/20"
            />
            <button
              type="button"
              onClick={() => void send()}
              disabled={busy || tooLong || !input.trim()}
              className="self-end rounded-lg bg-primary px-6 py-3 text-sm font-medium text-primary-foreground disabled:opacity-50"
            >
              Send
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">{status === 'limit' ? LIMIT : UNAVAILABLE}</p>
      )}

      {showTicketCard && (
        <TicketCard
          key={`ticket-card-${ticketSeq}`}
          initialSummary={draft?.summary ?? ''}
          appId={draft?.appId ?? null}
          siteKey={siteKey}
        />
      )}
    </section>
  );
}

function TicketCard({ initialSummary, appId, siteKey }: { initialSummary: string; appId: string | null; siteKey?: string }) {
  const turnstileSize = useTurnstileSize();
  const [summary, setSummary] = useState(initialSummary);
  const [prevInitial, setPrevInitial] = useState(initialSummary);
  // A new draft replaces the summary only if the visitor has not edited it.
  if (initialSummary !== prevInitial) {
    setPrevInitial(initialSummary);
    if (summary === prevInitial) setSummary(initialSummary);
  }
  const [attempt, setAttempt] = useState(0);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [error, setError] = useState('');
  // Stable identities: Turnstile's effect depends on these and resets the widget when they change.
  const onTicketVerify = useCallback((t: string) => setToken(t), []);
  const onTicketLost = useCallback(() => setToken(''), []);

  const ready = summary.trim() && firstName.trim() && lastName.trim() && email.trim() && token;

  function failed(message: string) {
    setError(message);
    setState('error');
    // The Turnstile token is single use: clear it and remount the widget.
    setToken('');
    setAttempt((n) => n + 1);
  }

  async function submit() {
    if (!ready || state === 'sending') return;
    setState('sending');
    setError('');
    const form = new FormData();
    form.append('firstName', firstName.trim());
    form.append('lastName', lastName.trim());
    form.append('email', email.trim());
    form.append('languagePreference', 'English');
    form.append('companyOrganization', '');
    form.append('preferredContactMethod', 'email');
    form.append('phone', '');
    form.append('applications', JSON.stringify(appId ? [appId] : []));
    form.append('subject', 'support');
    form.append('description', summary.trim());
    form.append('turnstileToken', token);
    form.append('entryPoint', 'chat');
    form.append('tenantName', '');
    form.append('audience', 'staff');
    try {
      const response = await fetch('/api/support', { method: 'POST', body: form });
      if (response.ok) {
        setState('sent');
        return;
      }
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      failed(data.error || 'We could not send your message. Please try again or use the form below.');
    } catch {
      failed('We could not send your message. Please try again or use the form below.');
    }
  }

  if (state === 'sent') {
    return (
      <div className="mt-6 rounded-xl border border-border bg-muted p-4 text-sm" role="status">
        Message sent. Check your email for a confirmation with your ticket number.
      </div>
    );
  }

  return (
    <div className="mt-6 space-y-3 rounded-xl border border-border bg-muted p-4" role="group" aria-label="Message to support">
      <h3 className="text-base font-semibold">Send This to Support</h3>
      <textarea
        aria-label="Summary"
        value={summary}
        onChange={(e) => setSummary(e.target.value)}
        maxLength={1900}
        rows={3}
        placeholder="Describe the problem…"
        className="w-full rounded-lg border border-border-strong px-4 py-3 text-base sm:text-sm"
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <input aria-label="First name" value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="First name" className="min-w-0 rounded-lg border border-border-strong px-4 py-3 text-base sm:text-sm" />
        <input aria-label="Last name" value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Last name" className="min-w-0 rounded-lg border border-border-strong px-4 py-3 text-base sm:text-sm" />
      </div>
      <input aria-label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="w-full rounded-lg border border-border-strong px-4 py-3 text-base sm:text-sm" />
      {siteKey && (
        <div className="max-w-full overflow-x-auto">
          <Turnstile
            key={`ticket-turnstile-${attempt}`}
            siteKey={siteKey}
            onVerify={onTicketVerify}
            onError={onTicketLost}
            onExpire={onTicketLost}
            theme="light"
            size={turnstileSize}
            className="flex justify-start"
          />
        </div>
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <button
        type="button"
        onClick={() => void submit()}
        disabled={!ready || state === 'sending'}
        className="rounded-lg bg-primary px-6 py-3 text-sm font-medium text-primary-foreground disabled:opacity-50"
      >
        {state === 'sending' ? 'Sending…' : 'Send'}
      </button>
    </div>
  );
}
