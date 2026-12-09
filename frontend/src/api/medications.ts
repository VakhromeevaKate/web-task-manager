import type { Medication, MedicationInput, Intake, Analytics, Status } from "../types/medications";
const API_URL = import.meta.env.VITE_API_URL ?? '/api';
async function request<T>(path: string, options?: RequestInit): Promise<T> {
    const res = await fetch(`${API_URL}${path}`, {
        headers: { "Content-Type": "application/json" },
        ...options,
    });
    if (!res.ok) {
        let detail = `HTTP ${res.status}`;
        try {
            const body = await res.json();
            if (body?.detail) {
                detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
            }
        }
        catch {
            /* ignore */
        }
        throw new Error(detail);
    }
    if (res.status === 204)
        return undefined as T;
    return res.json() as Promise<T>;
}
export const medApi = {
    list: () => request<Medication[]>('/medications'),
    create: (data: MedicationInput) => request<Medication>('/medications', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: number, data: MedicationInput) => request<Medication>(`/medications/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id: number) => request<void>(`/medications/${id}`, { method: 'DELETE' }),
    intakes: (start: string, end: string) => request<Intake[]>(`/intakes?${new URLSearchParams({ start, end })}`),
    status: (id: number, status: Status, now: string) => request<Intake>(`/intakes/${id}`, { method: 'PATCH', body: JSON.stringify({ status, now }) }),
    analytics: (start: string, end: string, now: string) => request<Analytics>(`/analytics?${new URLSearchParams({ start, end, now })}`),
};
