import { apiFetch } from './apiClient';

export async function assessmentRequest(path, body, signal) {
  const response = await apiFetch(`/api/assessments${path}`, {
    signal,
    ...(body === undefined ? {} : {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || 'Could not reach the assessment service.');
  return data;
}

export function assessmentLink(id) {
  return `${window.location.origin}${window.location.pathname}#exam-id=${id}`;
}
