import { z } from "zod";

export const COUNTRY_CODES = [
  { code: "+91", label: "IN +91", dial: "91" },
  { code: "+971", label: "AE +971", dial: "971" },
  { code: "+977", label: "NP +977", dial: "977" },
  { code: "+880", label: "BD +880", dial: "880" },
  { code: "+94", label: "LK +94", dial: "94" },
  { code: "+1", label: "US +1", dial: "1" },
  { code: "+44", label: "UK +44", dial: "44" },
] as const;

export const quoteFormSchema = z
  .object({
    customerName: z.string().min(2, "Please enter your full name"),
    countryCode: z.string().min(2, "Please select country code"),
    mobileNumber: z
      .string()
      .regex(/^[0-9]{6,12}$/, "Please enter a valid mobile number"),
    email: z
      .string()
      .email("Please enter a valid email")
      .optional()
      .or(z.literal("")),
    pickupLocation: z.string().min(2, "Please enter pickup location"),
    dropLocation: z.string().min(2, "Please enter drop location"),
    travelDate: z.string().min(1, "Please select travel date"),
    endDate: z.string().optional().or(z.literal("")),
    pickupTime: z.string().min(1, "Please select pickup time"),
    tripType: z.string().min(1, "Please select trip type"),
    cabType: z.string().min(1, "Please select cab type"),
  })
  .superRefine((values, ctx) => {
    // endDate required only when the selected trip type is MULTI_DAY — validated in the form UI/submit
    if (values.endDate && values.travelDate && values.endDate < values.travelDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "End date cannot be before travel date",
      });
    }
  });

export type QuoteFormValues = z.infer<typeof quoteFormSchema>;

/** Combine country code + local mobile → E.164 style (+9198...). */
export function toFullMobileNumber(countryCode: string, mobileNumber: string) {
  const dial = String(countryCode || "").replace(/\D/g, "");
  const local = String(mobileNumber || "").replace(/\D/g, "");
  if (!dial || !local) return "";
  return `+${dial}${local}`;
}

/** Normalize pickup time to lead-style "h:mm AM/PM" (accepts 24h or already 12h). */
export function toLeadPickupTime(value: string) {
  const raw = String(value || "").trim();
  if (!raw) return "";

  const twelve = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(raw);
  if (twelve) {
    const hour = Number(twelve[1]);
    const minute = twelve[2];
    const period = twelve[3].toUpperCase();
    if (!Number.isFinite(hour) || hour < 1 || hour > 12) return raw;
    return `${hour}:${minute} ${period}`;
  }

  const match = /^(\d{1,2}):(\d{2})$/.exec(raw);
  if (!match) return raw;
  let hour = Number(match[1]);
  const minute = match[2];
  if (!Number.isFinite(hour) || hour < 0 || hour > 23) return raw;
  const period = hour >= 12 ? "PM" : "AM";
  hour = hour % 12 || 12;
  return `${hour}:${minute} ${period}`;
}
