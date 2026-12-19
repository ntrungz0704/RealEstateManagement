export interface ShortlistItem {
  id: string;
  propertyId: string;
  note: string | null;
  createdAt: string;
  updatedAt: string;
  propertyCode: string | null;
  propertyTitle: string | null;
  transactionType: string | null;
  propertyTypeCode: string | null;
  price: number | null;
  area: number | null;
  availabilityStatus: string | null;
  propertyDeleted: boolean;
  propertyMissing: boolean;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const data = (await res.json()) as { error?: { message?: string } };
      if (data?.error?.message) {
        message = data.error.message;
      }
    } catch {
      // ignore non-json error body
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export async function fetchShortlist(): Promise<ShortlistItem[]> {
  const res = await requestJson<{ items: ShortlistItem[] }>("/api/v1/shortlist");
  return res.items;
}

export async function addToShortlist(
  propertyId: string,
  note?: string | null,
): Promise<ShortlistItem> {
  const res = await requestJson<{ item: ShortlistItem }>("/api/v1/shortlist", {
    method: "POST",
    body: JSON.stringify({ propertyId, note }),
  });
  return res.item;
}

export async function updateShortlistNote(
  propertyId: string,
  note: string | null,
): Promise<ShortlistItem> {
  const res = await requestJson<{ item: ShortlistItem }>(
    `/api/v1/shortlist/${encodeURIComponent(propertyId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ note }),
    },
  );
  return res.item;
}

export async function removeFromShortlist(
  propertyId: string,
): Promise<{ deleted: boolean }> {
  return requestJson<{ deleted: boolean }>(
    `/api/v1/shortlist/${encodeURIComponent(propertyId)}`,
    {
      method: "DELETE",
    },
  );
}