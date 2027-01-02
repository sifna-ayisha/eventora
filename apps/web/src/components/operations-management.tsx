"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Download, Plus, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { ErrorPanel, LoadingPanel } from "@/components/portal-shell";

type SubTab = "sessions" | "team" | "tasks" | "expenses" | "resources" | "reports";

type SessionRow = { _id: string; title: string; startsAt: string; endsAt: string; stage?: string };
type TeamRow = { _id: string; name: string; email: string; role: string; isActive: boolean };
type TaskRow = { _id: string; title: string; status: string; priority: string; dueAt?: string };
type ExpenseRow = { _id: string; title: string; category: string; amount: number; status: string; vendor?: string };
type ResourceRow = { _id: string; name: string; category: string; quantity: number };
type ReportData = {
  summary: {
    speakers: number;
    sessions: number;
    teamMembers: number;
    tasksTotal: number;
    tasksCompleted: number;
    expensesTotal: number;
  };
};

export function OperationsManagement({ eventId }: { eventId: string }) {
  const [subTab, setSubTab] = useState<SubTab>("sessions");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [team, setTeam] = useState<TeamRow[]>([]);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [totalSpent, setTotalSpent] = useState(0);
  const [resources, setResources] = useState<ResourceRow[]>([]);
  const [report, setReport] = useState<ReportData | null>(null);

  // Forms
  const [sessionForm, setSessionForm] = useState({ title: "", stage: "", startsAt: "", endsAt: "" });
  const [teamForm, setTeamForm] = useState({ name: "", email: "", role: "COORDINATOR" });
  const [taskForm, setTaskForm] = useState({
    title: "",
    description: "",
    category: "Venue & Logistics",
    assignedName: "",
    priority: "MEDIUM",
    status: "TODO",
    startDate: "",
    dueAt: "",
    estimatedBudget: "",
    progress: "0",
    notes: "",
  });
  const [taskSearch, setTaskSearch] = useState("");
  const [taskStatusFilter, setTaskStatusFilter] = useState("");
  const [taskPriorityFilter, setTaskPriorityFilter] = useState("");
  const [expenseForm, setExpenseForm] = useState({ title: "", category: "Venue", amount: "" });
  const [resourceForm, setResourceForm] = useState({ name: "", category: "EQUIPMENT", quantity: "1" });

  const loadAll = useCallback(async () => {
    setError("");
    try {
      const [sRes, tRes, kRes, eRes, rRes, repRes] = await Promise.all([
        apiFetch<{ sessions: SessionRow[] }>(`/events/${eventId}/sessions`),
        apiFetch<{ members: TeamRow[] }>(`/events/${eventId}/team`),
        apiFetch<{ tasks: TaskRow[] }>(`/events/${eventId}/tasks`),
        apiFetch<{ expenses: ExpenseRow[]; totalSpent: number }>(`/events/${eventId}/expenses`),
        apiFetch<{ resources: ResourceRow[] }>(`/events/${eventId}/resources`),
        apiFetch<ReportData>(`/events/${eventId}/reports`),
      ]);
      setSessions(sRes.sessions || []);
      setTeam(tRes.members || []);
      setTasks(kRes.tasks || []);
      setExpenses(eRes.expenses || []);
      setTotalSpent(eRes.totalSpent || 0);
      setResources(rRes.resources || []);
      setReport(repRes);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load operations data");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function addSession(e: FormEvent) {
    e.preventDefault();
    setNotice("");
    setError("");
    try {
      await apiFetch(`/events/${eventId}/sessions`, {
        method: "POST",
        body: JSON.stringify({
          title: sessionForm.title,
          stage: sessionForm.stage,
          startsAt: new Date(sessionForm.startsAt).toISOString(),
          endsAt: new Date(sessionForm.endsAt).toISOString(),
        }),
      });
      setSessionForm({ title: "", stage: "", startsAt: "", endsAt: "" });
      setNotice("Session added");
      await loadAll();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not add session");
    }
  }

  async function addTeamMember(e: FormEvent) {
    e.preventDefault();
    setNotice("");
    setError("");
    try {
      await apiFetch(`/events/${eventId}/team`, {
        method: "POST",
        body: JSON.stringify(teamForm),
      });
      setTeamForm({ name: "", email: "", role: "COORDINATOR" });
      setNotice("Team member added");
      await loadAll();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not add team member");
    }
  }

  async function addTask(e: FormEvent) {
    e.preventDefault();
    setNotice("");
    setError("");
    try {
      await apiFetch(`/events/${eventId}/tasks`, {
        method: "POST",
        body: JSON.stringify(taskForm),
      });
      setTaskForm({
        title: "",
        description: "",
        category: "Venue & Logistics",
        assignedName: "",
        priority: "MEDIUM",
        status: "TODO",
        startDate: "",
        dueAt: "",
        estimatedBudget: "",
        progress: "0",
        notes: "",
      });
      setNotice("Task created");
      await loadAll();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create task");
    }
  }

  async function updateTaskStatus(taskId: string, status: string) {
    try {
      await apiFetch(`/events/${eventId}/tasks/${taskId}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await loadAll();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update task");
    }
  }

  async function addExpense(e: FormEvent) {
    e.preventDefault();
    setNotice("");
    setError("");
    try {
      await apiFetch(`/events/${eventId}/expenses`, {
        method: "POST",
        body: JSON.stringify({
          title: expenseForm.title,
          category: expenseForm.category,
          amount: Number(expenseForm.amount || 0),
        }),
      });
      setExpenseForm({ title: "", category: "Venue", amount: "" });
      setNotice("Expense recorded");
      await loadAll();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not add expense");
    }
  }

  async function updateExpenseStatus(expenseId: string, status: string) {
    try {
      await apiFetch(`/events/${eventId}/expenses/${expenseId}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await loadAll();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update expense");
    }
  }

  async function addResource(e: FormEvent) {
    e.preventDefault();
    setNotice("");
    setError("");
    try {
      await apiFetch(`/events/${eventId}/resources`, {
        method: "POST",
        body: JSON.stringify({
          name: resourceForm.name,
          category: resourceForm.category,
          quantity: Number(resourceForm.quantity || 1),
        }),
      });
      setResourceForm({ name: "", category: "EQUIPMENT", quantity: "1" });
      setNotice("Resource added");
      await loadAll();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not add resource");
    }
  }

  function downloadCsv(filename: string, rows: Record<string, unknown>[]) {
    if (!rows.length) return;
    const headers = Object.keys(rows[0]);
    const csv = [
      headers.join(","),
      ...rows.map((row) =>
        headers.map((h) => `"${String(row[h] ?? "").replace(/"/g, '""')}"`).join(","),
      ),
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading) return <LoadingPanel label="Loading event operations" />;

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {(
          [
            ["sessions", `Sessions (${sessions.length})`],
            ["team", `Staff (${team.length})`],
            ["tasks", `Tasks (${tasks.length})`],
            ["expenses", `Expenses (${expenses.length})`],
            ["resources", `Resources (${resources.length})`],
            ["reports", "Reports"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`phase3-button ${subTab === key ? "phase3-button-primary" : "phase3-button-secondary"}`}
            onClick={() => setSubTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {notice && <div className="phase3-notice">{notice}</div>}
      {error && <ErrorPanel message={error} retry={() => void loadAll()} />}

      {subTab === "sessions" && (
        <section className="phase3-panel" style={{ display: "grid", gap: 16, padding: 24 }}>
          <h3 style={{ margin: 0 }}>Agenda &amp; Sessions</h3>
          <form
            onSubmit={addSession}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: 12,
              alignItems: "center",
            }}
          >
            <input
              required
              placeholder="Session title"
              value={sessionForm.title}
              onChange={(e) => setSessionForm({ ...sessionForm, title: e.target.value })}
              className="phase3-input"
            />
            <input
              placeholder="Stage / Room"
              value={sessionForm.stage}
              onChange={(e) => setSessionForm({ ...sessionForm, stage: e.target.value })}
              className="phase3-input"
            />
            <input
              required
              type="datetime-local"
              value={sessionForm.startsAt}
              onChange={(e) => setSessionForm({ ...sessionForm, startsAt: e.target.value })}
              className="phase3-input"
            />
            <input
              required
              type="datetime-local"
              value={sessionForm.endsAt}
              onChange={(e) => setSessionForm({ ...sessionForm, endsAt: e.target.value })}
              className="phase3-input"
            />
            <button type="submit" className="phase3-button phase3-button-primary">
              <Plus size={14} /> Add session
            </button>
          </form>
          {sessions.map((s) => (
            <div
              key={s._id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: 12,
                border: "1px solid #e5dbd0",
                borderRadius: 12,
              }}
            >
              <div>
                <strong>{s.title}</strong>
                <div style={{ fontSize: 12, color: "#776f70" }}>
                  {new Date(s.startsAt).toLocaleString()} – {new Date(s.endsAt).toLocaleTimeString()}
                  {s.stage ? ` · ${s.stage}` : ""}
                </div>
              </div>
              <button
                type="button"
                className="phase3-button phase3-button-secondary"
                onClick={async () => {
                  await apiFetch(`/events/${eventId}/sessions/${s._id}`, { method: "DELETE" });
                  await loadAll();
                }}
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </section>
      )}

      {subTab === "team" && (
        <section className="phase3-panel" style={{ display: "grid", gap: 18, padding: 24 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 20 }}>Event Staff &amp; Team</h3>
              <p style={{ margin: "4px 0 0", fontSize: 14, color: "#776f70" }}>
                Assign event managers, coordinators, volunteers, and check-in staff.
              </p>
            </div>
            <span style={{ fontSize: 13, fontWeight: 600, padding: "4px 12px", borderRadius: 999, background: "rgba(15, 23, 42, 0.06)" }}>
              {team.length} member{team.length === 1 ? "" : "s"}
            </span>
          </div>
          <form
            onSubmit={addTeamMember}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: 12,
              padding: 18,
              borderRadius: 12,
              border: "1px solid rgba(0,0,0,0.08)",
              background: "rgba(0,0,0,0.015)",
              alignItems: "center",
            }}
          >
            <input
              required
              placeholder="Full name"
              value={teamForm.name}
              onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })}
              className="phase3-input"
            />
            <input
              required
              type="email"
              placeholder="Email"
              value={teamForm.email}
              onChange={(e) => setTeamForm({ ...teamForm, email: e.target.value })}
              className="phase3-input"
            />
            <select
              value={teamForm.role}
              onChange={(e) => setTeamForm({ ...teamForm, role: e.target.value })}
              className="phase3-select"
            >
              <option value="EVENT_MANAGER">Event Manager</option>
              <option value="COORDINATOR">Coordinator</option>
              <option value="VOLUNTEER">Volunteer</option>
              <option value="CHECK_IN_STAFF">Check-in Staff</option>
              <option value="FINANCE_MANAGER">Finance Manager</option>
            </select>
            <button type="submit" className="phase3-button phase3-button-primary">
              <Plus size={14} /> Add member
            </button>
          </form>
          {team.map((m) => (
            <div
              key={m._id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: 12,
                border: "1px solid #e5dbd0",
                borderRadius: 12,
              }}
            >
              <div>
                <strong>{m.name}</strong> · <span style={{ fontSize: 12 }}>{m.role}</span>
                <div style={{ fontSize: 12, color: "#776f70" }}>{m.email}</div>
              </div>
              <button
                type="button"
                className="phase3-button phase3-button-secondary"
                onClick={async () => {
                  await apiFetch(`/events/${eventId}/team/${m._id}`, { method: "DELETE" });
                  await loadAll();
                }}
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </section>
      )}

      {subTab === "tasks" && (
        <section className="phase3-panel" style={{ display: "grid", gap: 18, padding: 24 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 20 }}>Tasks &amp; Workflow</h3>
              <p style={{ margin: "4px 0 0", fontSize: 14, color: "#776f70" }}>Plan tasks, assign priorities, and track completion.</p>
            </div>
            <span style={{ fontSize: 13, fontWeight: 600, padding: "4px 12px", borderRadius: 999, background: "rgba(15, 23, 42, 0.06)" }}>
              {tasks.filter((t) => t.status === "COMPLETED").length}/{tasks.length} completed
            </span>
          </div>
          <form
            onSubmit={addTask}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: 12,
              padding: 18,
              borderRadius: 12,
              border: "1px solid rgba(0,0,0,0.08)",
              background: "rgba(0,0,0,0.015)",
              alignItems: "center",
            }}
          >
            <label className="phase3-field" style={{ gridColumn: "1 / -1" }}>
              Task title *
              <input
                required
                placeholder="e.g. Confirm stage lighting setup"
                value={taskForm.title}
                onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
                className="phase3-input"
                style={{ width: "100%", fontSize: 15, padding: "11px 14px" }}
              />
            </label>
            <label className="phase3-field" style={{ gridColumn: "1 / -1" }}>
              Description
              <textarea
                rows={2}
                placeholder="Task details and requirements"
                value={taskForm.description}
                onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
                style={{ width: "100%", padding: "10px 14px", borderRadius: 10, border: "1px solid rgba(0,0,0,0.14)" }}
              />
            </label>
            <label className="phase3-field">
              Category
              <select
                value={taskForm.category}
                onChange={(e) => setTaskForm({ ...taskForm, category: e.target.value })}
                className="phase3-select"
              >
                {[
                  "Venue & Logistics",
                  "Program & Schedule",
                  "Speakers & Performers",
                  "Guest Management",
                  "Ticketing & Registration",
                  "Catering",
                  "Vendors",
                  "Marketing & Promotion",
                  "Finance",
                  "Staff & Volunteers",
                  "Decoration",
                  "Technical & Equipment",
                  "Documentation",
                  "Other",
                ].map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </label>
            <label className="phase3-field">
              Assigned to
              <select
                value={taskForm.assignedName}
                onChange={(e) => setTaskForm({ ...taskForm, assignedName: e.target.value })}
                className="phase3-select"
              >
                <option value="">Unassigned</option>
                {team.map((m) => (
                  <option key={m._id} value={m.name}>{m.name}</option>
                ))}
              </select>
            </label>
            <label className="phase3-field">
              Priority
              <select
                value={taskForm.priority}
                onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}
                className="phase3-select"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </label>
            <label className="phase3-field">
              Status
              <select
                value={taskForm.status}
                onChange={(e) => setTaskForm({ ...taskForm, status: e.target.value })}
                className="phase3-select"
              >
                <option value="TODO">To Do</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="IN_REVIEW">In Review</option>
                <option value="COMPLETED">Completed</option>
                <option value="BLOCKED">Blocked</option>
              </select>
            </label>
            <label className="phase3-field">
              Start date
              <input
                type="date"
                value={taskForm.startDate}
                onChange={(e) => setTaskForm({ ...taskForm, startDate: e.target.value })}
                className="phase3-input"
              />
            </label>
            <label className="phase3-field">
              Due date *
              <input
                required
                type="date"
                value={taskForm.dueAt}
                onChange={(e) => setTaskForm({ ...taskForm, dueAt: e.target.value })}
                className="phase3-input"
              />
            </label>
            <label className="phase3-field">
              Estimated budget (₹)
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={taskForm.estimatedBudget}
                onChange={(e) => setTaskForm({ ...taskForm, estimatedBudget: e.target.value })}
                className="phase3-input"
              />
            </label>
            <label className="phase3-field">
              Progress (%)
              <input
                type="number"
                min="0"
                max="100"
                value={taskForm.progress}
                onChange={(e) => setTaskForm({ ...taskForm, progress: e.target.value })}
                className="phase3-input"
              />
            </label>
            <label className="phase3-field" style={{ gridColumn: "1 / -1" }}>
              Notes
              <textarea
                rows={2}
                placeholder="Optional internal notes"
                value={taskForm.notes}
                onChange={(e) => setTaskForm({ ...taskForm, notes: e.target.value })}
                style={{ width: "100%", padding: "10px 14px", borderRadius: 10, border: "1px solid rgba(0,0,0,0.14)" }}
              />
            </label>
            <button type="submit" className="phase3-button phase3-button-primary">
              <Plus size={14} /> Add task
            </button>
          </form>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
            <input
              placeholder="Search tasks..."
              value={taskSearch}
              onChange={(e) => setTaskSearch(e.target.value)}
              className="phase3-input"
              style={{ flex: "1 1 220px", minWidth: 180 }}
            />
            <select
              value={taskStatusFilter}
              onChange={(e) => setTaskStatusFilter(e.target.value)}
              className="phase3-select"
              aria-label="Filter tasks by status"
            >
              <option value="">All Status</option>
              <option value="TODO">To Do</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="IN_REVIEW">In Review</option>
              <option value="COMPLETED">Completed</option>
              <option value="BLOCKED">Blocked</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
            <select
              value={taskPriorityFilter}
              onChange={(e) => setTaskPriorityFilter(e.target.value)}
              className="phase3-select"
              aria-label="Filter tasks by priority"
            >
              <option value="">All Priorities</option>
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent</option>
            </select>
            <button
              type="button"
              className="phase3-button phase3-button-secondary"
              onClick={() => downloadCsv("tasks-report.csv", tasks)}
            >
              <Download size={14} /> Export CSV
            </button>
          </div>
          {tasks
            .filter((t) => {
              if (taskStatusFilter && t.status !== taskStatusFilter) return false;
              if (taskPriorityFilter && t.priority !== taskPriorityFilter) return false;
              if (taskSearch.trim() && !t.title.toLowerCase().includes(taskSearch.trim().toLowerCase())) return false;
              return true;
            })
            .map((t) => (
            <div
              key={t._id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: 12,
                border: "1px solid #e5dbd0",
                borderRadius: 12,
              }}
            >
              <div>
                <strong>{t.title}</strong> · <span style={{ fontSize: 12 }}>{t.priority}</span>
              </div>
              <select
                value={t.status}
                onChange={(e) => void updateTaskStatus(t._id, e.target.value)}
                className="phase3-select"
              >
                <option value="TODO">TODO</option>
                <option value="IN_PROGRESS">IN_PROGRESS</option>
                <option value="COMPLETED">COMPLETED</option>
                <option value="CANCELLED">CANCELLED</option>
              </select>
            </div>
          ))}
        </section>
      )}

      {subTab === "expenses" && (
        <section className="phase3-panel" style={{ display: "grid", gap: 18, padding: 24 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 20 }}>Budget &amp; Expenses</h3>
              <p style={{ margin: "4px 0 0", fontSize: 14, color: "#776f70" }}>Track event expenses and payment statuses.</p>
            </div>
            <strong style={{ fontSize: 16 }}>Total Spent: ₹{totalSpent.toLocaleString("en-IN")}</strong>
          </div>
          <form
            onSubmit={addExpense}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: 12,
              padding: 18,
              borderRadius: 12,
              border: "1px solid rgba(0,0,0,0.08)",
              background: "rgba(0,0,0,0.015)",
              alignItems: "center",
            }}
          >
            <input
              required
              placeholder="Expense title"
              value={expenseForm.title}
              onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })}
              className="phase3-input"
            />
            <select
              value={expenseForm.category}
              onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
              className="phase3-select"
            >
              <option value="Venue">Venue</option>
              <option value="Catering">Catering</option>
              <option value="Marketing">Marketing</option>
              <option value="Equipment">Equipment</option>
              <option value="Travel">Travel</option>
              <option value="Staff">Staff</option>
              <option value="Other">Other</option>
            </select>
            <input
              required
              type="number"
              min="0"
              placeholder="Amount"
              value={expenseForm.amount}
              onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
              className="phase3-input"
            />
            <button type="submit" className="phase3-button phase3-button-primary">
              <Plus size={14} /> Add expense
            </button>
          </form>
          {expenses.map((ex) => (
            <div
              key={ex._id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: 12,
                border: "1px solid #e5dbd0",
                borderRadius: 12,
              }}
            >
              <div>
                <strong>{ex.title}</strong> ({ex.category}) — ₹{Number(ex.amount).toLocaleString("en-IN")}
              </div>
              <select
                value={ex.status}
                onChange={(e) => void updateExpenseStatus(ex._id, e.target.value)}
                className="phase3-select"
              >
                <option value="PENDING">PENDING</option>
                <option value="PAID">PAID</option>
                <option value="REIMBURSED">REIMBURSED</option>
                <option value="VOID">VOID</option>
              </select>
            </div>
          ))}
        </section>
      )}

      {subTab === "resources" && (
        <section className="phase3-panel" style={{ display: "grid", gap: 18, padding: 24 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 20 }}>Venue &amp; Resources</h3>
            <p style={{ margin: "4px 0 0", fontSize: 14, color: "#776f70" }}>Manage AV equipment, microphones, projectors, and furniture.</p>
          </div>
          <form
            onSubmit={addResource}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: 12,
              padding: 18,
              borderRadius: 12,
              border: "1px solid rgba(0,0,0,0.08)",
              background: "rgba(0,0,0,0.015)",
              alignItems: "center",
            }}
          >
            <input
              required
              placeholder="Resource name"
              value={resourceForm.name}
              onChange={(e) => setResourceForm({ ...resourceForm, name: e.target.value })}
              className="phase3-input"
            />
            <select
              value={resourceForm.category}
              onChange={(e) => setResourceForm({ ...resourceForm, category: e.target.value })}
              className="phase3-select"
            >
              <option value="EQUIPMENT">Equipment</option>
              <option value="PROJECTOR">Projector</option>
              <option value="MICROPHONE">Microphone</option>
              <option value="FURNITURE">Furniture</option>
              <option value="LIGHTING">Lighting</option>
              <option value="OTHER">Other</option>
            </select>
            <input
              required
              type="number"
              min="1"
              placeholder="Qty"
              value={resourceForm.quantity}
              onChange={(e) => setResourceForm({ ...resourceForm, quantity: e.target.value })}
              className="phase3-input"
            />
            <button type="submit" className="phase3-button phase3-button-primary">
              <Plus size={14} /> Add resource
            </button>
          </form>
          {resources.map((r) => (
            <div
              key={r._id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                padding: 12,
                border: "1px solid #e5dbd0",
                borderRadius: 12,
              }}
            >
              <strong>{r.name}</strong>
              <span>
                {r.category} · Qty: {r.quantity}
              </span>
            </div>
          ))}
        </section>
      )}

      {subTab === "reports" && report && (
        <section className="phase3-panel" style={{ display: "grid", gap: 20, padding: 24 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 20 }}>Operational Reports</h3>
            <p style={{ margin: "4px 0 0", fontSize: 14, color: "#776f70" }}>Live event summary and CSV exports.</p>
          </div>
          <div className="phase3-detail-stats">
            <article className="phase3-detail-stat">
              <span>Speakers</span>
              <b>{report.summary.speakers}</b>
            </article>
            <article className="phase3-detail-stat">
              <span>Sessions</span>
              <b>{report.summary.sessions}</b>
            </article>
            <article className="phase3-detail-stat">
              <span>Tasks Completed</span>
              <b>
                {report.summary.tasksCompleted}/{report.summary.tasksTotal}
              </b>
            </article>
            <article className="phase3-detail-stat">
              <span>Total Expenses</span>
              <b>₹{report.summary.expensesTotal.toLocaleString("en-IN")}</b>
            </article>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <button
              type="button"
              className="phase3-button phase3-button-secondary"
              onClick={() => downloadCsv("sessions-report.csv", sessions)}
            >
              <Download size={14} /> Export Sessions CSV
            </button>
            <button
              type="button"
              className="phase3-button phase3-button-secondary"
              onClick={() => downloadCsv("tasks-report.csv", tasks)}
            >
              <Download size={14} /> Export Tasks CSV
            </button>
            <button
              type="button"
              className="phase3-button phase3-button-secondary"
              onClick={() => downloadCsv("expenses-report.csv", expenses)}
            >
              <Download size={14} /> Export Expenses CSV
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
