"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import {
  buildCalendarGrid,
  getMonthLabel,
  getPrevMonth,
  getNextMonth,
  groupEntriesByDate,
  type CalendarDay,
} from "@/lib/calendar-utils";

type BadgeVariant = "default" | "navy" | "blue" | "lavender" | "success" | "warning" | "error";

interface CalendarEntry {
  id: string;
  title: string;
  description: string | null;
  startDate: string;
  endDate: string | null;
  startTime: string | null;
  endTime: string | null;
  contentType: string;
  status: string;
  clientId: string | null;
  client: { id: string; name: string } | null;
}

interface ClientOption {
  id: string;
  name: string;
}

const contentTypeOptions = [
  { value: "SOCIAL_MEDIA", label: "Social Media" },
  { value: "BLOG_POST", label: "Blog Post" },
  { value: "EMAIL_CAMPAIGN", label: "Email Campaign" },
  { value: "NEWSLETTER", label: "Newsletter" },
  { value: "PRODUCT_LAUNCH", label: "Product Launch" },
  { value: "PROMOTION", label: "Promotion" },
  { value: "EVENT", label: "Event" },
  { value: "PARTNERSHIP", label: "Partnership" },
  { value: "OUT_OF_OFFICE", label: "Out of Office" },
  { value: "OTHER", label: "Other" },
];

const statusOptions = [
  { value: "DRAFT", label: "Draft" },
  { value: "SCHEDULED", label: "Scheduled" },
  { value: "PUBLISHED", label: "Published" },
  { value: "CANCELLED", label: "Cancelled" },
];

const contentTypeBadge: Record<string, { label: string; variant: BadgeVariant }> = {
  SOCIAL_MEDIA: { label: "Social", variant: "blue" },
  BLOG_POST: { label: "Blog", variant: "lavender" },
  EMAIL_CAMPAIGN: { label: "Email", variant: "navy" },
  NEWSLETTER: { label: "Newsletter", variant: "navy" },
  PRODUCT_LAUNCH: { label: "Launch", variant: "success" },
  PROMOTION: { label: "Promo", variant: "warning" },
  EVENT: { label: "Event", variant: "success" },
  PARTNERSHIP: { label: "Partner", variant: "blue" },
  OUT_OF_OFFICE: { label: "OOO", variant: "error" },
  OTHER: { label: "Other", variant: "default" },
};

const statusBadge: Record<string, { label: string; variant: BadgeVariant }> = {
  DRAFT: { label: "Draft", variant: "default" },
  SCHEDULED: { label: "Scheduled", variant: "blue" },
  PUBLISHED: { label: "Published", variant: "success" },
  CANCELLED: { label: "Cancelled", variant: "error" },
};

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function ContentCalendarPage() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [entries, setEntries] = useState<CalendarEntry[]>([]);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({ title: "", description: "", contentType: "SOCIAL_MEDIA", status: "DRAFT", clientId: "", endDate: "", startTime: "", endTime: "" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchEntries();
  }, [month, year]);

  useEffect(() => {
    fetch("/api/clients").then((r) => r.json()).then((data) => {
      setClients(data.map((c: { id: string; name: string }) => ({ id: c.id, name: c.name })));
    });
  }, []);

  async function fetchEntries() {
    const res = await fetch(`/api/content-calendar?month=${month}&year=${year}`);
    if (res.ok) setEntries(await res.json());
  }

  function goToday() {
    const now = new Date();
    setYear(now.getFullYear());
    setMonth(now.getMonth() + 1);
  }

  function goPrev() {
    const p = getPrevMonth(year, month);
    setYear(p.year);
    setMonth(p.month);
  }

  function goNext() {
    const n = getNextMonth(year, month);
    setYear(n.year);
    setMonth(n.month);
  }

  function openDay(dateString: string) {
    setSelectedDate(dateString);
    setShowForm(false);
    setEditingId(null);
  }

  function startAdd() {
    setFormData({ title: "", description: "", contentType: "SOCIAL_MEDIA", status: "DRAFT", clientId: "", endDate: "", startTime: "", endTime: "" });
    setEditingId(null);
    setShowForm(true);
  }

  function startEdit(entry: CalendarEntry) {
    setFormData({
      title: entry.title,
      description: entry.description || "",
      contentType: entry.contentType,
      status: entry.status,
      clientId: entry.clientId || "",
      endDate: entry.endDate ? entry.endDate.slice(0, 10) : "",
      startTime: entry.startTime || "",
      endTime: entry.endTime || "",
    });
    setEditingId(entry.id);
    setShowForm(true);
  }

  async function saveEntry() {
    if (!formData.title.trim()) return;
    setSaving(true);

    const payload = {
      title: formData.title,
      description: formData.description || null,
      startDate: selectedDate,
      endDate: formData.endDate || null,
      startTime: formData.startTime || null,
      endTime: formData.endTime || null,
      contentType: formData.contentType,
      status: formData.status,
      clientId: formData.clientId || null,
    };

    try {
      const url = editingId
        ? `/api/content-calendar/${editingId}`
        : "/api/content-calendar";
      const method = editingId ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json();
        alert(`Error: ${err.error || "Failed to save"}`);
      } else {
        setShowForm(false);
        setEditingId(null);
        await fetchEntries();
      }
    } catch {
      alert("Failed to save entry");
    }
    setSaving(false);
  }

  async function deleteEntry(id: string) {
    if (!confirm("Delete this content entry?")) return;
    await fetch(`/api/content-calendar/${id}`, { method: "DELETE" });
    fetchEntries();
  }

  const grid = buildCalendarGrid(year, month);
  const entriesByDate = groupEntriesByDate(entries);
  const selectedEntries = selectedDate ? entriesByDate[selectedDate] || [] : [];

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-3xl">Calendar</h1>
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={goPrev}>&larr;</Button>
          <span className="text-lg font-serif text-navy min-w-[180px] text-center">{getMonthLabel(year, month)}</span>
          <Button variant="ghost" size="sm" onClick={goNext}>&rarr;</Button>
          <Button variant="secondary" size="sm" onClick={goToday}>Today</Button>
        </div>
      </div>

      <div className="flex gap-6">
        {/* Calendar grid */}
        <div className="flex-1">
          <div className="grid grid-cols-7 gap-px bg-neutral-200 border border-neutral-200 rounded-sm overflow-hidden">
            {/* Day-of-week headers */}
            {DAY_LABELS.map((label) => (
              <div key={label} className="bg-neutral-50 p-2 text-xs font-medium text-neutral-500 text-center">
                {label}
              </div>
            ))}

            {/* Day cells */}
            {grid.map((day) => (
              <DayCell
                key={day.dateString}
                day={day}
                entries={entriesByDate[day.dateString] || []}
                isSelected={day.dateString === selectedDate}
                onClick={() => openDay(day.dateString)}
              />
            ))}
          </div>
        </div>

        {/* Day detail panel */}
        {selectedDate && (
          <div className="w-[360px] border border-neutral-200 rounded-sm bg-white p-5 self-start">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-medium text-navy">
                {new Date(selectedDate + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
              </h2>
              <button onClick={() => setSelectedDate(null)} className="text-xs text-neutral-400 hover:text-navy">Close</button>
            </div>

            {/* Entries list */}
            {selectedEntries.length === 0 && !showForm && (
              <p className="text-sm text-neutral-400 mb-4">No content planned for this day.</p>
            )}

            {selectedEntries.map((entry) => (
              <div key={entry.id} className="border border-neutral-100 rounded-sm p-3 mb-3">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-medium">{entry.title}</span>
                  <Badge variant={statusBadge[entry.status]?.variant || "default"}>
                    {statusBadge[entry.status]?.label || entry.status}
                  </Badge>
                </div>
                <div className="flex items-center gap-1 mb-1">
                  <Badge variant={contentTypeBadge[entry.contentType]?.variant || "default"}>
                    {contentTypeBadge[entry.contentType]?.label || entry.contentType}
                  </Badge>
                  {entry.client && (
                    <span className="text-xs text-neutral-400">for {entry.client.name}</span>
                  )}
                </div>
                {(entry.startTime || entry.endTime) && (
                  <p className="text-xs text-neutral-400 mt-1">
                    {entry.startTime}{entry.endTime ? ` – ${entry.endTime}` : ""}
                  </p>
                )}
                {entry.endDate && entry.endDate.slice(0, 10) !== entry.startDate.slice(0, 10) && (
                  <p className="text-xs text-neutral-400 mt-0.5">
                    {new Date(entry.startDate + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                    {" – "}
                    {new Date(entry.endDate + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                  </p>
                )}
                {entry.description && (
                  <p className="text-xs text-neutral-500 mt-1">{entry.description}</p>
                )}
                <div className="flex gap-2 mt-2">
                  <button onClick={() => startEdit(entry)} className="text-xs text-blue hover:underline">Edit</button>
                  <button onClick={() => deleteEntry(entry.id)} className="text-xs text-status-error hover:underline">Delete</button>
                </div>
              </div>
            ))}

            {/* Add/Edit form */}
            {showForm ? (
              <div className="border border-periwinkle/30 rounded-sm p-3 bg-periwinkle-50/10">
                <p className="text-xs font-medium text-navy mb-3">{editingId ? "Edit Entry" : "New Entry"}</p>
                <div className="space-y-3">
                  <Input
                    label="Title"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    placeholder="e.g., Spring Collection Post"
                  />
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">Description</label>
                    <textarea
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      placeholder="What are we running and why?"
                      className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-sm focus:border-blue focus:outline-none focus:ring-2 focus:ring-periwinkle/40 min-h-[80px]"
                    />
                  </div>
                  <Input
                    label="End Date (optional, for multi-day)"
                    type="date"
                    value={formData.endDate}
                    onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      label="Start Time"
                      type="time"
                      value={formData.startTime}
                      onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
                    />
                    <Input
                      label="End Time"
                      type="time"
                      value={formData.endTime}
                      onChange={(e) => setFormData({ ...formData, endTime: e.target.value })}
                    />
                  </div>
                  <Select
                    label="Content Type"
                    options={contentTypeOptions}
                    value={formData.contentType}
                    onChange={(e) => setFormData({ ...formData, contentType: e.target.value })}
                  />
                  <Select
                    label="Status"
                    options={statusOptions}
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  />
                  <Select
                    label="Linked Client (optional)"
                    options={[{ value: "", label: "— None —" }, ...clients.map((c) => ({ value: c.id, label: c.name }))]}
                    value={formData.clientId}
                    onChange={(e) => setFormData({ ...formData, clientId: e.target.value })}
                  />
                  <div className="flex gap-2">
                    <Button size="sm" onClick={saveEntry} disabled={saving || !formData.title.trim()}>
                      {saving ? "Saving..." : editingId ? "Update" : "Add"}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => { setShowForm(false); setEditingId(null); }}>
                      Cancel
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <Button size="sm" onClick={startAdd}>+ Add Entry</Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function DayCell({
  day,
  entries,
  isSelected,
  onClick,
}: {
  day: CalendarDay;
  entries: CalendarEntry[];
  isSelected: boolean;
  onClick: () => void;
}) {
  const MAX_VISIBLE = 2;
  const visible = entries.slice(0, MAX_VISIBLE);
  const overflow = entries.length - MAX_VISIBLE;

  return (
    <button
      type="button"
      onClick={onClick}
      className={`bg-white min-h-[100px] p-1.5 text-left transition-colors hover:bg-lavender-50/30 ${
        isSelected ? "ring-2 ring-periwinkle ring-inset" : ""
      } ${!day.isCurrentMonth ? "opacity-40" : ""}`}
    >
      <span className={`text-xs font-mono block mb-1 ${
        day.isToday
          ? "bg-navy text-white w-6 h-6 rounded-full flex items-center justify-center"
          : "text-neutral-500"
      }`}>
        {day.dayOfMonth}
      </span>
      {visible.map((entry) => (
        <div
          key={entry.id}
          className="text-[10px] leading-tight truncate px-1 py-0.5 rounded mb-0.5"
          style={{
            backgroundColor:
              contentTypeBadge[entry.contentType]?.variant === "blue" ? "#e8eaf6" :
              contentTypeBadge[entry.contentType]?.variant === "navy" ? "#dde1f0" :
              contentTypeBadge[entry.contentType]?.variant === "success" ? "#e8f5e9" :
              contentTypeBadge[entry.contentType]?.variant === "warning" ? "#fff8e1" :
              contentTypeBadge[entry.contentType]?.variant === "lavender" ? "#f3e5f5" :
              "#f5f5f5",
          }}
        >
          {entry.title}
        </div>
      ))}
      {overflow > 0 && (
        <span className="text-[10px] text-neutral-400">+{overflow} more</span>
      )}
    </button>
  );
}
