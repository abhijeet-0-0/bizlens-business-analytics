import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowDownToLine, LogOut, Save } from "lucide-react";
import {
  Button,
  Card,
  Feedback,
  Field,
  PageHeader,
} from "../components/ui";
import { useWorkspace } from "../context/Workspace";
import { download, message, put } from "../services/api";
import { useData } from "../services/hooks";

function ProfileForm({ original }) {
  const { user, setUser, theme, changeTheme, invalidate, notify } =
    useWorkspace();
  const navigate = useNavigate();
  const [profile, setProfile] = useState(original);
  const [saving, setSaving] = useState(false);
  const [changing, setChanging] = useState(false);
  const [error, setError] = useState("");
  const [reportType, setReportType] = useState("products");

  const update = (key, value) =>
    setProfile((old) => ({ ...old, [key]: value }));

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const updated = await put("/settings", { ...profile, theme });
      setProfile(updated);
      setUser((old) => ({ ...old, ...updated }));
      invalidate();
      notify("Settings saved.");
    } catch (err) {
      setError(message(err));
    } finally {
      setSaving(false);
    }
  }

  async function password(event) {
    event.preventDefault();
    setChanging(true);
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (values.new_password !== values.confirm_password) {
      notify("Passwords do not match.", "error");
      setChanging(false);
      return;
    }
    try {
      await put("/settings/password", values);
      setUser(null);
      navigate("/login");
      notify("Password changed. Sign in again.");
    } catch (err) {
      notify(message(err), "error");
    } finally {
      setChanging(false);
    }
  }

  const exportReport = (format) =>
    download("/reports/generate", format, {}, { type: reportType, format }).catch(
      (err) => notify(message(err), "error"),
    );

  return (
    <>
      <form onSubmit={save}>
        <Card title="Profile & display preferences">
          <div className="form-grid">
            {[
              ["full_name", "Full name", 120],
              ["business_name", "Business name", 160],
              ["business_category", "Business category", 100],
            ].map(([key, label, max]) => (
              <Field key={key} label={label}>
                <input
                  value={profile[key] || ""}
                  onChange={(event) => update(key, event.target.value)}
                  maxLength={max}
                  required={key !== "business_category"}
                />
              </Field>
            ))}
            {!user.is_demo && (
              <Field label="Email address">
                <input type="email" readOnly value={profile.email} />
              </Field>
            )}
            <Field label="Display currency">
              <select
                value={profile.currency}
                onChange={(event) => update("currency", event.target.value)}
              >
                {["INR", "USD", "EUR", "GBP", "AED"].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </Field>
            <Field label="Theme">
              <select
                value={theme}
                onChange={(event) => changeTheme(event.target.value)}
              >
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </Field>
          </div>
          {error && (
            <div className="inline-error" role="alert">
              {error}
            </div>
          )}
          <div className="modal-actions">
            <Button variant="primary" type="submit" busy={saving}>
              <Save size={15} /> Save settings
            </Button>
          </div>
        </Card>
      </form>

      <Card
        title="Export summary report"
        caption="Download your business or product profit report in PDF, CSV, or Excel."
      >
        <div className="form-grid">
          <Field label="Report type">
            <select
              value={reportType}
              onChange={(event) => setReportType(event.target.value)}
            >
              <option value="products">Product profitability</option>
              <option value="business">Business performance</option>
              <option value="expenses">Expense summary</option>
            </select>
          </Field>
        </div>
        <div className="actions">
          {["pdf", "csv", "xlsx"].map((format) => (
            <Button key={format} onClick={() => exportReport(format)}>
              <ArrowDownToLine size={15} />{" "}
              {format === "xlsx" ? "Excel" : format.toUpperCase()}
            </Button>
          ))}
        </div>
      </Card>

      {!user.is_demo && (
        <Card
          title="Change password"
          caption="Updating your password signs out all existing sessions."
        >
          <form onSubmit={password}>
            <div className="form-grid">
              {[
                ["current_password", "Current password"],
                ["new_password", "New password"],
                ["confirm_password", "Confirm new password"],
              ].map(([name, label], index) => (
                <Field key={name} label={label}>
                  <input
                    name={name}
                    type="password"
                    autoComplete={index ? "new-password" : "current-password"}
                    minLength={index ? 10 : undefined}
                    maxLength={72}
                    required
                  />
                </Field>
              ))}
            </div>
            <div className="modal-actions">
              <Button variant="primary" type="submit" busy={changing}>
                Update password
              </Button>
            </div>
          </form>
        </Card>
      )}
    </>
  );
}

export function SettingsPage() {
  const source = useData("/settings");
  const { logout, notify } = useWorkspace();
  const navigate = useNavigate();
  return (
    <>
      <PageHeader
        title="Settings & exports"
        description="Manage your workspace profile, currency, theme, and report exports."
        aside={
          <Button
            onClick={async () => {
              try {
                await logout();
                navigate("/");
              } catch (error) {
                notify(message(error), "error");
              }
            }}
          >
            <LogOut size={16} /> Sign out
          </Button>
        }
      />
      <Feedback {...source} />
      {source.data && <ProfileForm original={source.data} />}
    </>
  );
}
