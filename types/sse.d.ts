export type SSE = {
    /**
     * - URL
     */
    url: string;
    /**
     * - headers
     */
    headers: SSEHeaders;
    /**
     * - payload
     */
    payload: SSEPayload;
    /**
     * - HTTP Method
     */
    method: string;
    /**
     * - flag, if credentials needed
     */
    withCredentials: boolean;
    /**
     * - debugging flag
     */
    debug: boolean;
    /**
     * - flag, if connection should auto-reconnect
     */
    autoReconnect: boolean;
    /**
     * - delay in ms before reconnecting
     */
    reconnectDelay: number;
    /**
     * - maximum number of reconnect attempts
     */
    maxRetries: number | null;
    /**
     * - number of reconnection attempts made
     */
    retryCount: number;
    /**
     * - pending reconnect timer, if any
     */
    reconnectTimer: number | null;
    /**
     * - flag, if Last-Event-ID header should be sent
     */
    useLastEventId: boolean;
    /**
     * - id of the last event seen, sent on reconnection
     */
    lastEventId: string;
    FIELD_SEPARATOR: string;
    listeners: Record<string, Function[]>;
    xhr: XMLHttpRequest | null;
    readyState: SSEReadyState;
    progress: number;
    chunk: string;
    INITIALIZING: -1;
    CONNECTING: 0;
    OPEN: 1;
    CLOSED: 2;
    addEventListener: AddEventListener;
    removeEventListener: RemoveEventListener;
    dispatchEvent: DispatchEvent;
    stream: Stream;
    close: Close;
    onmessage: OnMessage;
    onopen: OnOpen;
    onload: OnLoad;
    onreadystatechange: OnReadystatechange;
    onerror: OnError;
    onabort: OnAbort;
};
export type SSEHeaders = {
    [key: string]: string;
};
export type SSEPayload = Blob | ArrayBuffer | DataView | FormData | URLSearchParams | string | null;
export type SSEOptions = {
    /**
     * - headers
     */
    headers?: SSEHeaders;
    /**
     * - payload
     */
    payload?: SSEPayload;
    /**
     * - HTTP Method
     */
    method?: string;
    /**
     * - flag, if credentials needed
     */
    withCredentials?: boolean;
    /**
     * - flag, if streaming should start automatically
     */
    start?: boolean;
    /**
     * - debugging flag
     */
    debug?: boolean;
    /**
     * - flag, if connection should auto-reconnect on disconnect/error
     */
    autoReconnect?: boolean;
    /**
     * - delay in ms before reconnecting
     */
    reconnectDelay?: number;
    /**
     * - maximum number of reconnect attempts
     */
    maxRetries?: number | null;
    /**
     * - flag, if Last-Event-ID header should be sent
     */
    useLastEventId?: boolean;
};
export type _SSEvent = {
    id: string | null;
    data: any;
    source?: SSE;
    responseCode?: number;
    lastEventId?: string;
    headers?: {
        [x: string]: string[];
    };
};
/**
 * Every event dispatched by SSE carries the instance that dispatched it.
 */
export type _SSEEventCommon = {
    source: SSE;
};
export type SSEReadyState = -1 | 0 | 1 | 2;
/**
 * A loose shape matching any SSE event, kept for backwards compatibility.
 * Prefer the specific event types below.
 */
export type SSEvent = Event & _SSEvent;
/**
 * `readystatechange`: the stream moved to INITIALIZING, CONNECTING, OPEN or CLOSED.
 */
export type ReadyStateEvent = Event & _SSEEventCommon & {
    readyState: SSEReadyState;
};
/**
 * `open`: the server response headers were received.
 */
export type SSEOpenEvent = Event & _SSEEventCommon & {
    responseCode: number;
    headers: {
        [x: string]: string[];
    };
};
/**
 * `message` and any named event: the server sent data.
 */
export type SSEMessageEvent = Event & _SSEEventCommon & {
    id: string | null;
    data: string;
    lastEventId: string;
};
/**
 * `error`: the connection failed or the server answered with an error status.
 */
export type SSEErrorEvent = Event & _SSEEventCommon & {
    responseCode: number;
    data: string;
};
/**
 * `abort`: the stream was closed by the caller.
 */
export type SSEAbortEvent = Event & _SSEEventCommon;
/**
 * Listener signatures per event type, so `addEventListener()` infers the event
 * passed to the callback. Named events dispatched from the server (`event: x`)
 * carry the same payload as `message`.
 */
export type AddEventListener = {
    (type: "readystatechange", listener: (event: ReadyStateEvent) => void): void;
    (type: "open", listener: (event: SSEOpenEvent) => void): void;
    (type: "message", listener: (event: SSEMessageEvent) => void): void;
    (type: "error", listener: (event: SSEErrorEvent) => void): void;
    (type: "abort", listener: (event: SSEAbortEvent) => void): void;
    (type: string, listener: (event: SSEMessageEvent) => void): void;
};
export type RemoveEventListener = (type: string, listener: Function) => void;
export type DispatchEvent = (e: CustomEvent | null) => boolean;
export type Stream = () => void;
export type Close = () => void;
export type OnMessage = (event: SSEMessageEvent) => void;
export type OnOpen = (event: SSEOpenEvent) => void;
export type OnLoad = (event: SSEvent) => void;
export type OnReadystatechange = (event: ReadyStateEvent) => void;
export type OnError = (event: SSEErrorEvent) => void;
export type OnAbort = (event: SSEAbortEvent) => void;
/**
 * The exported constructor: `new SSE(url, options)` plus the ready state
 * constants, which are readable both from the instance and from the class.
 */
export type SSEConstructor = {
    new (url: string, options?: SSEOptions): SSE;
    INITIALIZING: -1;
    CONNECTING: 0;
    OPEN: 1;
    CLOSED: 2;
};
/**
 * sse.js - A flexible EventSource polyfill/replacement.
 * https://github.com/mpetazzoni/sse.js
 *
 * Copyright (C) 2016-2024 Maxime Petazzoni <maxime.petazzoni@bulix.org>.
 * All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
/**
 * @type {SSEConstructor}
 * @param {string} url
 * @param {SSEOptions} [options]
 * @return {SSE}
 */
export var SSE: SSEConstructor;
//# sourceMappingURL=sse.d.ts.map