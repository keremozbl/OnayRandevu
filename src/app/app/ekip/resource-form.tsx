"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import type { ResourceFormState } from "@/lib/team/actions";
import { hasExtraRanges, WEEKDAY_LABELS, WEEKDAY_ORDER, type DayHours } from "@/lib/team/hours";

const EMPTY: ResourceFormState = {};

const KIND_LABELS = [
  { value: "staff", label: "Personel (hekim, usta, uzman)" },
  { value: "room", label: "Oda" },
  { value: "device", label: "Cihaz / ünit" },
] as const;

/** 24-saat TR seçenekleri, 15 dakika adımla: 00:00 … 23:45. Native `type="time"`
 * tarayıcı diline göre AM/PM gösteriyordu; `<select>` metni ne yazarsak onu gösterir. */
const TIME_STEP = 15;
const TIME_OPTIONS = Array.from({ length: (24 * 60) / TIME_STEP }, (_, i) => {
  const total = i * TIME_STEP;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
});

/** Varsayılan iş günü, bir gün ilk kez açıldığında. */
const DEFAULT_START = "09:00";
const DEFAULT_END = "18:00";

type DayState = {
  open: boolean;
  r0s: string;
  r0e: string;
  split: boolean;
  r1s: string;
  r1e: string;
};

export type ResourceDefaults = {
  id?: string;
  name: string;
  title: string;
  kind: string;
  color: string;
  branchId: string;
  isBookable: boolean;
  isActive: boolean;
  sortOrder: number;
  hours: DayHours[];
};

/**
 * Kaynak formu — yeni ekleme ve düzenleme aynı bileşen.
 *
 * Çalışma saatleri gün başına en çok iki aralık: öğle arası ayrı bir alan değil,
 * iki aralık arasındaki boşluk. Veritabanı da böyle tutuyor, o yüzden kaydederken
 * çeviri ve veri kaybı yok. Gün "Kapalı"ysa o güne hiç alan gönderilmez; server
 * action boş aralığı kapalı sayıyor (`gun_<gün>_<sıra>_bas/_bit` sözleşmesi aynı).
 */
export function ResourceForm({
  action,
  defaults,
  branches,
  submitLabel,
  pendingLabel,
  cancelHref,
}: {
  action: (state: ResourceFormState, formData: FormData) => Promise<ResourceFormState>;
  defaults: ResourceDefaults;
  branches: { id: string; name: string }[];
  submitLabel: string;
  pendingLabel: string;
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState(action, EMPTY);

  const [week, setWeek] = useState<Record<number, DayState>>(() => {
    const out: Record<number, DayState> = {};
    for (const weekday of WEEKDAY_ORDER) {
      const ranges = defaults.hours.find((day) => day.weekday === weekday)?.ranges ?? [];
      out[weekday] = {
        open: ranges.length > 0,
        r0s: ranges[0]?.startsAt ?? DEFAULT_START,
        r0e: ranges[0]?.endsAt ?? DEFAULT_END,
        split: ranges.length > 1,
        r1s: ranges[1]?.startsAt ?? "",
        r1e: ranges[1]?.endsAt ?? "",
      };
    }
    return out;
  });

  const patch = (weekday: number, next: Partial<DayState>) =>
    setWeek((prev) => ({ ...prev, [weekday]: { ...prev[weekday], ...next } }));

  useEffect(() => {
    const firstField = state.fieldErrors && Object.keys(state.fieldErrors)[0];
    if (firstField && firstField !== "hours") document.getElementById(firstField)?.focus();
  }, [state]);

  /** Pazartesiyi diğer iş günlerine kopyalar: kurulumda en sık yapılan iş. */
  const copyMonday = () =>
    setWeek((prev) => {
      const monday = prev[1];
      const next = { ...prev };
      for (const weekday of [2, 3, 4, 5]) next[weekday] = { ...monday };
      return next;
    });

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      {state.error && <Alert tone="error">{state.error}</Alert>}

      <form action={formAction} className="flex flex-col gap-4">
        {defaults.id && <input type="hidden" name="id" value={defaults.id} />}
        {branches.length <= 1 && (
          <input type="hidden" name="branch_id" value={defaults.branchId || branches[0]?.id || ""} />
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="name" label="Ad" required error={state.fieldErrors?.name}>
            <Input
              id="name"
              name="name"
              defaultValue={defaults.name}
              autoComplete="off"
              required
              maxLength={120}
              error={Boolean(state.fieldErrors?.name)}
            />
          </Field>

          <Field id="title" label="Unvan" hint="Dt., Uzm. Dr., Usta — boş bırakılabilir.">
            <Input
              id="title"
              name="title"
              defaultValue={defaults.title}
              autoComplete="off"
              maxLength={40}
            />
          </Field>

          <Field id="kind" label="Tür">
            <Select id="kind" name="kind" defaultValue={defaults.kind}>
              {KIND_LABELS.map((kind) => (
                <option key={kind.value} value={kind.value}>
                  {kind.label}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            id="color"
            label="Renk"
            hint="Takvim sütununun noktası. Renk tek başına anlam taşımaz."
            error={state.fieldErrors?.color}
          >
            <Input
              id="color"
              name="color"
              type="color"
              defaultValue={defaults.color || "#0E5F6E"}
              className="h-9 px-1"
            />
          </Field>

          {branches.length > 1 && (
            <Field id="branch_id" label="Şube">
              <Select id="branch_id" name="branch_id" defaultValue={defaults.branchId}>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}

          <Field id="sort_order" label="Sıra" hint="Takvimde küçük olan solda.">
            <Input
              id="sort_order"
              name="sort_order"
              type="number"
              inputMode="numeric"
              min={0}
              max={9999}
              defaultValue={defaults.sortOrder}
            />
          </Field>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <input
              id="is_bookable"
              name="is_bookable"
              type="checkbox"
              defaultChecked={defaults.isBookable}
              className="size-4 rounded border-border"
            />
            <label htmlFor="is_bookable" className="text-[13px] text-ink">
              Randevu alınabilir — kapalıysa takvimde görünür ama randevu yazılamaz
            </label>
          </div>
          <div className="flex items-center gap-2">
            <input
              id="is_active"
              name="is_active"
              type="checkbox"
              defaultChecked={defaults.isActive}
              className="size-4 rounded border-border"
            />
            <label htmlFor="is_active" className="text-[13px] text-ink">
              Aktif — pasif kaynak takvimde sütun açmaz, geçmiş randevuları durur
            </label>
          </div>
        </div>

        <fieldset className="flex flex-col gap-1 border-t border-border pt-4">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <legend className="text-[13px] font-medium text-ink">Çalışma saatleri</legend>
            <p className="text-[13px] text-ink-2">
              Kapalı günü anahtarla kapatın. Öğle arası ayrı bir alan değil: günü iki aralığa bölün.
            </p>
            <Button type="button" size="sm" variant="ghost" onClick={copyMonday} className="ml-auto">
              Pazartesiyi diğer günlere kopyala
            </Button>
          </div>

          {state.fieldErrors?.hours && <Alert tone="error">{state.fieldErrors.hours}</Alert>}
          {hasExtraRanges(defaults.hours) && (
            <Alert tone="info">
              Bu kaynağın bazı günlerinde ikiden fazla aralık var. Form iki aralık gösteriyor;
              kaydederseniz fazlası silinir.
            </Alert>
          )}

          <div className="mt-1 flex flex-col divide-y divide-border/60">
            {WEEKDAY_ORDER.map((weekday) => {
              const day = week[weekday];
              return (
                <div
                  key={weekday}
                  className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5"
                >
                  <button
                    type="button"
                    role="switch"
                    aria-checked={day.open}
                    onClick={() => patch(weekday, { open: !day.open })}
                    className="flex w-32 shrink-0 items-center gap-2.5 rounded p-1 -m-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                  >
                    <span
                      aria-hidden="true"
                      className={[
                        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-150",
                        day.open ? "bg-accent" : "bg-border-strong",
                      ].join(" ")}
                    >
                      <span
                        className={[
                          "inline-block size-4 rounded-full bg-surface shadow-sm transition-transform duration-150",
                          day.open ? "translate-x-[18px]" : "translate-x-0.5",
                        ].join(" ")}
                      />
                    </span>
                    <span className={day.open ? "text-[13px] text-ink" : "text-[13px] text-ink-3"}>
                      {WEEKDAY_LABELS[weekday]}
                    </span>
                  </button>

                  {day.open ? (
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
                      <TimeSelect
                        name={`gun_${weekday}_0_bas`}
                        value={day.r0s}
                        onChange={(v) => patch(weekday, { r0s: v })}
                        ariaLabel={`${WEEKDAY_LABELS[weekday]} başlangıç`}
                      />
                      <span aria-hidden="true" className="text-ink-3">
                        –
                      </span>
                      <TimeSelect
                        name={`gun_${weekday}_0_bit`}
                        value={day.r0e}
                        onChange={(v) => patch(weekday, { r0e: v })}
                        ariaLabel={`${WEEKDAY_LABELS[weekday]} bitiş`}
                      />

                      {day.split ? (
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
                          <span className="px-1 text-xs text-ink-3">öğle arasından sonra</span>
                          <TimeSelect
                            name={`gun_${weekday}_1_bas`}
                            value={day.r1s}
                            allowEmpty
                            onChange={(v) => patch(weekday, { r1s: v })}
                            ariaLabel={`${WEEKDAY_LABELS[weekday]} ikinci aralık başlangıç`}
                          />
                          <span aria-hidden="true" className="text-ink-3">
                            –
                          </span>
                          <TimeSelect
                            name={`gun_${weekday}_1_bit`}
                            value={day.r1e}
                            allowEmpty
                            onChange={(v) => patch(weekday, { r1e: v })}
                            ariaLabel={`${WEEKDAY_LABELS[weekday]} ikinci aralık bitiş`}
                          />
                          <button
                            type="button"
                            onClick={() => patch(weekday, { split: false, r1s: "", r1e: "" })}
                            aria-label={`${WEEKDAY_LABELS[weekday]} öğle arasını kaldır`}
                            className="rounded p-1 text-ink-3 hover:text-st-noshow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                          >
                            <RemoveIcon />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => patch(weekday, { split: true })}
                          className="rounded px-1.5 py-0.5 text-[13px] text-accent hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        >
                          + Öğle arası
                        </button>
                      )}
                    </div>
                  ) : (
                    <span className="text-[13px] text-ink-3">Kapalı</span>
                  )}
                </div>
              );
            })}
          </div>
        </fieldset>

        <div className="flex items-center gap-3 border-t border-border pt-4">
          <Button type="submit" variant="primary" disabled={pending}>
            {pending ? pendingLabel : submitLabel}
          </Button>
          <Link href={cancelHref} className="text-[13px] text-ink-2 underline underline-offset-2">
            Vazgeç
          </Link>
        </div>
      </form>
    </div>
  );
}

function TimeSelect({
  name,
  value,
  onChange,
  ariaLabel,
  allowEmpty = false,
}: {
  name: string;
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  allowEmpty?: boolean;
}) {
  // Izgara dışı (ör. 09:50) bir değer kaybolmasın: listeye başta eklenir.
  const options = value && !TIME_OPTIONS.includes(value) ? [value, ...TIME_OPTIONS] : TIME_OPTIONS;
  return (
    <Select
      name={name}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-label={ariaLabel}
      className="w-[4.75rem] text-center font-mono tabular-nums"
    >
      {allowEmpty && <option value="">—</option>}
      {options.map((time) => (
        <option key={time} value={time}>
          {time}
        </option>
      ))}
    </Select>
  );
}

function RemoveIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M4 4l8 8M12 4l-8 8"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
