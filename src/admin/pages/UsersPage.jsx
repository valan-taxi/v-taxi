import React, { useCallback, useEffect, useState } from "react";
import { Edit2, Plus, Shield, X } from "lucide-react";
import AdminLayout from "../components/AdminLayout";
import {
  adminInputCls,
  adminSelectCls,
  EmptyState,
  StatusBadge,
  TableSkeleton,
} from "../components/UI";
import { adminFetch } from "../utils/api";
import {
  formatIstDateTime,
  ROLE_LABELS,
  TN_DISTRICTS,
} from "../utils/constants";
import { useAuth, useToast } from "../context/AuthContext";

export default function UsersPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    full_name: "",
    email: "",
    mobile: "",
    password: "",
    role: "staff",
    status: "active",
    assigned_districts: [],
  });

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch("/users");
      setUsers(res.users || []);
    } catch (err) {
      showToast(err.message || "Failed to load admin users.", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const openCreate = () => {
    setEditingUser(null);
    setForm({
      full_name: "",
      email: "",
      mobile: "",
      password: "",
      role: "staff",
      status: "active",
      assigned_districts:
        user?.role === "branch_admin" ? [...(user.assigned_districts || [])] : [],
    });
    setModalOpen(true);
  };

  const openEdit = (u) => {
    setEditingUser(u);
    setForm({
      full_name: u.full_name,
      email: u.email,
      mobile: u.mobile,
      password: "",
      role: u.role,
      status: u.status,
      assigned_districts: u.assigned_districts || [],
    });
    setModalOpen(true);
  };

  const toggleDistrict = (d) => {
    setForm((prev) => ({
      ...prev,
      assigned_districts: prev.assigned_districts.includes(d)
        ? prev.assigned_districts.filter((x) => x !== d)
        : [...prev.assigned_districts, d],
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingUser) {
        const body = {
          full_name: form.full_name,
          mobile: form.mobile,
          role: form.role,
          status: form.status,
          assigned_districts: form.assigned_districts,
        };
        if (form.password) body.new_password = form.password;
        await adminFetch(`/users/${editingUser.id}`, { method: "PATCH", body });
        showToast("Admin user updated.");
      } else {
        await adminFetch("/users", { method: "POST", body: form });
        showToast("Admin user created.");
      }
      setModalOpen(false);
      loadUsers();
    } catch (err) {
      showToast(err.message || "Could not save admin user.", "error");
    } finally {
      setSaving(false);
    }
  };

  const availableDistricts =
    user?.role === "branch_admin"
      ? user.assigned_districts || []
      : TN_DISTRICTS;

  return (
    <AdminLayout
      title="Admin Users & Roles"
      subtitle="Manage Super Admins, Branch Admins, and Staff permissions across districts"
      actions={
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-crimson-600 px-3.5 text-xs font-semibold text-white hover:bg-crimson-700"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Admin User
        </button>
      }
    >
      {loading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : users.length === 0 ? (
        <EmptyState
          icon={Shield}
          title="No admin users in your scope"
          description="Create staff or branch admin accounts to collaborate."
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-3">User ID</th>
                  <th className="px-3 py-3">Name & Contact</th>
                  <th className="px-3 py-3">Role</th>
                  <th className="px-3 py-3">Assigned Districts</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Last Login (IST)</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/80 transition">
                    <td className="px-4 py-3 font-mono text-[11px] font-bold text-navy-900">
                      {u.user_code}
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-navy-900">{u.full_name}</p>
                      <p className="text-[11px] text-slate-500">
                        {u.email} · {u.mobile}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-navy-900">
                        {ROLE_LABELS[u.role] || u.role}
                      </span>
                    </td>
                    <td className="px-3 py-3 max-w-xs">
                      {u.role === "super_admin" ? (
                        <span className="text-slate-500">All 38 Districts</span>
                      ) : u.assigned_districts?.length ? (
                        <span className="text-slate-700">
                          {u.assigned_districts.join(", ")}
                        </span>
                      ) : (
                        <span className="text-slate-400">Assigned records only</span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge status={u.status} />
                    </td>
                    <td className="px-3 py-3 text-[11px] text-slate-500 whitespace-nowrap">
                      {u.last_login_at
                        ? formatIstDateTime(u.last_login_at)
                        : "Never"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEdit(u)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-navy-900 hover:border-crimson-500 hover:text-crimson-600"
                      >
                        <Edit2 className="h-3 w-3" />
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="font-display text-base font-bold text-navy-900">
                {editingUser ? `Edit ${editingUser.full_name}` : "Create Admin User"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              className="flex-1 overflow-y-auto p-5 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Full Name *
                  </label>
                  <input
                    required
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    className={adminInputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Mobile Number *
                  </label>
                  <input
                    required
                    value={form.mobile}
                    onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                    className={adminInputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    disabled={Boolean(editingUser)}
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className={`${adminInputCls} disabled:bg-slate-100`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    {editingUser ? "Reset Password (optional)" : "Password (min 8 chars) *"}
                  </label>
                  <input
                    type="password"
                    required={!editingUser}
                    minLength={8}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder={editingUser ? "Leave blank to keep current" : ""}
                    className={adminInputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Role *
                  </label>
                  <select
                    value={form.role}
                    disabled={user?.role === "branch_admin"}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                    className={adminSelectCls}
                  >
                    {user?.role === "super_admin" && (
                      <>
                        <option value="super_admin">Super Admin</option>
                        <option value="branch_admin">Branch Admin</option>
                      </>
                    )}
                    <option value="staff">Staff</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Account Status
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className={adminSelectCls}
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
              </div>

              {form.role !== "super_admin" && (
                <div>
                  <label className="mb-1.5 block text-[11px] font-semibold text-slate-600">
                    Assigned Districts ({form.assigned_districts.length} selected)
                  </label>
                  <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 p-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {availableDistricts.map((d) => (
                      <label
                        key={d}
                        className="flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={form.assigned_districts.includes(d)}
                          onChange={() => toggleDistrict(d)}
                          className="rounded border-slate-300 text-crimson-600"
                        />
                        <span className="truncate">{d}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-9 rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 rounded-lg bg-crimson-600 px-4 text-xs font-semibold text-white hover:bg-crimson-700 disabled:opacity-60"
                >
                  {saving ? "Saving…" : editingUser ? "Save Changes" : "Create User"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
