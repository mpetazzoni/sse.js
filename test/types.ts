/**
 * Type-level checks for the published definitions.
 *
 * These are compile-time assertions only: the file is never executed, it just
 * has to typecheck with `npm run test:types`. Every block below mirrors a
 * pattern from README.md or a shape the library dispatches at runtime.
 */
import {
  SSE,
  type SSEvent,
  type ReadyStateEvent,
  type SSEMessageEvent,
  type SSEOpenEvent,
  type SSEErrorEvent,
  type SSEAbortEvent,
} from "../types/sse";

const source = new SSE("http://example.com", {
  method: "POST",
  payload: "hello",
  headers: { "Client-ID": "dashboard-1" },
  autoReconnect: true,
  maxRetries: 5,
  useLastEventId: true,
});

// Instance properties documented in the README.
const url: string = source.url;
const method: string = source.method;
const payload: Blob | ArrayBuffer | DataView | FormData | URLSearchParams | string | null =
  source.payload;
const lastEventId: string = source.lastEventId;
const retryCount: number = source.retryCount;
const reconnectTimer: number | null = source.reconnectTimer;
const readyState: -1 | 0 | 1 | 2 = source.readyState;
const idle = source.readyState === SSE.INITIALIZING;
void [url, method, payload, lastEventId, retryCount, reconnectTimer, readyState, idle];

// addEventListener infers the event type from the event name.
source.addEventListener("message", (e) => {
  const data: string = e.data;
  const id: string | null = e.id;
  const last: string = e.lastEventId;
  const from: SSE = e.source;
  // @ts-expect-error - a message event has no responseCode
  e.responseCode;
  void [data, id, last, from];
});

source.addEventListener("open", (e) => {
  const code: number = e.responseCode;
  const headers: Record<string, string[]> = e.headers;
  void [code, headers];
});

source.addEventListener("error", (e) => {
  const code: number = e.responseCode;
  const data: string = e.data;
  void [code, data];
});

source.addEventListener("readystatechange", (e) => {
  const state: -1 | 0 | 1 | 2 = e.readyState;
  const prepared: ReadyStateEvent = e;
  void [state, prepared];
});

source.addEventListener("abort", (e) => {
  const aborted: SSEAbortEvent = e;
  void aborted;
});

// Named events dispatched by the server carry the message payload.
source.addEventListener("status", (e) => {
  const data: string = e.data;
  void data;
});

// A listener typed against the loose legacy shape still fits.
const legacy = (e: SSEvent): void => void e.data;
source.addEventListener("message", legacy);
source.onload = legacy;

// on<event> handlers are typed the same way.
source.onmessage = (e) => {
  const data: string = e.data;
  void data;
};
source.onopen = (e) => {
  const code: number = e.responseCode;
  void code;
};
source.onerror = (e) => {
  const code: number = e.responseCode;
  void code;
};
source.onreadystatechange = (e) => {
  const state: -1 | 0 | 1 | 2 = e.readyState;
  void state;
};
source.onabort = () => {};

// The precise event types stay assignable to their own declarations.
const message: SSEMessageEvent = null as unknown as SSEMessageEvent;
const open: SSEOpenEvent = null as unknown as SSEOpenEvent;
const error: SSEErrorEvent = null as unknown as SSEErrorEvent;
void [message, open, error];
