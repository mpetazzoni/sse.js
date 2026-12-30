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
var SSE = function (url, options) {
  if (!(this instanceof SSE)) {
    return new SSE(url, options);
  }

  /** @type {string} */
  this.url = url;

  options = options || {};
  this.headers = options.headers || {};
  this.payload = options.payload !== undefined ? options.payload : "";
  this.method = options.method || (this.payload && "POST") || "GET";
  this.withCredentials = !!options.withCredentials;
  this.debug = !!options.debug;

  /** @type {boolean} */
  this.autoReconnect =
    options.autoReconnect !== undefined ? options.autoReconnect : false;

  /** @type {number} */
  this.reconnectDelay =
    options.reconnectDelay !== undefined ? options.reconnectDelay : 3000;

  /** @type {number|null} */
  this.maxRetries =
    options.maxRetries !== undefined ? options.maxRetries : null;

  /** @type {number} */
  this.retryCount = 0;

  /** @type {number|null} */
  this.reconnectTimer = null;

  /** @type {boolean} */
  this.useLastEventId =
    options.useLastEventId !== undefined ? options.useLastEventId : true;

  /** @type {string} */
  this.FIELD_SEPARATOR = ":";

  /** @type { {[key: string]: [EventListener]} } */
  this.listeners = {};

  /** @type {XMLHttpRequest} */
  this.xhr = null;
  /** @type {number} */
  this.readyState = SSE.INITIALIZING;
  /** @type {number} */
  this.progress = 0;
  /** @type {string} */
  this.chunk = "";
  /** @type {string} */
  this.lastEventId = "";
  /** @type {boolean} */
  this._hasParsedBom = false;

  /**
   * @type AddEventListener
   */
  this.addEventListener = function (type, listener) {
    if (this.listeners[type] === undefined) {
      this.listeners[type] = [];
    }

    if (this.listeners[type].indexOf(listener) === -1) {
      this.listeners[type].push(listener);
    }
  };

  /**
   * @type RemoveEventListener
   */
  this.removeEventListener = function (type, listener) {
    if (this.listeners[type] === undefined) {
      return;
    }

    const filtered = [];
    this.listeners[type].forEach(function (element) {
      if (element !== listener) {
        filtered.push(element);
      }
    });
    if (filtered.length === 0) {
      delete this.listeners[type];
    } else {
      this.listeners[type] = filtered;
    }
  };

  /**
   * @type DispatchEvent
   */
  this.dispatchEvent = function (e) {
    if (!e) {
      return true;
    }

    if (this.debug) {
      console.debug(e);
    }

    e.source = this;

    const onHandler = "on" + e.type;
    if (this.hasOwnProperty(onHandler)) {
      this[onHandler].call(this, e);
      if (e.defaultPrevented) {
        return false;
      }
    }

    if (this.listeners[e.type]) {
      return this.listeners[e.type].every(function (callback) {
        callback(e);
        return !e.defaultPrevented;
      });
    }

    return true;
  };

  /** @private */
  this._markClosed = function () {
    this.xhr = null;
    this.progress = 0;
    this.chunk = "";
    this._setReadyState(SSE.CLOSED);

    // If autoReconnect is enabled, attempt to reconnect after the delay
    if (this.autoReconnect) {
      // Check if we've hit the max retries
      if (this.maxRetries !== null && this.retryCount >= this.maxRetries) {
        if (this.debug) {
          console.debug(
            `SSE max retries (${this.maxRetries}) reached, stopping reconnection attempts`
          );
        }
        this.autoReconnect = false;
        this.close(); // Ensure connection is fully closed
        return;
      }

      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
      }

      if (this.debug) {
        console.debug(
          `SSE will attempt to reconnect in ${this.reconnectDelay}ms (attempt ${
            this.retryCount + 1
          }${this.maxRetries ? "/" + this.maxRetries : ""})`
        );
      }

      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null;
        this.retryCount++;
        this.stream();
      }, this.reconnectDelay);
    }
  };

  /** @private */
  this._setReadyState = function (state) {
    const event = new CustomEvent("readystatechange");
    event.readyState = state;
    this.readyState = state;
    this.dispatchEvent(event);
  };

  this._onStreamFailure = function (e) {
    const event = new CustomEvent("error");
    event.responseCode = e.currentTarget.status;
    event.data = e.currentTarget.response;
    const xhr = this.xhr;
    this.dispatchEvent(event);
    if (this.xhr === xhr) {
      this._markClosed();
    }
  };

  this._onStreamAbort = function () {
    const xhr = this.xhr;
    this.dispatchEvent(new CustomEvent("abort"));
    if (xhr && this.xhr === xhr) {
      this._markClosed();
    }
  };

  /** @private */
  this._onStreamProgress = function (e) {
    if (!this.xhr) {
      return;
    }

    if (this.xhr.status < 200 || this.xhr.status >= 300) {
      this._onStreamFailure(e);
      return;
    }

    // Reset retry count on successful connection
    this.retryCount = 0;

    let data = this.xhr.responseText.substring(this.progress);
    this.progress += data.length;

    // Strip UTF-8 BOM from start of stream (per SSE spec 9.2.5)
    if (!this._hasParsedBom && this.chunk.length === 0) {
      if (data.charCodeAt(0) === 0xfeff) {
        data = data.substring(1);
      }
      this._hasParsedBom = true;
    }

    // An event ends with two consecutive line endings, and each one can be CRLF, LF
    // or CR independently (e.g. "\n\r\n"). A CR followed by LF is a single line ending.
    const parts = (this.chunk + data).split(/(?:\r\n|\r(?!\n)|\n){2}/g);

    /*
     * We assume that the last chunk can be incomplete because of buffering or other network effects,
     * so we always save the last part to merge it with the next incoming packet
     */
    this.chunk = parts.pop();

    // A listener can close the stream, and even start it again. The remaining
    // events belong to the closed connection and must not be dispatched.
    const xhr = this.xhr;
    for (const part of parts) {
      if (part.trim().length > 0) {
        this.dispatchEvent(this._parseEventChunk(part));
        if (this.xhr !== xhr) {
          return;
        }
      }
    }
  };

  /** @private */
  this._onStreamLoaded = function (e) {
    const xhr = this.xhr;
    this._onStreamProgress(e);
    // Closed, and maybe started again, while the events were dispatched.
    if (!this.xhr || this.xhr !== xhr) {
      return;
    }

    // Parse the last chunk.
    const chunk = this.chunk;
    this.chunk = "";
    this.dispatchEvent(this._parseEventChunk(chunk));
    if (this.xhr !== xhr) {
      return;
    }

    this._markClosed();
  };

  /**
   * Parse a received SSE event chunk into a constructed event object.
   *
   * Reference: https://html.spec.whatwg.org/multipage/server-sent-events.html#dispatchMessage
   */
  this._parseEventChunk = function (chunk) {
    if (!chunk || chunk.length === 0) {
      return null;
    }

    if (this.debug) {
      console.debug(chunk);
    }

    const e = { id: null, retry: null, data: null, event: null };
    chunk.split(/\n|\r\n|\r/).forEach(
      function (line) {
        const index = line.indexOf(this.FIELD_SEPARATOR);
        let field, value;
        if (index > 0) {
          // only first whitespace should be trimmed
          const skip = line[index + 1] === " " ? 2 : 1;
          field = line.substring(0, index);
          value = line.substring(index + skip);
        } else if (index < 0) {
          // Interpret the entire line as the field name, and use the empty string as the field value
          field = line;
          value = "";
        } else {
          // A colon is the first character. This is a comment; ignore it.
          return;
        }

        if (!(field in e)) {
          return;
        }

        if (field === "id" && value.indexOf("\0") !== -1) {
          return;
        }
        if (field === "retry" && !/^[0-9]+$/.test(value)) {
          return;
        }

        // consecutive 'data' is concatenated with newlines
        if (field === "data" && e[field] !== null) {
          e["data"] += "\n" + value;
        } else {
          e[field] = value;
        }
      }.bind(this)
    );

    // ID updates also apply to blocks without message data.
    if (e.id !== null) {
      this.lastEventId = e.id;
    }

    if (e.retry !== null) {
      this.reconnectDelay = parseInt(e.retry, 10);
    }

    if (e.data === null) {
      // If we parsed the chunk and did not extract any data, the chunk was
      // a comment or only had other fields; don't return an event.
      return null;
    }

    const event = new CustomEvent(e.event || "message");
    event.id = e.id;
    event.data = e.data || "";
    event.lastEventId = this.lastEventId;
    return event;
  };

  this._onReadyStateChange = function () {
    if (!this.xhr) {
      return;
    }

    if (this.xhr.readyState === XMLHttpRequest.HEADERS_RECEIVED) {
      const headers = {};
      const headerPairs = this.xhr.getAllResponseHeaders().trim().split("\r\n");
      for (const headerPair of headerPairs) {
        if (!headerPair) {
          continue;
        }
        const [key, ...valueParts] = headerPair.split(":");
        const value = valueParts.join(":").trim();
        // Ensure the header value is always an array
        headers[key.trim().toLowerCase()] =
          headers[key.trim().toLowerCase()] || [];
        headers[key.trim().toLowerCase()].push(value);
      }

      const event = new CustomEvent("open");
      event.responseCode = this.xhr.status;
      event.headers = headers;
      this.dispatchEvent(event);
      this._setReadyState(SSE.OPEN);
    }
  };

  /**
   * starts the streaming
   * @type Stream
   * @return {void}
   */
  this.stream = function () {
    if (this.xhr) {
      // Already connected.
      return;
    }

    this._setReadyState(SSE.CONNECTING);

    const xhr = new XMLHttpRequest();
    this.xhr = xhr;
    // Ignore late events of this request when a new one is running.
    const unlessReplaced = (handler) => (e) => {
      if (!this.xhr || this.xhr === xhr) {
        handler.call(this, e);
      }
    };
    this.xhr.addEventListener("progress", unlessReplaced(this._onStreamProgress));
    this.xhr.addEventListener("load", unlessReplaced(this._onStreamLoaded));
    this.xhr.addEventListener(
      "readystatechange",
      unlessReplaced(this._onReadyStateChange)
    );
    this.xhr.addEventListener("error", (e) => {
      // Firefox can fire an error event after abort(), when this request is
      // closed already and a new one may be running.
      if (this.xhr === xhr) {
        this._onStreamFailure(e);
      }
    });
    this.xhr.addEventListener("abort", unlessReplaced(this._onStreamAbort));
    this.xhr.open(this.method, this.url);
    for (let header in this.headers) {
      this.xhr.setRequestHeader(header, this.headers[header]);
    }
    if (this.useLastEventId && this.lastEventId.length > 0) {
      this.xhr.setRequestHeader("Last-Event-ID", this.lastEventId);
    }
    this.xhr.withCredentials = this.withCredentials;
    this.xhr.send(this.payload);
  };

  /**
   * closes the stream
   * @type Close
   * @return {void}
   */
  this.close = function () {
    // Clear any pending reconnect timer and disable auto-reconnect
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    // Disable auto-reconnect when explicitly closed
    this.autoReconnect = false;

    const xhr = this.xhr;
    if (xhr) {
      xhr.abort();
      // abort() fires no event once the response is complete.
      if (this.xhr === xhr) {
        this._markClosed();
      }
    }
  };

  if (options.start === undefined || options.start) {
    this.stream();
  }
};

/** @type {-1} */
SSE.INITIALIZING = -1;
/** @type {0} */
SSE.CONNECTING = 0;
/** @type {1} */
SSE.OPEN = 1;
/** @type {2} */
SSE.CLOSED = 2;

// Export as an ECMAScript module
export { SSE };

/**
 * @typedef { {[key: string]: string} } SSEHeaders
 */
/**
 * @typedef {Blob | ArrayBuffer | DataView | FormData | URLSearchParams | string | null} SSEPayload
 */
/**
 * @typedef {Object} SSEOptions
 * @property {SSEHeaders} [headers] - headers
 * @property {SSEPayload} [payload] - payload
 * @property {string} [method] - HTTP Method
 * @property {boolean} [withCredentials] - flag, if credentials needed
 * @property {boolean} [start] - flag, if streaming should start automatically
 * @property {boolean} [debug] - debugging flag
 * @property {boolean} [autoReconnect] - flag, if connection should auto-reconnect on disconnect/error
 * @property {number} [reconnectDelay] - delay in ms before reconnecting
 * @property {number|null} [maxRetries] - maximum number of reconnect attempts
 * @property {boolean} [useLastEventId] - flag, if Last-Event-ID header should be sent
 */
/**
 * @typedef {Object} _SSEvent
 * @property {string|null} id
 * @property {*} data
 * @property {SSE} [source]
 * @property {number} [responseCode]
 * @property {string} [lastEventId]
 * @property {Object.<string, string[]>} [headers]
 */
/**
 * Every event dispatched by SSE carries the instance that dispatched it.
 * @typedef {Object} _SSEEventCommon
 * @property {SSE} source
 */
/**
 * @typedef {-1 | 0 | 1 | 2} SSEReadyState
 */
/**
 * A loose shape matching any SSE event, kept for backwards compatibility.
 * Prefer the specific event types below.
 * @typedef {Event & _SSEvent} SSEvent
 */
/**
 * `readystatechange`: the stream moved to INITIALIZING, CONNECTING, OPEN or CLOSED.
 * @typedef {Event & _SSEEventCommon & { readyState: SSEReadyState }} ReadyStateEvent
 */
/**
 * `open`: the server response headers were received.
 * @typedef {Event & _SSEEventCommon & { responseCode: number, headers: Object.<string, string[]> }} SSEOpenEvent
 */
/**
 * `message` and any named event: the server sent data.
 * @typedef {Event & _SSEEventCommon & { id: string|null, data: string, lastEventId: string }} SSEMessageEvent
 */
/**
 * `error`: the connection failed or the server answered with an error status.
 * @typedef {Event & _SSEEventCommon & { responseCode: number, data: string }} SSEErrorEvent
 */
/**
 * `abort`: the stream was closed by the caller.
 * @typedef {Event & _SSEEventCommon} SSEAbortEvent
 */
/**
 * Listener signatures per event type, so `addEventListener()` infers the event
 * passed to the callback. Named events dispatched from the server (`event: x`)
 * carry the same payload as `message`.
 * @typedef {{
 *   (type: "readystatechange", listener: (event: ReadyStateEvent) => void): void;
 *   (type: "open", listener: (event: SSEOpenEvent) => void): void;
 *   (type: "message", listener: (event: SSEMessageEvent) => void): void;
 *   (type: "error", listener: (event: SSEErrorEvent) => void): void;
 *   (type: "abort", listener: (event: SSEAbortEvent) => void): void;
 *   (type: string, listener: (event: SSEMessageEvent) => void): void;
 * }} AddEventListener
 */
/**
 * @callback RemoveEventListener
 * @param {string} type
 * @param {function} listener
 * @returns {void}
 */
/**
 * @callback DispatchEvent
 * @param {CustomEvent | null} e
 * @returns {boolean}
 */
/**
 * @callback Stream
 * @returns {void}
 */
/**
 * @callback Close
 * @returns {void}
 */
/**
 * @callback OnMessage
 * @param {SSEMessageEvent} event
 * @returns {void}
 */
/**
 * @callback OnOpen
 * @param {SSEOpenEvent} event
 * @returns {void}
 */
/**
 * @callback OnLoad
 * @param {SSEvent} event
 * @returns {void}
 */
/**
 * @callback OnReadystatechange
 * @param {ReadyStateEvent} event
 * @returns {void}
 */
/**
 * @callback OnError
 * @param {SSEErrorEvent} event
 * @returns {void}
 */
/**
 * @callback OnAbort
 * @param {SSEAbortEvent} event
 * @returns {void}
 */
/**
 * @typedef {Object} SSE
 * @property {string} url - URL
 * @property {SSEHeaders} headers - headers
 * @property {SSEPayload} payload - payload
 * @property {string} method - HTTP Method
 * @property {boolean} withCredentials - flag, if credentials needed
 * @property {boolean} debug - debugging flag
 * @property {boolean} autoReconnect - flag, if connection should auto-reconnect
 * @property {number} reconnectDelay - delay in ms before reconnecting
 * @property {number|null} maxRetries - maximum number of reconnect attempts
 * @property {number} retryCount - number of reconnection attempts made
 * @property {number|null} reconnectTimer - pending reconnect timer, if any
 * @property {boolean} useLastEventId - flag, if Last-Event-ID header should be sent
 * @property {string} lastEventId - id of the last event seen, sent on reconnection
 * @property {string} FIELD_SEPARATOR
 * @property {Record<string, Function[]>} listeners
 * @property {XMLHttpRequest | null} xhr
 * @property {SSEReadyState} readyState
 * @property {number} progress
 * @property {string} chunk
 * @property {-1} INITIALIZING
 * @property {0} CONNECTING
 * @property {1} OPEN
 * @property {2} CLOSED
 * @property {AddEventListener} addEventListener
 * @property {RemoveEventListener} removeEventListener
 * @property {DispatchEvent} dispatchEvent
 * @property {Stream} stream
 * @property {Close} close
 * @property {OnMessage} onmessage
 * @property {OnOpen} onopen
 * @property {OnLoad} onload
 * @property {OnReadystatechange} onreadystatechange
 * @property {OnError} onerror
 * @property {OnAbort} onabort
 */
/**
 * The exported constructor: `new SSE(url, options)` plus the ready state
 * constants, which are readable both from the instance and from the class.
 * @typedef {{
 *   new (url: string, options?: SSEOptions): SSE;
 *   INITIALIZING: -1;
 *   CONNECTING: 0;
 *   OPEN: 1;
 *   CLOSED: 2;
 * }} SSEConstructor
 */
