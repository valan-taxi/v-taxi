import React, { useState } from "react";
import {
  Phone,
  MessageSquare,
  ChevronDown,
  Send,
  Mail,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { ALL_OFFICES, BOOKING_OFFICE, FAQS } from "../data/landingData";
import { submitContact } from "../lib/submitApplication";
import { normalizeMobile, v } from "./join/ApplicationForm";
import { GroupTitle, SelectField, TextField, textareaBase } from "./formUI";
import SectionHeader from "./SectionHeader";
import Reveal from "./Reveal";

export default function ContactQuickActions({ onOpenEnquiry }) {
  const [openFaq, setOpenFaq] = useState(0);
  const [showContactForm, setShowContactForm] = useState(false);

  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [district, setDistrict] = useState("Chennai");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [consent, setConsent] = useState(true);
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [submittedRef, setSubmittedRef] = useState("");

  const toggleFaq = (index) => setOpenFaq(openFaq === index ? -1 : index);

  const handleContactSubmit = async (e) => {
    e.preventDefault();
    if (submitting || !consent) return;

    const nameErr = v.name(name);
    if (nameErr) return setError(nameErr);
    const mobileErr = v.mobile(mobile);
    if (mobileErr) return setError(mobileErr);
    const emailErr = v.email(false)(email);
    if (emailErr) return setError(emailErr);
    if (!subject.trim() || subject.trim().length < 3) {
      return setError("Please enter a subject.");
    }
    if (!message.trim() || message.trim().length < 5) {
      return setError("Please enter your message.");
    }

    setError("");
    setSubmitting(true);
    try {
      const res = await submitContact({
        name: name.trim(),
        mobile: normalizeMobile(mobile),
        email: email.trim(),
        district,
        subject: subject.trim(),
        message: message.trim(),
        consent,
        website_url: websiteUrl,
      });
      setSubmittedRef(res.referenceCode || "Received");
      setName("");
      setMobile("");
      setEmail("");
      setSubject("");
      setMessage("");
    } catch (err) {
      setError(
        err?.message ||
          "Could not submit your message. Please try again or call our helpline."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="contact"
      className="py-20 sm:py-28 bg-slate-50 relative border-b border-slate-200 overflow-hidden"
    >
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[320px] bg-radial-fade pointer-events-none" />
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 relative flex flex-col items-center gap-16">
        {/* Contact */}
        <div className="flex flex-col items-center gap-6 w-full">
          <SectionHeader
            eyebrow="Contact & Quick Actions"
            icon={Phone}
            title="Ready to start"
            accent="your journey?"
            description="Call our Chennai Corporate Office or any district Branch Office on one common number, or submit your travel details for a quotation and launch privileges."
          />

          <Reveal y={18} className="flex flex-wrap justify-center items-center gap-3">
            <a
              href={`tel:${BOOKING_OFFICE.phoneRaw}`}
              className="lift px-5 py-3 rounded-2xl bg-white border border-slate-300 shadow-card-soft hover:border-crimson-400 hover:shadow-card-hover text-navy-900 font-mono font-bold text-base sm:text-lg flex items-center gap-2"
            >
              <Phone className="w-4 h-4 text-crimson-600" />
              <span>{BOOKING_OFFICE.phone}</span>
            </a>
          </Reveal>

          <Reveal y={16} className="flex flex-col sm:flex-row flex-wrap justify-center gap-3">
            <button
              onClick={() => onOpenEnquiry()}
              className="btn-shine flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl v-gradient-crimson text-white font-bold text-sm shadow-glow-crimson hover:brightness-105 transition"
            >
              <Send className="w-4 h-4" />
              <span>Send a Travel Enquiry</span>
            </button>
            <a
              href={`https://wa.me/${BOOKING_OFFICE.whatsapp}?text=${encodeURIComponent(
                "Hello V TAXI, I would like to enquire about your upcoming taxi services."
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm shadow-sm transition"
            >
              <MessageSquare className="w-4 h-4" />
              <span>Message on WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={() => {
                setShowContactForm((prev) => !prev);
                setSubmittedRef("");
                setError("");
              }}
              className="flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white border border-slate-300 hover:border-navy-900 text-navy-900 font-bold text-sm shadow-sm transition"
            >
              <Mail className="w-4 h-4 text-crimson-600" />
              <span>{showContactForm ? "Hide Contact Form" : "General Contact Form"}</span>
            </button>
          </Reveal>

          {showContactForm && (
            <div className="w-full max-w-2xl rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-card-soft animate-fade-up">
              {submittedRef ? (
                <div className="py-6 text-center space-y-3">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 border border-emerald-100 text-emerald-600">
                    <CheckCircle2 className="h-7 w-7" />
                  </div>
                  <h4 className="font-display text-xl text-navy-900">Message sent</h4>
                  <p className="inline-block rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1 font-mono text-xs font-bold text-emerald-700">
                    Reference ID: {submittedRef}
                  </p>
                  <p className="text-sm text-slate-600">
                    Thank you for contacting V TAXI. Our team will get back to you shortly.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubmittedRef("")}
                    className="text-xs font-bold text-crimson-600 hover:underline"
                  >
                    Send another message
                  </button>
                </div>
              ) : (
                <form onSubmit={handleContactSubmit} className="space-y-5">
                  <div className="hidden" aria-hidden="true">
                    <input
                      type="text"
                      name="website_url"
                      tabIndex={-1}
                      autoComplete="off"
                      value={websiteUrl}
                      onChange={(e) => setWebsiteUrl(e.target.value)}
                    />
                  </div>
                  <GroupTitle>Send us a message</GroupTitle>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <TextField
                      label="Your name"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Karthik Subramanian"
                    />
                    <TextField
                      label="Mobile number"
                      required
                      type="tel"
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="98400 00000"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <TextField
                      label="Email address"
                      hint="(optional)"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="karthik@example.com"
                    />
                    <SelectField
                      label="District"
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                    >
                      {ALL_OFFICES.map((o) => (
                        <option key={o.name} value={o.name}>
                          {o.name}
                        </option>
                      ))}
                    </SelectField>
                  </div>
                  <TextField
                    label="Subject"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Corporate tie-up, feedback, or general enquiry"
                  />
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Message <span className="text-crimson-600">*</span>
                    </label>
                    <textarea
                      rows="3"
                      required
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="How can our team assist you?"
                      className={textareaBase}
                    />
                  </div>
                  <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-slate-50 p-3.5">
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-crimson-600 focus:ring-crimson-500"
                    />
                    <span className="text-xs leading-relaxed text-slate-600">
                      I consent to V TAXI contacting me regarding this message.
                    </span>
                  </label>
                  {error && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={!consent || submitting}
                    className="btn-shine flex h-11 w-full items-center justify-center gap-2 rounded-xl v-gradient-crimson text-sm font-bold text-white shadow-glow-crimson transition hover:brightness-105 disabled:opacity-50"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Sending message…
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" />
                        Submit message
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        {/* FAQ */}
        <div className="w-full space-y-6">
          <SectionHeader
            eyebrow="FAQ"
            tone="slate"
            title="Frequently Asked"
            accent="Questions"
            description="Key details about V TAXI services, vehicles and our pre-launch process."
          />

          <div className="space-y-3">
            {FAQS.map((faq, index) => {
              const isOpen = openFaq === index;
              return (
                <Reveal key={faq.q} delay={index * 45} y={14}>
                  <div
                    className={`bg-white rounded-2xl border shadow-card-soft overflow-hidden transition-colors ${
                      isOpen ? "border-crimson-300" : "border-slate-200"
                    }`}
                  >
                    <button
                      onClick={() => toggleFaq(index)}
                      className="w-full p-5 text-left flex items-center justify-between gap-4 hover:bg-slate-50 transition"
                    >
                      <span className="text-xs sm:text-sm font-bold text-navy-900">
                        {faq.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-crimson-600 flex-shrink-0 transition-transform duration-300 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    <div
                      className="grid transition-all duration-300 ease-out"
                      style={{
                        gridTemplateRows: isOpen ? "1fr" : "0fr",
                      }}
                    >
                      <div className="overflow-hidden">
                        <p className="px-5 pb-5 pt-1 text-xs sm:text-sm text-slate-600 leading-relaxed border-t border-slate-100">
                          {faq.a}
                        </p>
                      </div>
                    </div>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
