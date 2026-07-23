import Link from "next/link";
import { redirect } from "next/navigation";
import { requirePageSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getQueue, queueNames, type QueueKey } from "@/lib/queues";

export const dynamic = "force-dynamic";

export default async function QueueAdminPage() {
  const session = await requirePageSession();
  if (session.user.role !== "ADMIN") redirect("/app");
  const membership = session.user.memberships[0];
  const [queues, auditItems] = await Promise.all([
    Promise.all((Object.keys(queueNames) as QueueKey[]).map(async (key) => ({
      key,
      name: queueNames[key],
      counts: await getQueue(key).getJobCounts("waiting", "active", "completed", "failed", "delayed", "paused"),
    }))),
    db.auditLog.findMany({
      where: { workspaceId: membership.workspaceId },
      include: { user: { select: { email: true, displayName: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);

  return <main className="admin-page">
    <div className="admin-heading">
      <div><span className="eyebrow">Protected operations</span><h1>Queues & audit log</h1><p>Live BullMQ depth and the latest workspace security events.</p></div>
      <Link className="secondary-button" href="/app">Back to dashboard</Link>
    </div>
    <section className="queue-grid">
      {queues.map((queue) => <article className="panel queue-card" key={queue.key}>
        <span className="section-kicker">{queue.key}</span><h2>{queue.name}</h2>
        <dl>{Object.entries(queue.counts).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      </article>)}
    </section>
    <section className="panel table-panel">
      <div className="panel-heading padded"><div><span className="section-kicker">Security trail</span><h2>Recent audit events</h2></div><span>{auditItems.length} events</span></div>
      <div className="table-wrap"><table><thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Entity</th><th>IP hash</th></tr></thead><tbody>
        {auditItems.map((item) => <tr key={item.id}><td>{item.createdAt.toLocaleString()}</td><td>{item.user?.displayName || item.user?.email || "System"}</td><td><strong>{item.action}</strong></td><td>{item.entityType}{item.entityId ? ` · ${item.entityId}` : ""}</td><td>{item.ipHash?.slice(0, 16) || "—"}</td></tr>)}
      </tbody></table></div>
    </section>
  </main>;
}
