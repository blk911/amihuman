// app/(auth)/layout.tsx

import Link from "next/link";
import { Shield } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="min-h-screen flex flex-col"
      style={{
        background: "linear-gradient(135deg, #faf5ff 0%, #fdf4ff 50%, #f3e8ff 100%)",
        position: "relative",
      }}
    >
      {/* Nav */}
      <nav style={{ 
        position: "relative", 
        zIndex: 1, 
        display: "flex", 
        alignItems: "center", 
        justifyContent: "center", 
        padding: "24px",
      }}>
        <Link href="/" style={{ display: "flex", alignItems: "center", gap: "10px", textDecoration: "none" }}>
          <div style={{ 
            width: 36, 
            height: 36, 
            borderRadius: "12px", 
            overflow: "hidden",
            border: "1px solid #e7e5e4",
            boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
          }}>
            <img src="/images/amihuman-logo.png" alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          </div>
          <span style={{ fontSize: "18px", fontWeight: 800, color: "#1c1917", letterSpacing: "-0.3px" }}>AMIHUMAN.NET</span>
        </Link>
      </nav>

      {/* Centered card */}
      <div style={{ 
        flex: 1, 
        display: "flex", 
        alignItems: "center", 
        justifyContent: "center", 
        padding: "24px", 
        position: "relative", 
        zIndex: 1,
      }}>
        <div style={{ 
          width: "100%", 
          maxWidth: "440px", 
          background: "white", 
          borderRadius: "22px", 
          boxShadow: "0 16px 48px rgba(124,58,237,0.12), 0 4px 16px rgba(0,0,0,0.06)",
          border: "1px solid #f5f5f4",
        }}>
          {children}
        </div>
      </div>

      {/* Footer */}
      <footer style={{ 
        textAlign: "center", 
        padding: "16px 24px 24px", 
        fontSize: "12px", 
        color: "#78716c",
      }}>
        © 2026 AMIHUMAN.NET · Invitation-only human network
      </footer>
    </div>
  );
}

