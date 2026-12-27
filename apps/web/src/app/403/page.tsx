import Link from "next/link";
import { ShieldAlert } from "lucide-react";
export default function AccessDenied() {
  return (
    <main className="portal-auth">
      <section className="portal-auth-card" style={{ textAlign: "center" }}>
        <div className="portal-auth-icon" style={{ margin: "0 auto 20px" }}>
          <ShieldAlert size={23} />
        </div>
        <h1>Access denied</h1>
        <p>
          Your account does not have permission to open this portal or resource.
        </p>
        <Link className="public-primary" href="/">
          Return to Eventora
        </Link>
      </section>
    </main>
  );
}
