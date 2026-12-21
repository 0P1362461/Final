import React, { useState } from "react";
import { getMessages, sendMessage } from "../../api";
import { Icon } from "../../components/common";

export function MessagesPage({ messages, setMessages, user }) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    if (!draft.trim()) return;
    setError("");
    setSending(true);
    try {
      await sendMessage(draft);
      setDraft("");
      setMessages(await getMessages());
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSending(false);
    }
  };
  return (
    <div className="inner-page">
      <div className="page-intro"><div className="eyebrow">YOUR PRIVATE CASE CONVERSATION</div><h2>Messages</h2><p>Ask a question about your Kenya immigration application or reply to your immigration officer.</p></div>
      <section className="card student-case-chat">
        <div className="case-chat-thread" aria-live="polite">
          {messages.length === 0 ? <div className="document-empty"><p>No messages yet. Send your immigration team a question below.</p></div> : messages.map((message) => (
            <article className={`case-chat-message ${message.sender_role === "student" ? "case-chat-outbound" : ""}`} key={message.id}>
              <div className="message-sender-line"><strong>{message.sender_role === "student" ? user.name : message.sender}</strong><span>{message.date}</span></div>
              <p>{message.body}</p>
            </article>
          ))}
        </div>
        {error && <p className="signup-error" role="alert">{error}</p>}
        <form className="case-chat-compose" onSubmit={submit}>
          <label className="review-feedback-label" htmlFor="student-message">Message your immigration team</label>
          <textarea id="student-message" maxLength={4000} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Type your question or concern..." />
          <button className="primary-button" type="submit" disabled={sending || !draft.trim()}>{sending ? "Sending..." : "Send message"} <Icon name="send" size={15} /></button>
        </form>
      </section>
    </div>
  );
}
