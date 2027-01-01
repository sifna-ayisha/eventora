"use client";

import Link from "next/link";
import { Calendar, Heart, MapPin } from "lucide-react";
import { mediaUrl } from "@/lib/api";
import {
  formatEventDateShort,
  formatEventPrice,
  type PublicEventItem,
} from "@/lib/client-types";

interface EventCardProps {
  event: PublicEventItem;
  isFavorite?: boolean;
  onToggleFavorite?: (eventId: string) => void;
}

export function EventCard({
  event,
  isFavorite = false,
  onToggleFavorite,
}: EventCardProps) {
  const image = mediaUrl(event.thumbnailUrl || event.bannerUrl);
  const priceLabel = formatEventPrice(event);
  const isFree = priceLabel === "Free";
  const locationLabel =
    [event.venue, event.city].filter(Boolean).join(", ") || "Online / TBA";

  return (
    <Link href={`/e/${event.slug}`} className="ev-card">
      <div className="ev-card-media">
        {image ? (
          <img
            src={image}
            alt={event.name}
            className="ev-card-img"
            loading="lazy"
          />
        ) : (
          <div className="ev-card-fallback">
            {event.name.slice(0, 1).toUpperCase()}
          </div>
        )}
        <div className="ev-card-top">
          <span className={`ev-badge ${isFree ? "ev-badge-gold" : ""}`}>
            {event.category || "Event"}
          </span>
          {onToggleFavorite && (
            <button
              type="button"
              className={`ev-fav-btn ${isFavorite ? "active" : ""}`}
              aria-label={isFavorite ? "Remove from favorites" : "Save event"}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onToggleFavorite(event._id);
              }}
            >
              <Heart size={15} fill={isFavorite ? "currentColor" : "none"} />
            </button>
          )}
        </div>
      </div>

      <div className="ev-card-body">
        <div className="ev-card-meta">
          <Calendar size={13} />
          <span>{formatEventDateShort(event.startsAt, event.timeZone)}</span>
        </div>
        <h3 className="ev-card-title">{event.name}</h3>
        <div className="ev-card-loc">
          <MapPin size={14} style={{ flexShrink: 0 }} />
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {locationLabel}
          </span>
        </div>
        <div className="ev-card-footer">
          <span className="ev-card-org">
            {event.organization?.name || "Eventora Host"}
          </span>
          <span className="ev-card-price">{priceLabel}</span>
        </div>
      </div>
    </Link>
  );
}
