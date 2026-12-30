"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Send } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api";

const contactSchema = z.object({
  name: z.string().min(2, "Please enter your name"),
  phone: z
    .string()
    .min(10, "Please enter a valid 10-digit mobile number")
    .regex(/^[0-9+\-\s()]{10,15}$/, "Please enter a valid mobile number"),
  message: z.string().min(5, "Please enter your message"),
});

type ContactValues = z.infer<typeof contactSchema>;

type OptionRow = { _id: string; name: string };

type InquiryOptionsResponse = {
  success?: boolean;
  data?: { tripTypes?: OptionRow[]; cabTypes?: OptionRow[] };
};

type InquiryCreateResponse = {
  success?: boolean;
  message?: string;
  data?: { leadId?: string };
};

export function ContactForm() {
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [defaultTripType, setDefaultTripType] = useState("");
  const [defaultCabType, setDefaultCabType] = useState("");

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: { name: "", phone: "", message: "" },
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await apiGet<InquiryOptionsResponse>("/website/inquiries/options", {
        cache: "no-store",
      });
      if (cancelled || !res?.data) return;
      setDefaultTripType(res.data.tripTypes?.[0]?._id || "");
      setDefaultCabType(res.data.cabTypes?.[0]?._id || "");
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const onSubmit = async (values: ContactValues) => {
    setSuccessMessage(null);
    setSubmitError(null);

    if (!defaultTripType || !defaultCabType) {
      setSubmitError("Form is not ready yet. Please try again in a moment.");
      return;
    }

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const travelDate = tomorrow.toISOString().slice(0, 10);

    const payload = {
      customerName: values.name.trim(),
      mobileNumber: values.phone.trim(),
      email: "",
      pickupLocation: "Contact form",
      dropLocation: "To be confirmed",
      travelDate,
      pickupTime: "10:00 AM",
      tripType: defaultTripType,
      cabType: defaultCabType,
      customerRequirements: values.message.trim(),
      remarks: `Contact page message · ${values.message.trim()}`,
    };

    const res = await apiPost<InquiryCreateResponse>("/website/inquiries/create", payload);
    if (!res.ok) {
      setSubmitError(res.message || "Could not send message. Please try again.");
      return;
    }

    setSuccessMessage(
      `Thank you, ${values.name.trim()}! We received your message${
        res.data?.data?.leadId ? ` (${res.data.data.leadId})` : ""
      }. Our team will call you shortly.`
    );
    reset();
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-bg-card shadow-[0_16px_40px_rgba(15,39,68,0.08)]">
      <div className="brand-gradient px-5 py-4">
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/85">
          Contact Us
        </p>
        <h2 className="text-lg font-bold text-white">Send a Message</h2>
        <p className="mt-1 text-xs text-white/80">We usually reply within a few minutes.</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 p-5" noValidate>
        <div>
          <label htmlFor="contact-name" className="mb-1.5 block text-sm font-medium text-text-main">
            Name <span className="text-orange">*</span>
          </label>
          <input
            id="contact-name"
            type="text"
            className="input-field"
            placeholder="Your full name"
            autoComplete="name"
            {...register("name")}
          />
          {errors.name ? (
            <p className="mt-1 text-xs text-orange">{errors.name.message}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="contact-phone" className="mb-1.5 block text-sm font-medium text-text-main">
            Phone <span className="text-orange">*</span>
          </label>
          <input
            id="contact-phone"
            type="tel"
            className="input-field"
            placeholder="10-digit mobile number"
            autoComplete="tel"
            {...register("phone")}
          />
          {errors.phone ? (
            <p className="mt-1 text-xs text-orange">{errors.phone.message}</p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="contact-message"
            className="mb-1.5 block text-sm font-medium text-text-main"
          >
            Message <span className="text-orange">*</span>
          </label>
          <textarea
            id="contact-message"
            rows={5}
            className="input-field min-h-[120px] resize-y"
            placeholder="How can we help you?"
            {...register("message")}
          />
          {errors.message ? (
            <p className="mt-1 text-xs text-orange">{errors.message.message}</p>
          ) : null}
        </div>

        {submitError ? (
          <p className="rounded-lg border border-orange/30 bg-orange/10 px-3 py-2 text-sm text-orange">
            {submitError}
          </p>
        ) : null}

        {successMessage ? (
          <p className="rounded-lg border border-blue/20 bg-blue/10 px-3 py-2 text-sm text-text-main">
            {successMessage}
          </p>
        ) : null}

        <button type="submit" className="btn-orange w-full" disabled={isSubmitting}>
          <Send className="h-4 w-4" />
          {isSubmitting ? "Sending..." : "Send Message"}
        </button>
      </form>
    </div>
  );
}
