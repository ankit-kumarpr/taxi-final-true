"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useForm, type UseFormRegisterReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarDays, ChevronDown, Clock, HandCoins, Send, ShieldCheck } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api";
import { siteConfig } from "@/lib/site";
import {
  COUNTRY_CODES,
  quoteFormSchema,
  toFullMobileNumber,
  toLeadPickupTime,
  type QuoteFormValues,
} from "./schema";

type OptionRow = { _id: string; name: string; durationType?: string };

type InquiryOptionsResponse = {
  success?: boolean;
  data?: { tripTypes?: OptionRow[]; cabTypes?: OptionRow[] };
};

type InquiryCreateResponse = {
  success?: boolean;
  message?: string;
  data?: { leadId?: string };
};

/** 12-hour pickup slots with AM/PM (15-min steps) */
const PICKUP_TIME_OPTIONS = Array.from({ length: 96 }, (_, i) => {
  const totalMinutes = i * 15;
  let hour = Math.floor(totalMinutes / 60);
  const minute = String(totalMinutes % 60).padStart(2, "0");
  const period = hour >= 12 ? "PM" : "AM";
  hour = hour % 12 || 12;
  return `${hour}:${minute} ${period}`;
});

function openDatePicker(input: HTMLInputElement | null) {
  if (!input) return;
  try {
    if (typeof input.showPicker === "function") {
      input.showPicker();
      return;
    }
  } catch {
    // Some browsers throw if showPicker is called outside a direct gesture.
  }
  input.focus();
  input.click();
}

function DateInput({
  registration,
  min,
}: {
  registration: UseFormRegisterReturn;
  min?: string;
}) {
  const { ref, ...rest } = registration;

  return (
    <div className="relative">
      <input
        type="date"
        className="input-field date-input pr-9"
        min={min}
        {...rest}
        ref={ref}
        onClick={(e) => openDatePicker(e.currentTarget)}
      />
      <button
        type="button"
        className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[#64748b] hover:bg-[#e8eef7] hover:text-[#0f2744]"
        aria-label="Open calendar"
        onClick={(e) => {
          const input = e.currentTarget.parentElement?.querySelector("input");
          openDatePicker(input instanceof HTMLInputElement ? input : null);
        }}
      >
        <CalendarDays className="h-4 w-4" />
      </button>
    </div>
  );
}

export function BookingForm({
  compact = false,
  contextLabel,
}: {
  compact?: boolean;
  contextLabel?: string;
}) {
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [tripTypes, setTripTypes] = useState<OptionRow[]>([]);
  const [cabTypes, setCabTypes] = useState<OptionRow[]>([]);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<QuoteFormValues>({
    resolver: zodResolver(quoteFormSchema),
    defaultValues: {
      customerName: "",
      countryCode: "+91",
      mobileNumber: "",
      email: "",
      pickupLocation: "",
      dropLocation: "",
      travelDate: "",
      endDate: "",
      pickupTime: "",
      tripType: "",
      cabType: "",
    },
  });

  const selectedTripTypeId = watch("tripType");
  const travelDate = watch("travelDate");
  const isMultiDay = useMemo(() => {
    const selected = tripTypes.find((t) => t._id === selectedTripTypeId);
    return selected?.durationType === "MULTI_DAY";
  }, [tripTypes, selectedTripTypeId]);

  useEffect(() => {
    if (!isMultiDay) setValue("endDate", "");
  }, [isMultiDay, setValue]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await apiGet<InquiryOptionsResponse>("/website/inquiries/options", {
        cache: "no-store",
      });
      if (cancelled || !res?.data) return;
      setTripTypes(res.data.tripTypes || []);
      setCabTypes(res.data.cabTypes || []);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const onSubmit = async (values: QuoteFormValues) => {
    setSubmitError(null);
    setSuccessMessage(null);

    if (isMultiDay && !values.endDate) {
      setSubmitError("Please select an end date for multi-day trips.");
      return;
    }

    const fullMobile = toFullMobileNumber(values.countryCode, values.mobileNumber);

    const payload = {
      customerName: values.customerName.trim(),
      mobileNumber: fullMobile,
      email: values.email?.trim() || undefined,
      pickupLocation: values.pickupLocation.trim(),
      dropLocation: values.dropLocation.trim(),
      travelDate: values.travelDate,
      endDate: isMultiDay ? values.endDate || undefined : undefined,
      pickupTime: toLeadPickupTime(values.pickupTime),
      tripType: values.tripType,
      cabType: values.cabType,
      remarks: contextLabel
        ? `Inquiry submitted from website · ${contextLabel}`
        : "Inquiry submitted from website",
    };

    const res = await apiPost<InquiryCreateResponse>("/website/inquiries/create", payload);
    if (!res.ok) {
      setSubmitError(res.message || "Could not submit inquiry. Please try again.");
      return;
    }

    const leadId = res.data?.data?.leadId;
    setSuccessMessage(
      `Thank you, ${values.customerName.trim()}!${
        leadId ? ` Inquiry ${leadId} received.` : ""
      } Our team will contact you shortly on ${fullMobile}.`
    );
    reset();
  };

  return (
    <div className="booking-card relative overflow-visible rounded-2xl bg-white shadow-[0_0_50px_rgba(37,99,235,0.25)] ring-1 ring-blue/30">
      <div
        className={`brand-gradient flex items-center justify-between gap-3 px-3 py-2.5 sm:px-5 sm:py-3 ${
          compact ? "px-3 py-2" : ""
        }`}
      >
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/85">
            TrueWay Booking
          </p>
          <h2 className="text-sm font-bold text-white sm:text-base">REQUEST A QUOTE</h2>
          {contextLabel ? (
            <p className="mt-0.5 line-clamp-1 text-[10px] font-medium text-white/80">
              {contextLabel}
            </p>
          ) : null}
        </div>
        <a href={`tel:${siteConfig.phoneTel}`} className="hidden text-right sm:block">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-white/85">Call Now</p>
          <p className="text-xs font-bold text-white">{siteConfig.phoneDisplay}</p>
        </a>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className={`space-y-2.5 bg-white p-3 text-[#0a0a0b] sm:space-y-3 sm:p-5 ${
          compact ? "p-3 space-y-2" : ""
        }`}
        noValidate
      >
        <input type="hidden" name="leadSource" value="WEBSITE" readOnly />

        <div className="grid grid-cols-2 gap-2 sm:gap-3">
          <Field label="Name" required error={errors.customerName?.message} compact={compact}>
            <input
              type="text"
              className="input-field"
              placeholder="Full name"
              autoComplete="name"
              {...register("customerName")}
            />
          </Field>
          <Field label="Email" error={errors.email?.message} compact={compact}>
            <input
              type="email"
              className="input-field"
              placeholder="optional@email.com"
              autoComplete="email"
              {...register("email")}
            />
          </Field>

          <Field
            label="Mobile"
            required
            error={errors.countryCode?.message || errors.mobileNumber?.message}
            compact={compact}
            className="col-span-2"
          >
            <div className="flex w-full items-stretch gap-1.5">
              <div className="relative w-[4.75rem] shrink-0 sm:w-20">
                <select
                  className="input-field h-full cursor-pointer appearance-none !pl-2 !pr-6"
                  aria-label="Country code"
                  {...register("countryCode")}
                >
                  {COUNTRY_CODES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-1.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748b]"
                  aria-hidden
                />
              </div>
              <input
                type="tel"
                className="input-field !w-auto min-w-0 flex-1 basis-0"
                placeholder="Mobile number"
                autoComplete="tel-national"
                inputMode="numeric"
                {...register("mobileNumber")}
              />
            </div>
          </Field>

          <Field label="Travel Date" required error={errors.travelDate?.message} compact={compact}>
            <DateInput registration={register("travelDate")} />
          </Field>
          <Field label="Pickup Time" required error={errors.pickupTime?.message} compact={compact}>
            <div className="relative">
              <select className="input-field appearance-none pr-9" {...register("pickupTime")}>
                <option value="">Select time</option>
                {PICKUP_TIME_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
              <Clock
                className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94a3b8]"
                aria-hidden
              />
            </div>
          </Field>

          {isMultiDay ? (
            <Field
              label="End Date"
              required
              error={errors.endDate?.message}
              compact={compact}
              className="col-span-2"
            >
              <DateInput
                registration={register("endDate")}
                min={travelDate || undefined}
              />
            </Field>
          ) : null}

          <Field label="Pickup" required error={errors.pickupLocation?.message} compact={compact}>
            <input
              type="text"
              className="input-field"
              placeholder="Pickup area"
              {...register("pickupLocation")}
            />
          </Field>
          <Field label="Drop" required error={errors.dropLocation?.message} compact={compact}>
            <input
              type="text"
              className="input-field"
              placeholder="Drop area"
              {...register("dropLocation")}
            />
          </Field>

          <Field label="Trip Type" required error={errors.tripType?.message} compact={compact}>
            <select className="input-field" {...register("tripType")}>
              <option value="">Select</option>
              {tripTypes.map((opt) => (
                <option key={opt._id} value={opt._id}>
                  {opt.name}
                  {opt.durationType === "MULTI_DAY" ? " (Multi day)" : ""}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Cab Type" required error={errors.cabType?.message} compact={compact}>
            <select className="input-field" {...register("cabType")}>
              <option value="">Select</option>
              {cabTypes.map((opt) => (
                <option key={opt._id} value={opt._id}>
                  {opt.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <button type="submit" className="btn-orange w-full" disabled={isSubmitting}>
          <Send className="h-4 w-4" />
          {isSubmitting ? "Sending..." : "GET A QUOTE"}
        </button>

        {submitError ? (
          <p className="rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-xs text-[#b91c1c]">
            {submitError}
          </p>
        ) : null}

        {successMessage ? (
          <p className="rounded-lg border border-[#16a34a]/30 bg-[#f0fdf4] px-3 py-2 text-xs text-[#166534]">
            {successMessage}
          </p>
        ) : (
          <p className="booking-hint text-center text-[10px] sm:text-[11px]">
            Our team usually responds within a few minutes.
          </p>
        )}

        <div className="grid grid-cols-3 gap-1.5 border-t border-[#e5e7eb] pt-2.5 sm:gap-2 sm:pt-3">
          {[
            { icon: ShieldCheck, label: "Verified Drivers" },
            { icon: HandCoins, label: "Transparent Pricing" },
            { icon: Clock, label: "24*7 Support" },
          ].map((item) => (
            <div key={item.label} className="flex flex-col items-center gap-0.5 text-center sm:gap-1">
              <item.icon className="h-3.5 w-3.5 text-[#e11d2e] sm:h-4 sm:w-4" />
              <span className="booking-muted text-[9px] font-semibold leading-tight sm:text-[11px]">
                {item.label}
              </span>
            </div>
          ))}
        </div>
      </form>
    </div>
  );
}

function Field({
  label,
  error,
  required,
  className,
  compact,
  children,
}: {
  label: string;
  error?: string;
  required?: boolean;
  className?: string;
  compact?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`block min-w-0 ${className || ""}`}>
      <span
        className={`booking-label mb-1 block text-[11px] font-semibold sm:mb-1.5 sm:text-xs ${
          compact ? "mb-0.5 text-[10px]" : ""
        }`}
      >
        {label}
        {required ? <span className="text-[#e11d2e]"> *</span> : null}
      </span>
      {children}
      {error ? <span className="mt-0.5 block text-[10px] font-medium text-[#e11d2e] sm:text-xs">{error}</span> : null}
    </div>
  );
}
