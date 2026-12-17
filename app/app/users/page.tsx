"use client";

import { useCallback, useEffect, useState } from "react";
import EditPasswordGate from "../components/EditPasswordGate";

type StaffUser = {
  id: string;
  username: string;
  display_name: string;
  is_active: boolean;
  created_at: string;
};

type PendingAction =
  | { type: "create"; displayName: string; username: string; password: string }
  | { type: "toggle"; user: StaffUser; nextActive: boolean }
  | { type: "reset"; user: StaffUser; newPassword: string };

export default function UsersPage() {
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [currentUid, setCurrentUid] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);

  const [resetTarget, setResetTarget] = useState<StaffUser | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState("");

  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadUsers = useCallback(async () => {
    const res = await fetch("/api/users");
    if (res.ok) setUsers(await res.json());
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/users").then((r) => (r.ok ? r.json() : [])),
      fetch("/api/auth/me").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([list, me]) => {
        if (!active) return;
        setUsers(Array.isArray(list) ? list : []);
        setCurrentUid(me?.user?.uid ?? null);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function executePendingAction(editPassword: string) {
    if (!pendingAction) return;
    setBanner(null);

    if (pendingAction.type === "create") {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-edit-password": editPassword,
        },
        body: JSON.stringify({
          displayName: pendingAction.displayName,
          username: pendingAction.username,
          password: pendingAction.password,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setBanner({
          type: "success",
          text: `User ${data.user.display_name} (@${data.user.username}) created.`,
        });
        setDisplayName("");
        setUsername("");
        setPassword("");
        loadUsers();
      } else {
        setBanner({ type: "error", text: data.error || "Failed to add user." });
      }
    } else if (pendingAction.type === "toggle") {
      const res = await fetch(`/api/users/${pendingAction.user.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-edit-password": editPassword,
        },
        body: JSON.stringify({ isActive: pendingAction.nextActive }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setBanner({
          type: "success",
          text: `@${pendingAction.user.username} ${pendingAction.nextActive ? "enabled" : "disabled"}.`,
        });
        loadUsers();
      } else {
        setBanner({ type: "error", text: data.error || "Failed to update user." });
      }
    } else if (pendingAction.type === "reset") {
      const res = await fetch(`/api/users/${pendingAction.user.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-edit-password": editPassword,
        },
        body: JSON.stringify({ password: pendingAction.newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setBanner({
          type: "success",
          text: `Password reset for @${pendingAction.user.username}.`,
        });
        setResetTarget(null);
        setResetPasswordVal("");
      } else {
        setBanner({ type: "error", text: data.error || "Failed to reset password." });
      }
    }

    setPendingAction(null);
  }

  function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);
    setPendingAction({
      type: "create",
      displayName: displayName.trim(),
      username: username.trim().toLowerCase(),
      password,
    });
  }

  function gateTitle(): { title: string; desc: string; label: string } {
    if (!pendingAction) return { title: "", desc: "", label: "Confirm" };
    if (pendingAction.type === "create") {
      return {
        title: `Add User @${pendingAction.username}`,
        desc: "Enter the edit password to create this staff login account.",
        label: "Create User",
      };
    }
    if (pendingAction.type === "toggle") {
      return {
        title: `${pendingAction.nextActive ? "Enable" : "Disable"} @${pendingAction.user.username}`,
        desc: "Enter the edit password to change this user's access.",
        label: pendingAction.nextActive ? "Enable User" : "Disable User",
      };
    }
    return {
      title: `Reset Password — @${pendingAction.user.username}`,
      desc: "Enter the edit password to update this user's login password.",
      label: "Reset Password",
    };
  }

  const gate = gateTitle();

  return (
    <main className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Team Users</h1>
        <p className="text-xs text-muted mt-0.5">
          Every user has equal full access to enter &amp; edit inventory. All actions are logged under the signed-in person&apos;s name, with automatic 1-hour logout.
        </p>
      </div>

      {banner && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-sm flex items-center justify-between ${
            banner.type === "success"
              ? "bg-ok-soft border-ok/30 text-ok"
              : "bg-danger-soft border-danger/30 text-danger"
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="text-xs">
            ✕
          </button>
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-5 items-start">
        {/* Add User Card */}
        <form onSubmit={handleCreateSubmit} className="rounded-xl border bg-surface p-5 space-y-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-subtle border-b border-line pb-2">
            Add Person
          </h2>

          <div>
            <label className="block text-xs font-medium text-muted mb-1.5">
              Person Name <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Amit Sharma"
              className="w-full border rounded-lg px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1.5">
              Username <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              required
              pattern="[A-Za-z0-9._-]{2,32}"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. amit"
              className="w-full border rounded-lg px-3 py-2 text-sm font-mono"
            />
            <p className="text-[11px] text-subtle mt-1">
              2-32 chars (letters, numbers, ., _, -)
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1.5">
              Login Password <span className="text-danger">*</span>
            </label>
            <div className="relative">
              <input
                type={showPass ? "text" : "password"}
                required
                minLength={4}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 4 characters"
                className="w-full border rounded-lg pl-3 pr-14 py-2 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-medium text-muted hover:text-ink"
              >
                {showPass ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="w-full rounded-lg bg-accent text-accent-ink py-2 text-sm font-medium hover:opacity-90 transition-opacity"
          >
            Add Staff User
          </button>
          <p className="text-[11px] text-subtle">
            Requires the Edit Password to confirm user changes.
          </p>
        </form>

        {/* Users List */}
        <section className="lg:col-span-2 rounded-xl border bg-surface overflow-hidden">
          <div className="px-4 py-3 border-b flex items-center justify-between">
            <h2 className="text-sm font-semibold">
              Staff Accounts{" "}
              <span className="text-xs font-normal text-subtle">({users.length})</span>
            </h2>
            <span className="text-[11px] text-muted">Equal permissions for all active users</span>
          </div>

          {loading ? (
            <p className="py-10 text-center text-sm text-muted">Loading users...</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b bg-soft/45 text-left text-[11px] uppercase tracking-wider text-subtle">
                    <th className="py-2.5 pl-4 pr-3 font-medium">Person</th>
                    <th className="py-2.5 pr-3 font-medium">Username</th>
                    <th className="py-2.5 pr-3 font-medium">Status</th>
                    <th className="py-2.5 pr-3 font-medium">Created</th>
                    <th className="py-2.5 pr-4 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {users.map((u) => {
                    const isSelf = u.id === currentUid;
                    return (
                      <tr key={u.id} className="hover:bg-surface-hover transition-colors">
                        <td className="py-2.5 pl-4 pr-3 font-medium">
                          {u.display_name}
                          {isSelf && (
                            <span className="ml-1.5 rounded-full bg-accent-soft text-accent px-1.5 py-0.5 text-[10px] font-semibold">
                              You
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-muted">@{u.username}</td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              u.is_active ? "bg-ok-soft text-ok" : "bg-soft text-subtle"
                            }`}
                          >
                            {u.is_active ? "Active" : "Disabled"}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 text-muted whitespace-nowrap">
                          {new Date(u.created_at).toLocaleDateString()}
                        </td>
                        <td className="py-2.5 pr-4 text-right whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setResetTarget(u);
                                setResetPasswordVal("");
                              }}
                              className="rounded-md border px-2 py-1 text-[11px] font-medium text-muted hover:text-ink hover:bg-soft"
                            >
                              Reset Password
                            </button>
                            {!isSelf && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingAction({
                                    type: "toggle",
                                    user: u,
                                    nextActive: !u.is_active,
                                  })
                                }
                                className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                                  u.is_active
                                    ? "border-danger/30 bg-danger-soft text-danger"
                                    : "border-ok/30 bg-ok-soft text-ok"
                                }`}
                              >
                                {u.is_active ? "Disable" : "Enable"}
                              </button>
                            )}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Reset password prompt */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setResetTarget(null);
          }}
        >
          <div className="w-full max-w-sm rounded-xl border bg-surface text-ink p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-semibold">
                New Password for @{resetTarget.username}
              </h2>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="text-sm text-muted hover:text-ink px-1.5"
              >
                ✕
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setPendingAction({
                  type: "reset",
                  user: resetTarget,
                  newPassword: resetPasswordVal,
                });
                setResetTarget(null);
              }}
              className="space-y-3 text-sm"
            >
              <div>
                <label className="block text-xs font-medium text-muted mb-1">New Login Password</label>
                <input
                  type="password"
                  required
                  minLength={4}
                  autoFocus
                  value={resetPasswordVal}
                  onChange={(e) => setResetPasswordVal(e.target.value)}
                  placeholder="Min 4 characters"
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="rounded-lg border px-3 py-1.5 text-xs hover:bg-soft"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-accent text-accent-ink px-4 py-1.5 text-xs font-medium"
                >
                  Continue
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {pendingAction && (
        <EditPasswordGate
          title={gate.title}
          description={gate.desc}
          confirmLabel={gate.label}
          onUnlocked={(pw) => executePendingAction(pw)}
          onClose={() => setPendingAction(null)}
        />
      )}
    </main>
  );
}
