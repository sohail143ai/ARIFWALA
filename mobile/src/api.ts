const BASE = process.env.EXPO_PUBLIC_API_URL!;
let token = '';
export const setToken = (t: string) => { token = t; };

export async function api(path: string, body?: object) {
  const res = await fetch(BASE + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? 'Masla hua');
  return data;
}
