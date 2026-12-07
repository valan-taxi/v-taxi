import React, { useEffect, useState } from "react";
import { Building2, KeyRound, Plus, Save, User } from "lucide-react";
import AdminLayout from "../components/AdminLayout";
import { adminInputCls, StatusBadge } from "../components/UI";
import { adminFetch } from "../utils/api";
import { ROLE_LABELS } from "../utils/constants";
import { useAuth, useToast } from "../context/AuthContext";

export default function SettingsPage() {
  const { user, setUser } = useAuth();
  const { showToast } = useToast();

  const isSuper = user?.role === "super_admin";
  const [tab, setTab] = useState("profile"); // profile | company | masters

  // Profile & notifications
  const [profile, setProfile] = useState({
    full_name: user?.full_name || "",
    mobile: user?.mobile || "",
    notification_preferences: user?.notification_preferences || {
      enquiries: true,
      partners: true,
      drivers: true,
      contacts: true,
      followUps: true,
    },
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Password change
  const [pwForm, setPwForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [savingPw, setSavingPw] = useState(false);

  // Super Admin settings & master lists
  const [company, setCompany] = useState({});
  const [districts, setDistricts] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [services, setServices] = useState([]);
  const [newVehicle, setNewVehicle] = useState({ name: "", capacity: "" });
  const [newService, setNewService] = useState("");
  const [savingCompany, setSavingCompany] = useState(false);

  const loadSettings = async () => {
    try {
      const res = await adminFetch("/settings");
      setCompany(res.settings || {});
      setDistricts(res.districts || []);
      setVehicles(res.vehicleCategories || []);
      setServices(res.serviceTypes || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await adminFetch("/auth/profile", {
        method: "PATCH",
        body: profile,
      });
      setUser(res.user);
      showToast("Profile and notification preferences updated.");
    } catch (err) {
      showToast(err.message || "Failed to update profile.", "error");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      showToast("New passwords do not match.", "error");
      return;
    }
    setSavingPw(true);
    try {
      await adminFetch("/auth/change-password", {
        method: "POST",
        body: {
          currentPassword: pwForm.currentPassword,
          newPassword: pwForm.newPassword,
        },
      });
      setPwForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      showToast("Password changed successfully.");
    } catch (err) {
      showToast(err.message || "Could not change password.", "error");
    } finally {
      setSavingPw(false);
    }
  };

  const handleSaveCompany = async (e) => {
    e.preventDefault();
    setSavingCompany(true);
    try {
      const res = await adminFetch("/settings", { method: "PATCH", body: company });
      setCompany(res.settings || company);
      showToast("Company settings saved.");
    } catch (err) {
      showToast(err.message || "Failed to save settings.", "error");
    } finally {
      setSavingCompany(false);
    }
  };

  const toggleDistrictActive = async (d) => {
    try {
      await adminFetch(`/settings/districts/${d.id}`, {
        method: "PATCH",
        body: { is_active: !d.is_active },
      });
      showToast(`Updated ${d.name}.`);
      loadSettings();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleAddVehicle = async (e) => {
    e.preventDefault();
    if (!newVehicle.name.trim()) return;
    try {
      await adminFetch("/settings/vehicle-categories", {
        method: "POST",
        body: newVehicle,
      });
      setNewVehicle({ name: "", capacity: "" });
      showToast("Vehicle category added.");
      loadSettings();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const toggleVehicleActive = async (v) => {
    try {
      await adminFetch(`/settings/vehicle-categories/${v.id}`, {
        method: "PATCH",
        body: { is_active: !v.is_active },
      });
      loadSettings();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleAddService = async (e) => {
    e.preventDefault();
    if (!newService.trim()) return;
    try {
      await adminFetch("/settings/service-types", {
        method: "POST",
        body: { name: newService.trim() },
      });
      setNewService("");
      showToast("Service type added.");
      loadSettings();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const toggleServiceActive = async (s) => {
    try {
      await adminFetch(`/settings/service-types/${s.id}`, {
        method: "PATCH",
        body: { is_active: !s.is_active },
      });
      loadSettings();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  return (
    <AdminLayout
      title="Settings"
      subtitle="Manage your admin profile, password, company configuration, and master lists"
    >
      <div className="mb-5 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setTab("profile")}
          className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
            tab === "profile"
              ? "bg-navy-900 text-white"
              : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
          }`}
        >
          Profile, Password & Notifications
        </button>
        {isSuper && (
          <>
            <button
              type="button"
              onClick={() => setTab("company")}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                tab === "company"
                  ? "bg-navy-900 text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              Company Details
            </button>
            <button
              type="button"
              onClick={() => setTab("masters")}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                tab === "masters"
                  ? "bg-navy-900 text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              Districts, Vehicles & Services
            </button>
          </>
        )}
      </div>

      {tab === "profile" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Profile & Notification preferences */}
          <form
            onSubmit={handleSaveProfile}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-navy-900 flex items-center gap-2">
                <User className="h-4 w-4 text-crimson-600" />
                Admin Profile & Preferences
              </h2>
              <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                {ROLE_LABELS[user?.role] || user?.role}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Full Name *
                </label>
                <input
                  required
                  value={profile.full_name}
                  onChange={(e) =>
                    setProfile({ ...profile, full_name: e.target.value })
                  }
                  className={adminInputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Mobile Number *
                </label>
                <input
                  required
                  value={profile.mobile}
                  onChange={(e) =>
                    setProfile({ ...profile, mobile: e.target.value })
                  }
                  className={adminInputCls}
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <p className="mb-2 text-xs font-semibold text-navy-900">
                In-Panel Notification Preferences
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700">
                {[
                  { key: "enquiries", label: "New Customer Enquiries" },
                  { key: "partners", label: "New Fleet Partners" },
                  { key: "drivers", label: "New Driver Applications" },
                  { key: "contacts", label: "New Contact Submissions" },
                  { key: "followUps", label: "Follow-up Due & Overdue" },
                ].map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(profile.notification_preferences[item.key])}
                      onChange={(e) =>
                        setProfile({
                          ...profile,
                          notification_preferences: {
                            ...profile.notification_preferences,
                            [item.key]: e.target.checked,
                          },
                        })
                      }
                      className="rounded border-slate-300 text-crimson-600"
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-crimson-600 px-4 text-xs font-semibold text-white hover:bg-crimson-700 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {savingProfile ? "Saving…" : "Save Profile"}
              </button>
            </div>
          </form>

          {/* Change Password */}
          <form
            onSubmit={handleChangePassword}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
          >
            <h2 className="text-sm font-bold text-navy-900 flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-crimson-600" />
              Change Password
            </h2>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Current Password *
                </label>
                <input
                  type="password"
                  required
                  value={pwForm.currentPassword}
                  onChange={(e) =>
                    setPwForm({ ...pwForm, currentPassword: e.target.value })
                  }
                  className={adminInputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  New Password (min 8 characters) *
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={pwForm.newPassword}
                  onChange={(e) =>
                    setPwForm({ ...pwForm, newPassword: e.target.value })
                  }
                  className={adminInputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Confirm New Password *
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={pwForm.confirmPassword}
                  onChange={(e) =>
                    setPwForm({ ...pwForm, confirmPassword: e.target.value })
                  }
                  className={adminInputCls}
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingPw}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-navy-900 px-4 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-50"
              >
                {savingPw ? "Updating…" : "Update Password"}
              </button>
            </div>
          </form>
        </div>
      )}

      {tab === "company" && isSuper && (
        <form
          onSubmit={handleSaveCompany}
          className="max-w-2xl rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
        >
          <h2 className="text-sm font-bold text-navy-900 flex items-center gap-2">
            <Building2 className="h-4 w-4 text-crimson-600" />
            Company & Contact Information
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Company Name
              </label>
              <input
                value={company.company_name || ""}
                onChange={(e) =>
                  setCompany({ ...company, company_name: e.target.value })
                }
                className={adminInputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Tagline
              </label>
              <input
                value={company.company_tagline || ""}
                onChange={(e) =>
                  setCompany({ ...company, company_tagline: e.target.value })
                }
                className={adminInputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Contact Number
              </label>
              <input
                value={company.contact_number || ""}
                onChange={(e) =>
                  setCompany({ ...company, contact_number: e.target.value })
                }
                className={adminInputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Email Address
              </label>
              <input
                type="email"
                value={company.email_address || ""}
                onChange={(e) =>
                  setCompany({ ...company, email_address: e.target.value })
                }
                className={adminInputCls}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Company Logo Path / URL
              </label>
              <input
                value={company.company_logo || ""}
                onChange={(e) =>
                  setCompany({ ...company, company_logo: e.target.value })
                }
                className={adminInputCls}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Corporate Office Address
              </label>
              <textarea
                rows={2}
                value={company.corporate_office_address || ""}
                onChange={(e) =>
                  setCompany({
                    ...company,
                    corporate_office_address: e.target.value,
                  })
                }
                className="w-full rounded-lg border border-slate-200 p-2.5 text-xs focus:border-crimson-500 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingCompany}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-crimson-600 px-4 text-xs font-semibold text-white hover:bg-crimson-700 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {savingCompany ? "Saving…" : "Save Company Settings"}
            </button>
          </div>
        </form>
      )}

      {tab === "masters" && isSuper && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Vehicle Categories */}
          <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-navy-900">
              Vehicle Category Management
            </h2>
            <form onSubmit={handleAddVehicle} className="flex gap-2">
              <input
                value={newVehicle.name}
                onChange={(e) =>
                  setNewVehicle({ ...newVehicle, name: e.target.value })
                }
                placeholder="Category name"
                className={adminInputCls}
              />
              <input
                value={newVehicle.capacity}
                onChange={(e) =>
                  setNewVehicle({ ...newVehicle, capacity: e.target.value })
                }
                placeholder="Capacity"
                className={adminInputCls}
              />
              <button
                type="submit"
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-navy-900 px-3 text-xs font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </form>
            <div className="divide-y divide-slate-100 text-xs">
              {vehicles.map((v) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between py-2.5"
                >
                  <div>
                    <p className="font-semibold text-navy-900">{v.name}</p>
                    <p className="text-[11px] text-slate-500">{v.capacity}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleVehicleActive(v)}
                    className="text-xs"
                  >
                    <StatusBadge status={v.is_active ? "active" : "inactive"} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Service Types */}
          <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-navy-900">
              Service Type Management
            </h2>
            <form onSubmit={handleAddService} className="flex gap-2">
              <input
                value={newService}
                onChange={(e) => setNewService(e.target.value)}
                placeholder="New service type"
                className={adminInputCls}
              />
              <button
                type="submit"
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-navy-900 px-3 text-xs font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </form>
            <div className="divide-y divide-slate-100 text-xs">
              {services.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between py-2.5"
                >
                  <span className="font-medium text-navy-900">{s.name}</span>
                  <button
                    type="button"
                    onClick={() => toggleServiceActive(s)}
                    className="text-xs"
                  >
                    <StatusBadge status={s.is_active ? "active" : "inactive"} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* District Master List */}
          <div className="lg:col-span-12 rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-navy-900">
              Tamil Nadu District Master List ({districts.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 text-xs">
              {districts.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-navy-900 truncate">
                      {d.name}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {d.code} · {d.office_type}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleDistrictActive(d)}
                  >
                    <StatusBadge status={d.is_active ? "active" : "inactive"} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
