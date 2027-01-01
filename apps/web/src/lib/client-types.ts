export interface PublicTicketCategory {
  _id?: string;
  name: string;
  price: number;
  capacity?: number;
  soldCount?: number;
  description?: string;
}

export interface PublicEventItem {
  _id: string;
  name: string;
  slug: string;
  shortDescription?: string;
  category: string;
  eventType?: string;
  bannerUrl?: string;
  thumbnailUrl?: string;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  venue?: string;
  city?: string;
  capacity?: number;
  registrationCount?: number;
  ticketCategories?: PublicTicketCategory[];
  organization?: {
    name: string;
    slug?: string;
    logoUrl?: string;
  };
}

export interface PublicEventsResponse {
  events: PublicEventItem[];
  total: number;
  page: number;
  totalPages: number;
  facets?: {
    categories: string[];
    cities: string[];
  };
}

export function formatEventPrice(event: PublicEventItem): string {
  const categories = event.ticketCategories || [];
  if (categories.length === 0) return "Free";
  const prices = categories.map((c) => Number(c.price || 0));
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  if (max === 0) return "Free";
  if (min === 0) return `Free – ₹${max.toLocaleString("en-IN")}`;
  if (min === max) return `₹${min.toLocaleString("en-IN")}`;
  return `From ₹${min.toLocaleString("en-IN")}`;
}

export function formatEventDateShort(iso: string, timeZone?: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: timeZone || "UTC",
    }).format(new Date(iso));
  } catch {
    return new Date(iso).toLocaleDateString();
  }
}
