"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, Search, Ticket, User, X } from "lucide-react";
import { apiFetch } from "@/lib/api";

export function ClientNavbar() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [user, setUser] = useState<{ name: string; role?: string } | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<{ user: { name: string; role?: string } }>("/auth/customers/me")
      .then((res) => {
        if (active && res?.user) setUser(res.user);
      })
      .catch(() => {
        // Guest visitor
      });
    return () => {
      active = false;
    };
  }, []);

  const links = [
    { href: "/explore", label: "Explore" },
    { href: "/explore?sort=popular", label: "Trending" },
    { href: "/explore?price=free", label: "Free Events" },
    { href: "/account", label: "My Tickets" },
  ];

  return (
    <header className="ev-nav">
      <div className="ev-container ev-nav-inner">
        <Link href="/" className="ev-brand">
          <span className="ev-brand-mark">
            <Ticket size={18} />
          </span>
          <span>Eventora</span>
        </Link>

        <nav className="ev-nav-links" aria-label="Primary">
          {links.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`ev-nav-link ${pathname === item.href ? "active" : ""}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="ev-nav-actions">
          <Link href="/explore" className="ev-btn ev-btn-ghost-dark" aria-label="Search events">
            <Search size={15} />
            <span>Search</span>
          </Link>
          {user ? (
            <Link href="/account" className="ev-btn ev-btn-coral">
              <User size={15} />
              <span>{user.name.split(" ")[0]}</span>
            </Link>
          ) : (
            <>
              <Link href="/login" className="ev-btn ev-btn-ghost-dark">
                Sign In
              </Link>
              <Link href="/signup" className="ev-btn ev-btn-coral">
                Get Started
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="ev-mobile-toggle"
          aria-label="Toggle navigation menu"
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      <div className={`ev-mobile-drawer ${menuOpen ? "open" : ""}`}>
        {links.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="ev-nav-link"
            onClick={() => setMenuOpen(false)}
          >
            {item.label}
          </Link>
        ))}
        <div style={{ display: "flex", gap: 10, paddingTop: 8 }}>
          {user ? (
            <Link
              href="/account"
              className="ev-btn ev-btn-coral"
              onClick={() => setMenuOpen(false)}
            >
              My Account ({user.name.split(" ")[0]})
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="ev-btn ev-btn-ghost-dark"
                onClick={() => setMenuOpen(false)}
              >
                Sign In
              </Link>
              <Link
                href="/signup"
                className="ev-btn ev-btn-coral"
                onClick={() => setMenuOpen(false)}
              >
                Sign Up
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
