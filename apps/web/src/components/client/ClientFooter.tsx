"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Ticket } from "lucide-react";

export function ClientFooter() {
  const [year, setYear] = useState<number | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setYear(new Date().getFullYear()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <footer className="ev-footer">
      <div className="ev-container">
        <div className="ev-footer-grid">
          <div>
            <Link href="/" className="ev-brand" style={{ marginBottom: 14 }}>
              <span className="ev-brand-mark">
                <Ticket size={18} />
              </span>
              <span>Eventora</span>
            </Link>
            <p style={{ color: "#9b9b9b", fontSize: 14, lineHeight: 1.6, maxWidth: 320, margin: "12px 0 0" }}>
              Every event. Every pass. One platform. Discover curated experiences, book digital passes, and breeze through check-in.
            </p>
          </div>

          <div>
            <h4>Discover</h4>
            <div className="ev-footer-links">
              <Link href="/explore">All Events</Link>
              <Link href="/explore?sort=popular">Trending</Link>
              <Link href="/explore?date=week">This Week</Link>
              <Link href="/explore?price=free">Free Events</Link>
            </div>
          </div>

          <div>
            <h4>Categories</h4>
            <div className="ev-footer-links">
              <Link href="/explore?category=Music">Music &amp; Entertainment</Link>
              <Link href="/explore?category=Technology">Technology</Link>
              <Link href="/explore?category=Business">Business</Link>
              <Link href="/explore?category=Workshop">Workshops</Link>
            </div>
          </div>

          <div>
            <h4>Account</h4>
            <div className="ev-footer-links">
              <Link href="/account">My Tickets</Link>
              <Link href="/login">Customer Sign In</Link>
              <Link href="/signup">Create Account</Link>
              <Link href="/organizer/login">Organizer Portal</Link>
            </div>
          </div>
        </div>

        <div className="ev-footer-bottom">
          <span>© {year ?? ""} Eventora. All rights reserved.</span>
          <span>Digital Passes &amp; Live Event Operations</span>
        </div>
      </div>
    </footer>
  );
}
