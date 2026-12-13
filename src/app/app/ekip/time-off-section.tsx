"use client";

import { useActionState, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { addTimeOffAction, deleteTimeOffAction, type TimeOffState } from "@/lib/team/actions";
import type { TimeOffEntry } from "@/lib/team/queries";

const EMPTY: TimeOffState = {};

const TIME_STEP = 15;
const TIME_OPTIONS = Array.from({ length: (24 * 60) / TIME_STEP }, (_, i) => {
  const total = i * TIME_STEP;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
});

/** Bir anın kurum zaman dilimindeki parçaları (tr-TR). */
function parts(iso: string, timeZone: string) {
  const fmt = new Intl.DateTimeFormat("tr-TR", {
    timeZone,
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const map = Object.fromEntries(fmt.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return {
    date: `${map.day} ${map.month} ${map.year}`,
    dayKey: `${map.year}-${map.month}-${map.day}`,
    time: `${map.hour}:${map.minute}`,
  };
}

/** "10 Nisan 2026" · "10 – 15 Nisan 2026 (tüm gün)" · "10 Nisan 2026 · 13:00–16:00". */
function describe(entry: TimeOffEntry, timeZone: string): string {
  const start = parts(entry.startsAt, timeZone);
  const end = parts(entry.endsAt, timeZone);
  const allDay = start.time === "00:00" && end.time === "00:00";

  if (allDay) {
    // Bitiş dışlayıcı gece yarısı; kapsanan son gün bir an öncesidir.
    const lastDay = parts(new Date(new Date(entry.endsAt).getTime() - 1000).toISOString(), timeZone);
    if (lastDay.dayKey === start.dayKey) return `${start.date} · tüm gün`;
    return `${start.date} – ${lastDay.date} · tüm gün`;
  }
  return `${start.date} · ${start.time}–${end.time}`;
}

export function TimeOffSection({
  resourceId,
  timeZone,
  entries,
}: {
  resourceId: string;
  timeZone: string;
  entries: TimeOffEntry[];
}) {
  const [state, formAction, pending] = useActionState(addTimeOffAction, EMPTY);
  const [allDay, setAllDay] = useState(true);

  return (
    <section className="flex max-w-3xl flex-col gap-3 border-t border-border pt-5">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-[13px] font-medium text-ink">İzinler ve kapalı günler</h2>
        <p className="text-[13px] text-ink-2">
          Bu kaynağın kapalı olacağı tarih ya da saatler. Girilen zaman online randevuya ve
          takvime kapanır.
        </p>
      </div>

      {entries.length > 0 ? (
        <ul className="flex flex-col divide-y divide-border/60">
          {entries.map((entry) => (
            <li key={entry.id} className="flex items-center gap-3 py-2">
              <div className="flex min-w-0 flex-col">
                <span className="text-[13px] text-ink">{describe(entry, timeZone)}</span>
                {entry.reason && (
                  <span className="truncate text-xs text-ink-3">{entry.reason}</span>
                )}
              </div>
              <form action={deleteTimeOffAction} className="ml-auto shrink-0">
                <input type="hidden" name="id" value={entry.id} />
                <input type="hidden" name="resource_id" value={resourceId} />
                <button
                  type="submit"
                  className="rounded px-2 py-1 text-[13px] text-ink-3 hover:text-st-noshow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  Kaldır
                </button>
              </form>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded border border-dashed border-border px-3 py-4 text-center text-[13px] text-ink-3">
          Henüz izin ya da kapalı gün yok.
        </p>
      )}

      {state.error && <Alert tone="error">{state.error}</Alert>}

      <form action={formAction} className="flex flex-col gap-3 rounded border border-border bg-surface-2 p-3">
        <input type="hidden" name="resource_id" value={resourceId} />

        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-ink">Tarih</span>
            <Input type="date" name="from" required className="w-[9.5rem]" />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-ink">
              Bitiş <span className="text-ink-3">(isteğe bağlı)</span>
            </span>
            <Input type="date" name="to" className="w-[9.5rem]" />
          </label>
        </div>

        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            name="all_day"
            checked={allDay}
            onChange={(event) => setAllDay(event.target.checked)}
            className="size-4 rounded border-border"
          />
          <span className="text-[13px] text-ink">Tüm gün</span>
        </label>

        {!allDay && (
          <div className="flex flex-wrap items-center gap-2">
            <Select
              name="start_time"
              defaultValue="09:00"
              aria-label="İzin başlangıç saati"
              className="w-[4.75rem] text-center font-mono tabular-nums"
            >
              {TIME_OPTIONS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
            <span aria-hidden="true" className="text-ink-3">
              –
            </span>
            <Select
              name="end_time"
              defaultValue="18:00"
              aria-label="İzin bitiş saati"
              className="w-[4.75rem] text-center font-mono tabular-nums"
            >
              {TIME_OPTIONS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
            <span className="text-xs text-ink-3">(saat aralığı tek gün içindir)</span>
          </div>
        )}

        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-ink">
            Sebep <span className="text-ink-3">(isteğe bağlı)</span>
          </span>
          <Input
            name="reason"
            maxLength={200}
            autoComplete="off"
            placeholder="İzin, kongre, bakım…"
          />
        </label>

        <div>
          <Button type="submit" variant="primary" size="sm" disabled={pending}>
            {pending ? "Ekleniyor…" : "İzin ekle"}
          </Button>
        </div>
      </form>
    </section>
  );
}
