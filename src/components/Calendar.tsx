"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase, type Member, type TimeBlock } from "@/lib/supabase";
import {
  DAYS,
  addDays,
  fmtDateISO,
  fmtDateLabel,
  fmtTime,
  fmtWeekRange,
  startOfWeek,
  toTimeValue,
} from "@/lib/date";

const ACTIVE_USER_KEY = "trading-calendar:active-user";

type EditorState =
  | { mode: "closed" }
  | {
      mode: "create";
      memberId: string;
      date: string;
    }
  | {
      mode: "edit";
      block: TimeBlock;
    };

export default function Calendar() {
  const [members, setMembers] = useState<Member[]>([]);
  const [blocks, setBlocks] = useState<TimeBlock[]>([]);
  const [weekStart, setWeekStart] = useState<Date>(() => startOfWeek(new Date()));
  const [activeUserId, setActiveUserId] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorState>({ mode: "closed" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Restore active user from localStorage.
  useEffect(() => {
    const stored = typeof window !== "undefined" ? localStorage.getItem(ACTIVE_USER_KEY) : null;
    if (stored) setActiveUserId(stored);
  }, []);

  // Persist active user.
  useEffect(() => {
    if (activeUserId) localStorage.setItem(ACTIVE_USER_KEY, activeUserId);
  }, [activeUserId]);

  // Initial fetch.
  const reload = useCallback(async () => {
    setError(null);
    const [m, b] = await Promise.all([
      supabase.from("members").select("*").order("created_at", { ascending: true }),
      supabase.from("time_blocks").select("*"),
    ]);
    if (m.error) setError(m.error.message);
    if (b.error) setError(b.error.message);
    setMembers((m.data as Member[]) ?? []);
    setBlocks((b.data as TimeBlock[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  // Realtime: subscribe to both tables, just reload on any change.
  useEffect(() => {
    const channel = supabase
      .channel("trading-calendar")
      .on("postgres_changes", { event: "*", schema: "public", table: "time_blocks" }, () => reload())
      .on("postgres_changes", { event: "*", schema: "public", table: "members" }, () => reload())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [reload]);

  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart]
  );

  const blocksByCell = useMemo(() => {
    const map = new Map<string, TimeBlock[]>();
    for (const b of blocks) {
      const key = `${b.member_id}:${b.date}`;
      const list = map.get(key) ?? [];
      list.push(b);
      map.set(key, list);
    }
    for (const list of map.values()) {
      list.sort((a, z) => a.start_time.localeCompare(z.start_time));
    }
    return map;
  }, [blocks]);

  const activeUser = members.find((m) => m.id === activeUserId) ?? null;

  const todayISO = fmtDateISO(new Date());

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6">
      <Header
        weekStart={weekStart}
        onPrev={() => setWeekStart(addDays(weekStart, -7))}
        onNext={() => setWeekStart(addDays(weekStart, 7))}
        onToday={() => setWeekStart(startOfWeek(new Date()))}
        members={members}
        activeUser={activeUser}
        onSelectUser={(id) => setActiveUserId(id)}
        onAddMember={async (name) => {
          const palette = ["#22c55e", "#3b82f6", "#f97316", "#eab308", "#a855f7", "#ec4899", "#14b8a6"];
          const color = palette[members.length % palette.length];
          const { error: e } = await supabase.from("members").insert({ name, color });
          if (e) setError(e.message);
        }}
      />

      {error && (
        <div className="mb-4 rounded border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-20 text-center text-sm text-zinc-500">Loading…</div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-950/40">
          <table className="w-full min-w-[900px] border-collapse">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 w-40 border-b border-r border-zinc-800 bg-zinc-950 px-3 py-2 text-left text-xs font-medium uppercase tracking-wider text-zinc-400">
                  Member
                </th>
                {weekDates.map((d, i) => {
                  const iso = fmtDateISO(d);
                  const isToday = iso === todayISO;
                  return (
                    <th
                      key={iso}
                      className={`border-b border-zinc-800 px-2 py-2 text-left text-xs font-medium ${
                        isToday ? "bg-blue-500/10 text-blue-300" : "text-zinc-400"
                      }`}
                    >
                      <div className="uppercase tracking-wider">{DAYS[i]}</div>
                      <div className="mt-0.5 text-sm font-semibold text-zinc-200">{fmtDateLabel(d)}</div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id}>
                  <th className="sticky left-0 z-10 border-b border-r border-zinc-800 bg-zinc-950 px-3 py-2 text-left">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block h-3 w-3 rounded-full"
                        style={{ background: m.color }}
                      />
                      <span className="text-sm font-medium text-zinc-100">{m.name}</span>
                    </div>
                  </th>
                  {weekDates.map((d) => {
                    const iso = fmtDateISO(d);
                    const cellBlocks = blocksByCell.get(`${m.id}:${iso}`) ?? [];
                    const canEdit = activeUserId === m.id;
                    return (
                      <td
                        key={iso}
                        className={`min-h-[88px] border-b border-l border-zinc-800 align-top ${
                          canEdit ? "cursor-pointer hover:bg-zinc-900/60" : ""
                        }`}
                        onClick={(e) => {
                          if (!canEdit) return;
                          if ((e.target as HTMLElement).closest("[data-block]")) return;
                          setEditor({ mode: "create", memberId: m.id, date: iso });
                        }}
                      >
                        <div className="flex min-h-[88px] flex-col gap-1 p-1.5">
                          {cellBlocks.length === 0 && canEdit && (
                            <div className="m-auto text-xs text-zinc-600">+ add</div>
                          )}
                          {cellBlocks.map((b) => (
                            <button
                              key={b.id}
                              data-block
                              type="button"
                              onClick={() => canEdit && setEditor({ mode: "edit", block: b })}
                              className={`group rounded-md border px-2 py-1 text-left text-xs ${
                                canEdit ? "cursor-pointer hover:brightness-110" : "cursor-default"
                              }`}
                              style={{
                                borderColor: `${m.color}55`,
                                background: `${m.color}1f`,
                              }}
                            >
                              <div className="font-semibold text-zinc-100">
                                {fmtTime(b.start_time)} – {fmtTime(b.end_time)}
                              </div>
                              {b.label && (
                                <div className="truncate text-zinc-300">{b.label}</div>
                              )}
                            </button>
                          ))}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!activeUser && members.length > 0 && (
        <div className="mt-4 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
          Pick who you are in the top right to start adding your hours.
        </div>
      )}

      {editor.mode !== "closed" && (
        <BlockEditor
          state={editor}
          memberName={
            editor.mode === "create"
              ? members.find((m) => m.id === editor.memberId)?.name ?? ""
              : members.find((m) => m.id === editor.block.member_id)?.name ?? ""
          }
          onClose={() => setEditor({ mode: "closed" })}
          onSave={async ({ start, end, label }) => {
            if (editor.mode === "create") {
              const { error: e } = await supabase.from("time_blocks").insert({
                member_id: editor.memberId,
                date: editor.date,
                start_time: start,
                end_time: end,
                label: label || null,
              });
              if (e) setError(e.message);
            } else {
              const { error: e } = await supabase
                .from("time_blocks")
                .update({ start_time: start, end_time: end, label: label || null })
                .eq("id", editor.block.id);
              if (e) setError(e.message);
            }
            setEditor({ mode: "closed" });
          }}
          onDelete={
            editor.mode === "edit"
              ? async () => {
                  const { error: e } = await supabase
                    .from("time_blocks")
                    .delete()
                    .eq("id", editor.block.id);
                  if (e) setError(e.message);
                  setEditor({ mode: "closed" });
                }
              : undefined
          }
        />
      )}
    </div>
  );
}

function Header({
  weekStart,
  onPrev,
  onNext,
  onToday,
  members,
  activeUser,
  onSelectUser,
  onAddMember,
}: {
  weekStart: Date;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  members: Member[];
  activeUser: Member | null;
  onSelectUser: (id: string) => void;
  onAddMember: (name: string) => void | Promise<void>;
}) {
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState("");

  return (
    <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <h1 className="text-lg font-bold tracking-tight text-zinc-50 sm:text-xl">
          LTM Calendar
        </h1>
        <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 p-0.5">
          <button
            onClick={onPrev}
            className="rounded-md px-2 py-1 text-sm text-zinc-300 hover:bg-zinc-800"
            aria-label="Previous week"
          >
            ‹
          </button>
          <button
            onClick={onToday}
            className="rounded-md px-2 py-1 text-sm text-zinc-300 hover:bg-zinc-800"
          >
            Today
          </button>
          <button
            onClick={onNext}
            className="rounded-md px-2 py-1 text-sm text-zinc-300 hover:bg-zinc-800"
            aria-label="Next week"
          >
            ›
          </button>
        </div>
        <span className="text-sm text-zinc-400">{fmtWeekRange(weekStart)}</span>
      </div>

      <div className="flex items-center gap-2">
        <label className="text-xs uppercase tracking-wider text-zinc-500">You</label>
        <select
          value={activeUser?.id ?? ""}
          onChange={(e) => onSelectUser(e.target.value)}
          className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
        >
          <option value="" disabled>
            Pick yourself…
          </option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        {!addOpen ? (
          <button
            onClick={() => setAddOpen(true)}
            className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-sm text-zinc-300 hover:bg-zinc-900"
          >
            + Member
          </button>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const name = newName.trim();
              if (!name) return;
              await onAddMember(name);
              setNewName("");
              setAddOpen(false);
            }}
            className="flex items-center gap-1"
          >
            <input
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Name"
              className="w-32 rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
            <button
              type="submit"
              className="rounded-md bg-blue-600 px-2 py-1.5 text-sm font-medium text-white hover:bg-blue-500"
            >
              Add
            </button>
            <button
              type="button"
              onClick={() => {
                setAddOpen(false);
                setNewName("");
              }}
              className="px-1 text-sm text-zinc-500 hover:text-zinc-300"
            >
              ✕
            </button>
          </form>
        )}
      </div>
    </header>
  );
}

function BlockEditor({
  state,
  memberName,
  onClose,
  onSave,
  onDelete,
}: {
  state: Exclude<EditorState, { mode: "closed" }>;
  memberName: string;
  onClose: () => void;
  onSave: (v: { start: string; end: string; label: string }) => void | Promise<void>;
  onDelete?: () => void | Promise<void>;
}) {
  const initial =
    state.mode === "edit"
      ? {
          start: toTimeValue(state.block.start_time),
          end: toTimeValue(state.block.end_time),
          label: state.block.label ?? "",
          date: state.block.date,
        }
      : { start: "09:00", end: "12:00", label: "", date: state.date };

  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState(initial.end);
  const [label, setLabel] = useState(initial.label);

  const invalid = start >= end;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-xl border border-zinc-800 bg-zinc-950 p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-base font-semibold text-zinc-100">
            {state.mode === "edit" ? "Edit block" : "Add block"}
          </h2>
          <span className="text-xs text-zinc-500">
            {memberName} · {initial.date}
          </span>
        </div>

        <div className="mb-3 grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1 block text-xs uppercase tracking-wider text-zinc-500">Start</span>
            <input
              type="time"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              className="w-full rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs uppercase tracking-wider text-zinc-500">End</span>
            <input
              type="time"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              className="w-full rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </label>
        </div>

        <label className="mb-4 block">
          <span className="mb-1 block text-xs uppercase tracking-wider text-zinc-500">
            Label (optional)
          </span>
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Trading session, meeting, etc."
            className="w-full rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </label>

        {invalid && (
          <div className="mb-3 text-xs text-red-400">End time must be after start time.</div>
        )}

        <div className="flex items-center justify-between">
          <div>
            {onDelete && (
              <button
                onClick={onDelete}
                className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-sm text-red-300 hover:bg-red-500/20"
              >
                Delete
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="rounded-md border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-300 hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              disabled={invalid}
              onClick={() => onSave({ start, end, label: label.trim() })}
              className="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
