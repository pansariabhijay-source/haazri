// Thin JSON client for the Haazri API.
export class ApiError extends Error {
  constructor(status, body) { super(body?.error || `HTTP ${status}`); this.status = status; this.body = body; }
}

async function request(method, path, body, raw = false) {
  const init = { method, headers: {} };
  if (body instanceof Blob) { init.body = body; init.headers['content-type'] = body.type || 'application/octet-stream'; }
  else if (body !== undefined) { init.body = JSON.stringify(body); init.headers['content-type'] = 'application/json'; }
  const res = await fetch(path, init);
  if (raw) {
    if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => ({})));
    return res;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

export const api = {
  config: () => request('GET', '/api/config'),
  state: (worker) => request('GET', `/api/state?worker=${encodeURIComponent(worker)}`),
  understand: (body) => request('POST', '/api/understand', body),
  saveLog: (body) => request('POST', '/api/logs', body),
  patchLog: (id, body) => request('PATCH', `/api/logs/${id}`, body),
  deleteLog: (id, actor = 'worker') => request('DELETE', `/api/logs/${id}?actor=${actor}`),
  confirmLink: (id) => request('POST', `/api/logs/${id}/confirm-link`, {}),
  confirmView: (token) => request('GET', `/api/confirm/${token}`),
  confirmAnswer: (token, answer) => request('POST', `/api/confirm/${token}`, { answer }),
  certificate: (worker) => request('GET', `/api/certificate?worker=${encodeURIComponent(worker)}`),
  issueCertificate: (worker) => request('POST', '/api/certificate', { worker }),
  verify: (code) => request('GET', `/api/verify/${encodeURIComponent(code)}`),
  complaint: (worker, contractor) => request('GET', `/api/complaint?worker=${encodeURIComponent(worker)}${contractor ? `&contractor=${encodeURIComponent(contractor)}` : ''}`),
  fileComplaint: (worker, contractor) => request('POST', '/api/complaint', { worker, contractor }),
  helper: () => request('GET', '/api/helper'),
  events: (worker) => request('GET', `/api/events?limit=40${worker ? `&worker=${worker}` : ''}`),
  reset: () => request('POST', '/api/reset', {}),
  stt: (blob, lang, worker) => request('POST', `/api/stt?lang=${encodeURIComponent(lang)}&worker=${encodeURIComponent(worker)}`, blob),
  tts: (text, pace) => request('POST', '/api/tts', { text, pace }, true),
};
