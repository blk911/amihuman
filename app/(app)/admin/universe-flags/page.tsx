import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";

export default async function UniverseFlagsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "founder" && user.role !== "admin") redirect("/dashboard");

  const flags = await prisma.universeFlag.findMany({
    where: { active: true },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { user: { select: { firstName: true, lastName: true, email: true } } },
  });

  return (
    <div className="content-col" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div>
        <h1 style={{ fontSize: 20, fontWeight: 800, margin: 0 }}>Universe flags</h1>
        <p style={{ fontSize: 13, color: "#78716c", marginTop: 4 }}>
          Private watch list. Members are not told the reason.
        </p>
      </div>
      {flags.length === 0 ? (
        <p style={{ fontSize: 14, color: "#a8a29e" }}>No active flags.</p>
      ) : (
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 8 }}>
          {flags.filter((flag) => flag.user.email.toLowerCase() !== "admin@amihuman.net").map((flag) => (
            <li key={flag.id} style={{ background: "white", border: "1px solid #e7e5e4", borderRadius: 12, padding: "12px 14px" }}>
              <p style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>
                {flag.user.firstName} {flag.user.lastName}
              </p>
              <p style={{ margin: "4px 0 0", fontSize: 13, color: "#44403c" }}>{flag.reason}</p>
              <p style={{ margin: "4px 0 0", fontSize: 12, color: "#a8a29e" }}>
                {flag.createdAt.toLocaleString("en-US", { timeZone: "America/Denver" })}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
