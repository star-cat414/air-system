import type { Metadata } from "next";
import { ShieldCheck, UsersRound } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { requirePermission } from "@/lib/auth";
import { listUsers } from "@/services/users";

export const metadata: Metadata = {
  title: "Users",
};

function formatTimestamp(value: string | null): string {
  if (!value) {
    return "Never";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Unknown";
  }
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(date);
}

function roleLabel(roles: { name: string }[]): string {
  if (!roles.length) {
    return "No role";
  }
  return roles.map((role) => role.name).join(", ");
}

export default async function UsersPage() {
  await requirePermission("users:read");
  const users = await listUsers();
  const activeCount = users.filter((user) => user.is_active).length;

  return (
    <>
      <PageHeader
        eyebrow="Platform"
        title="User access"
        description="Accounts, assigned roles and access status. Only administrators can manage users; passwords and password hashes are never displayed."
        badge={`${users.length} account${users.length === 1 ? "" : "s"}`}
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-soc-line bg-soc-panel/70 p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-soc-faint">
            Total accounts
          </p>
          <p className="mt-2 text-2xl font-semibold text-soc-text">{users.length}</p>
        </div>
        <div className="rounded-xl border border-soc-line bg-soc-panel/70 p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-soc-faint">
            Active
          </p>
          <p className="mt-2 text-2xl font-semibold text-soc-green">{activeCount}</p>
        </div>
        <div className="rounded-xl border border-soc-line bg-soc-panel/70 p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-soc-faint">
            Inactive
          </p>
          <p className="mt-2 text-2xl font-semibold text-soc-amber">
            {users.length - activeCount}
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-soc-line bg-soc-panel/70">
        <div className="flex items-center gap-2 border-b border-soc-line px-4 py-3">
          <UsersRound className="size-4 text-soc-accent" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-soc-text">Accounts</h3>
          <span className="ml-auto flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Backend enforced
          </span>
        </div>

        {users.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-soc-muted">
            No user accounts were returned by the control plane.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-soc-raised font-mono text-[9px] uppercase tracking-[0.12em] text-soc-faint">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Account</th>
                  <th scope="col" className="px-4 py-3 font-medium">Roles</th>
                  <th scope="col" className="px-4 py-3 font-medium">Status</th>
                  <th scope="col" className="px-4 py-3 font-medium">Last sign-in</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-soc-line/70">
                {users.map((account) => (
                  <tr key={account.id} className="align-middle">
                    <td className="px-4 py-3">
                      <p className="font-medium text-soc-text">{account.username}</p>
                      <p className="text-xs text-soc-faint">{account.email}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] uppercase tracking-[0.08em] text-soc-muted">
                      {roleLabel(account.roles)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] ${
                          account.is_active
                            ? "border-soc-green/25 bg-soc-green/10 text-soc-green"
                            : "border-soc-amber/25 bg-soc-amber/10 text-soc-amber"
                        }`}
                      >
                        {account.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-soc-muted">
                      {formatTimestamp(account.last_login_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="mt-4 text-[11px] leading-5 text-soc-faint">
        Account creation, role assignment and deactivation are performed through the
        administrator API. The initial administrator is created with the backend CLI.
      </p>
    </>
  );
}
