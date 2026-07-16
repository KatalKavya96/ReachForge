import { db } from "../lib/db";
import { getEnv } from "../lib/env";
import { hashPassword } from "../lib/security/password";

const env = getEnv();
const passwordHash = await hashPassword(env.ADMIN_PASSWORD);
const workspace = await db.workspace.upsert({
  where: { slug: env.WORKSPACE_SLUG },
  update: { name: env.WORKSPACE_NAME },
  create: { slug: env.WORKSPACE_SLUG, name: env.WORKSPACE_NAME, settings: { create: {} } },
});
const user = await db.user.upsert({
  where: { email: env.ADMIN_EMAIL.toLowerCase() },
  update: { passwordHash, displayName: env.ADMIN_DISPLAY_NAME, active: true, role: "ADMIN" },
  create: { email: env.ADMIN_EMAIL.toLowerCase(), passwordHash, displayName: env.ADMIN_DISPLAY_NAME, role: "ADMIN" },
});
await db.workspaceUser.upsert({
  where: { workspaceId_userId: { workspaceId: workspace.id, userId: user.id } },
  update: { role: "ADMIN" },
  create: { workspaceId: workspace.id, userId: user.id, role: "ADMIN" },
});
process.stdout.write(`Administrator ${user.email} is configured for workspace ${workspace.slug}\n`);
await db.$disconnect();
