export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type Json = string | number | boolean | null | Array<Json> | { [key: string]: Json };
export type Body = { [key: string]: Json };

export async function api<T>(path: string, body?: Body): Promise<T> {
  const res = await fetch(
    path,
    body && {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      res.status,
      typeof data.detail === "string" ? data.detail : "Request failed",
    );
  }
  return data as T;
}
