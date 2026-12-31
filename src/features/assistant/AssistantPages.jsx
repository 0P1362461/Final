import React, { useEffect, useState } from "react";
import {
  getAssistantReminders,
  saveAssistantReminderPreferences,
} from "../../api";
import { Icon } from "../../components/common";
import { quickQuestions } from "../../constants";
import {
  daysUntilVisaExpiry,
  immigrationTypeLabel,
  visaCaseStatusLabel,
} from "../../utils";

const emptyPreferences = {
  enabled: false,
  notify_email: false,
  notify_sms: false,
  notify_whatsapp: false,
  phone_number: "",
};

function displayDate(date) {
  const parsed = new Date(`${date}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleDateString();
}

function createAssistantAnswer(text, context = {}) {
  const lowered = text.toLowerCase();
  const {
    firstName = "there",
    universityName = "your university",
    systemName = "Orbit",
    visaCase,
    visaProfile,
    studentPayment,
    reminders = [],
    remindersLoaded = false,
  } = context;
  const action = (label, section) => ({ label, section });
  let answer;
  let nextAction;

  if (lowered.includes("expire") || lowered.includes("expiry")) {
    if (visaProfile?.visa_expiry_date) {
      const daysRemaining = daysUntilVisaExpiry(visaProfile.visa_expiry_date);
      answer = daysRemaining < 0
        ? `Your pass expired on ${displayDate(visaProfile.visa_expiry_date)}. Please contact the immigration team to confirm your next steps.`
        : daysRemaining === 0
          ? "Your pass expires today. Please contact the immigration team to confirm your next steps."
          : `Your pass expires on ${displayDate(visaProfile.visa_expiry_date)} (${daysRemaining} days from today).`;
    } else {
      answer = "I don't have a pass expiry date saved for you yet. Add it in your Visa tracker so I can help you keep track.";
    }
    nextAction = action("Open visa tracker", "visa");
  } else if (lowered.includes("payment") || lowered.includes("receipt")) {
    if (visaCase?.status !== "approved") {
      answer = "Payment is not currently due in your portal. Only make a payment after your application is approved and the immigration officer has provided instructions.";
    } else if (!studentPayment?.instructions) {
      answer = "Your application is approved, but payment instructions have not been posted yet. Wait for the immigration officer's instructions before paying.";
    } else if (studentPayment.receipt_needs_reupload) {
      answer = "Your payment instructions changed after your receipt was uploaded. Please upload a receipt for the current instructions.";
    } else if (studentPayment.receipt) {
      answer = "Your payment receipt is uploaded. You can review its status in your Visa tracker.";
    } else {
      answer = "Payment instructions are available, but a receipt has not been uploaded yet. Follow the instructions and upload the receipt in your Visa tracker.";
    }
    nextAction = action("Open visa tracker", "visa");
  } else if (lowered.includes("document") || lowered.includes("upload") || lowered.includes("checklist")) {
    const documentReminder = reminders.find((item) => item.key.startsWith("documents_"));
    answer = documentReminder
      ? documentReminder.body
      : `I can take you to your ${universityName} document checklist so you can review your uploads and any feedback.`;
    nextAction = action("Review documents", "documents");
  } else if (lowered.includes("what should i do next") || lowered.includes("next step") || lowered.includes("reminder")) {
    const reminder = reminders[0];
    answer = reminder
      ? `${reminder.title}: ${reminder.body}`
      : remindersLoaded
        ? `I don't see any outstanding ${systemName} reminders for you right now. You can check your ${universityName} application or message your immigration team if you need help.`
        : `Let's review your ${universityName} visa tracker for the latest status and next steps.`;
    nextAction = reminder
      ? action("Review this reminder", reminder.section)
      : action("Open visa tracker", "visa");
  } else if (lowered.includes("visa") || lowered.includes("application") || lowered.includes("status") || lowered.includes("case")) {
    if (visaCase) {
      const type = immigrationTypeLabel(visaCase.application_type, visaCase.application_type_other);
      const applicationName = type === "Not specified" ? "immigration application" : type;
      const status = visaCaseStatusLabel(visaCase.status);
      answer = `Your ${applicationName} for ${universityName} is currently marked "${status}".`;
      if (visaCase.status_note) answer += ` Latest update: ${visaCase.status_note}`;
      if (visaCase.application_reference) answer += ` Reference: ${visaCase.application_reference}.`;
    } else {
      answer = `I can't load your application status right now. Please try the Visa tracker again, or contact your immigration team.`;
    }
    nextAction = action("Open visa tracker", "visa");
  } else if (lowered.includes("arrive") || lowered.includes("travel") || lowered.includes("when")) {
    answer = `I can't see a confirmed start or arrival date for ${universityName} in your portal details. Check your admission letter, or contact your institution through Messages.`;
    nextAction = action("Open messages", "messages");
  } else if (lowered.includes("message") || lowered.includes("advisor") || lowered.includes("contact")) {
    answer = "I can open Messages, where you can start a conversation with your immigration officer using their registered email address.";
    nextAction = action("Go to messages", "messages");
  } else if (lowered.includes("university") || lowered.includes("school")) {
    answer = `Your portal is set up for ${universityName}. I can help you review your application, documents, payment steps, or reminders.`;
  } else {
    answer = `Hi ${firstName}! I can help you review your ${universityName} application, pass expiry, documents, payment steps, or reminders. What would you like to check?`;
  }
  return { answer, action: nextAction };
}

export function AssistantReply({ text, navigate, context }) {
  const { answer, action } = createAssistantAnswer(text, context);
  return (
    <div className="assistant-answer">
      <p>{answer}</p>
      {action && (
        <button className="text-action" onClick={() => navigate(action.section)}>
          {action.label} <Icon name="arrow" size={15} />
        </button>
      )}
    </div>
  );
}

export function AssistantCard({ onAsk, navigate, compact = false, firstName, systemName = "Orbit", context = {} }) {
  const [input, setInput] = useState("");
  const [answer, setAnswer] = useState("");
  const submit = (value = input) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    setAnswer(trimmed);
    setInput("");
    if (onAsk) onAsk(trimmed);
  };
  const replyContext = { ...context, firstName: context.firstName || firstName, systemName };
  return (
    <section className={`card assistant-card ${compact ? "assistant-compact" : ""}`}>
      <div className="assistant-card-heading">
        <div className="assistant-icon"><Icon name="spark" size={18} /></div>
        <div><h2>Ask {systemName}</h2><p>Your student support assistant</p></div>
        <span className="online-indicator"><i /> Online</span>
      </div>
      {!compact && (
        <div className="assistant-greeting">
          <div className="assistant-mini-avatar"><Icon name="spark" size={14} /></div>
          <div className="assistant-bubble"><p>Hi {firstName}! I can help with your current application and next steps. What’s on your mind?</p><span>{systemName} · just now</span></div>
        </div>
      )}
      {answer && (
        <div className="assistant-response">
          <div className="user-question">{answer}</div>
          <div className="assistant-mini-avatar"><Icon name="spark" size={14} /></div>
          <AssistantReply text={answer} navigate={navigate} context={replyContext} />
        </div>
      )}
      <div className="quick-questions">
        {quickQuestions.map((question) => <button key={question} onClick={() => submit(question)}>{question}</button>)}
      </div>
      <form className="assistant-input" onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <input aria-label={`Ask ${systemName} a question`} value={input} onChange={(event) => setInput(event.target.value)} placeholder="Ask me anything..." />
        <button type="submit" aria-label="Send question" disabled={!input.trim()}><Icon name="arrow" size={17} /></button>
      </form>
      <p className="assistant-disclaimer">{systemName} can make mistakes. For official advice, message your advisor.</p>
    </section>
  );
}

export function AssistantPage({
  systemName = "Orbit",
  navigate,
  firstName,
  user,
  universityName,
  visaCase,
  visaProfile,
  studentPayment,
}) {
  const [reminders, setReminders] = useState([]);
  const [preferences, setPreferences] = useState(emptyPreferences);
  const [availableChannels, setAvailableChannels] = useState({});
  const [remindersLoading, setRemindersLoading] = useState(!user?.is_admin);
  const [remindersError, setRemindersError] = useState("");
  const [preferenceError, setPreferenceError] = useState("");
  const [preferenceNotice, setPreferenceNotice] = useState("");
  const [savingPreferences, setSavingPreferences] = useState(false);

  useEffect(() => {
    if (user?.is_admin) return undefined;
    let active = true;
    setRemindersLoading(true);
    getAssistantReminders()
      .then((result) => {
        if (!active) return;
        setReminders(result.reminders);
        setPreferences(result.preferences);
        setAvailableChannels(result.available_channels);
        setRemindersError("");
      })
      .catch((error) => {
        if (active) setRemindersError(error.message);
      })
      .finally(() => {
        if (active) setRemindersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.id, user?.is_admin]);

  const context = {
    firstName,
    universityName,
    systemName,
    visaCase,
    visaProfile,
    studentPayment,
    reminders,
    remindersLoaded: !remindersLoading && !remindersError,
  };

  const savePreferences = async (event) => {
    event.preventDefault();
    setPreferenceError("");
    setPreferenceNotice("");
    setSavingPreferences(true);
    try {
      const result = await saveAssistantReminderPreferences(preferences);
      setPreferences(result.preferences);
      setAvailableChannels(result.available_channels);
      setPreferenceNotice(`${systemName} reminder preferences saved.`);
    } catch (error) {
      setPreferenceError(error.message);
    } finally {
      setSavingPreferences(false);
    }
  };

  return (
    <div className="inner-page assistant-page">
      <div className="page-intro"><div className="eyebrow">A LITTLE HELP, RIGHT WHEN YOU NEED IT</div><h2>Meet {systemName}</h2><p>Your guide to visa updates, university support, and finding your way around.</p></div>
      {!user?.is_admin && reminders.length > 0 && (
        <section className="assistant-reminders" aria-live="polite">
          <div className="assistant-reminders-heading">
            <div className="assistant-icon"><Icon name="clock" size={17} /></div>
            <div><h3>Your reminders, {firstName}</h3><p>Based on your current portal details.</p></div>
          </div>
          {reminders.map((reminder) => (
            <article key={reminder.key} className="assistant-reminder">
              <div><strong>{reminder.title}</strong><p>{reminder.body}</p></div>
              <button type="button" className="text-action" onClick={() => navigate(reminder.section)}>
                Review <Icon name="arrow" size={14} />
              </button>
            </article>
          ))}
        </section>
      )}
      {remindersError && !user?.is_admin && <p className="signup-error" role="alert">{remindersError}</p>}
      {!user?.is_admin && remindersLoading && <p className="document-empty">Checking your current reminders...</p>}
      <div className="assistant-page-content">
        <div className="assistant-welcome-panel">
          <div className="assistant-big-icon"><Icon name="spark" size={27} /></div>
          <h3>Hi {firstName}, where can I help?</h3>
          <p>
            {visaCase
              ? `Your ${visaCase.application_type ? immigrationTypeLabel(visaCase.application_type, visaCase.application_type_other) : "immigration"} application for ${universityName} is ${visaCaseStatusLabel(visaCase.status).toLowerCase()}. Ask ${systemName} about your next step.`
              : `Ask about your ${universityName} account, or choose a suggestion below.`}
          </p>
          <div className="assistant-capabilities">
            <span><Icon name="check" size={14} /> Your application and visa details</span>
            <span><Icon name="check" size={14} /> Personal document and payment reminders</span>
            <span><Icon name="check" size={14} /> Contacting your immigration team</span>
          </div>
        </div>
        <AssistantCard
          navigate={navigate}
          compact
          firstName={firstName}
          systemName={systemName}
          context={context}
        />
      </div>
      {!user?.is_admin && (
        <section className="card assistant-reminder-settings">
          <div>
            <h3>{systemName} reminder preferences</h3>
            <p>In-app reminders appear each time you visit {systemName}. With your separate opt-in, external reminders are combined and sent at most once per day while a reminder is active. These choices do not change your visa-expiry notification settings.</p>
          </div>
          {!remindersLoading && !remindersError && (
            <form className="assistant-reminder-form" onSubmit={savePreferences}>
              <label className="assistant-reminder-channel">
                <input
                  type="checkbox"
                  checked={preferences.enabled}
                  onChange={(event) => setPreferences((current) => ({ ...current, enabled: event.target.checked }))}
                />
                <span>Enable external {systemName} reminders</span>
              </label>
              <label className="assistant-reminder-channel">
                <input
                  type="checkbox"
                  checked={preferences.notify_email}
                  disabled={!preferences.enabled}
                  onChange={(event) => setPreferences((current) => ({ ...current, notify_email: event.target.checked }))}
                />
                <span>Email <small>({user.email}){availableChannels.email ? "" : " · queued until email delivery is configured"}</small></span>
              </label>
              <label className="assistant-reminder-channel">
                <input
                  type="checkbox"
                  checked={preferences.notify_sms}
                  disabled={!preferences.enabled}
                  onChange={(event) => setPreferences((current) => ({ ...current, notify_sms: event.target.checked }))}
                />
                <span>SMS <small>{availableChannels.sms ? "· available" : "· queued until SMS delivery is configured"}</small></span>
              </label>
              <label className="assistant-reminder-channel">
                <input
                  type="checkbox"
                  checked={preferences.notify_whatsapp}
                  disabled={!preferences.enabled}
                  onChange={(event) => setPreferences((current) => ({ ...current, notify_whatsapp: event.target.checked }))}
                />
                <span>WhatsApp <small>{availableChannels.whatsapp ? "· available" : `· requires an approved ${systemName} reminder template`}</small></span>
              </label>
              {preferences.enabled && (preferences.notify_sms || preferences.notify_whatsapp) && (
                <>
                  <label htmlFor="assistant-reminder-phone">Mobile number with country code</label>
                  <input
                    id="assistant-reminder-phone"
                    type="tel"
                    autoComplete="tel"
                    maxLength={20}
                    required
                    value={preferences.phone_number}
                    onChange={(event) => setPreferences((current) => ({ ...current, phone_number: event.target.value }))}
                    placeholder="+254712345678"
                  />
                </>
              )}
              {preferenceError && <p className="signup-error" role="alert">{preferenceError}</p>}
              {preferenceNotice && <p className="signup-notice" role="status">{preferenceNotice}</p>}
              <button className="primary-button" type="submit" disabled={savingPreferences}>
                {savingPreferences ? "Saving..." : "Save reminder preferences"}
              </button>
            </form>
          )}
        </section>
      )}
      <div className="assistant-note"><Icon name="clock" size={17} /><span>For official immigration advice, please contact your university advisor. {systemName} is here to help you navigate, not replace expert guidance.</span></div>
    </div>
  );
}
