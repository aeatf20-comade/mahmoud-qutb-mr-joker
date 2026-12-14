// joker-bridge.js — Unified Frontend Event Bridge (BroadcastChannel + SSE + Fetch)
(function () {
  if (window.JokerBridge) return;

  const CHANNEL_NAME = 'mq_joker_pages_hub';
  const TAB_ID = 'tab_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;
  const listeners = new Set();
  const seenIds = new Set();
  let eventSource = null;

  function markSeen(id) {
    if (!id) return false;
    if (seenIds.has(id)) return true;
    seenIds.add(id);
    if (seenIds.size > 300) {
      const first = seenIds.values().next().value;
      seenIds.delete(first);
    }
    return false;
  }

  function dispatch(msg) {
    if (!msg || typeof msg !== 'object') return;
    const dedupeKey = msg._cid || msg.id || (msg.payload && msg.payload._cid);
    if (dedupeKey && markSeen(dedupeKey)) return;
    listeners.forEach((fn) => {
      try {
        fn(msg);
      } catch (err) {
        console.warn('[JokerBridge] listener error:', err);
      }
    });
  }

  // استقبال الأحداث من السيرفر (SSE)
  function connectStream() {
    if (typeof EventSource === 'undefined') return;
    try {
      if (eventSource) {
        try { eventSource.close(); } catch (_) {}
      }
      const es = new EventSource('/api/joker-hub?action=stream');
      eventSource = es;
      es.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data);
          dispatch(msg);
        } catch (_) {}
      };
      es.onerror = () => {
        try { es.close(); } catch (_) {}
        eventSource = null;
        setTimeout(connectStream, 3000);
      };
    } catch (_) {}
  }

  // استقبال الأحداث الفورية بين التبويبات والـ iframes
  if (channel) {
    channel.onmessage = (e) => {
      dispatch(e.data);
    };
  }

  window.JokerBridge = {
    tabId: TAB_ID,

    async getState() {
      const res = await fetch('/api/joker-hub?action=state');
      const data = await res.json();
      return data.state;
    },

    async emit(type, payload = {}, target = 'all') {
      const cid = 'ev_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
      const source = typeof location !== 'undefined' ? location.pathname : 'unknown';
      const enrichedPayload = payload && typeof payload === 'object' ? { ...payload, _cid: cid } : { value: payload, _cid: cid };
      const body = {
        type,
        source,
        target,
        payload: enrichedPayload,
        _cid: cid,
        _originTabId: TAB_ID,
      };

      // Mark locally so SSE echo doesn't double-trigger on the sender tab
      markSeen(cid);

      if (channel) {
        try {
          channel.postMessage(body);
        } catch (_) {}
      }

      const res = await fetch('/api/joker-hub', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      return res.json();
    },

    onEvent(callback) {
      if (typeof callback !== 'function') return () => {};
      listeners.add(callback);
      return () => listeners.delete(callback);
    },

    // أوامر سريعة للربط بين الصفحات
    openPage(route, meta = {}) {
      return this.emit('navigate', { route, ...meta });
    },
    selectProject(slug, meta = {}) {
      return this.emit('set_project', { slug, ...meta });
    },
    pushLead(lead) {
      return this.emit('add_lead', lead, '/crm');
    },
    syncCrm(payload = {}) {
      return this.emit('sync_crm', payload, '/crm');
    },
    sendMeetingSignal(payload = {}) {
      return this.emit('meeting_signal', payload, 'all');
    },
  };

  connectStream();
})();
