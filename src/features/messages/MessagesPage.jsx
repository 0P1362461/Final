import React, { useRef, useState } from "react";
import {
  getMessageAttachmentDownloadUrl,
  getMessageThread,
  getMessages,
  sendMessage,
} from "../../api";
import { maxDocumentSize } from "../../constants";
import { Icon, initialsFor } from "../../components/common";
import { formatFileSize } from "../../utils";

export function MessagesPage({ messages, setMessages, user }) {
  const attachmentInputRef = useRef(null);
  const [recipientDraft, setRecipientDraft] = useState("");
  const [contact, setContact] = useState(null);
  const [thread, setThread] = useState([]);
  const [draft, setDraft] = useState("");
  const [attachment, setAttachment] = useState(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingThread, setLoadingThread] = useState(false);
  const activeConversationId = contact?.role === "team"
    ? "case-history"
    : contact ? `direct-${contact.id}` : null;

  const openConversation = async (recipientEmail) => {
    const isSameConversation = recipientEmail === "case"
      ? contact?.role === "team"
      : contact?.email === recipientEmail.trim().toLowerCase();
    if (!isSameConversation) {
      setContact(null);
      setThread([]);
      setDraft("");
      setAttachment(null);
      if (attachmentInputRef.current) attachmentInputRef.current.value = "";
    }
    setError("");
    setLoadingThread(true);
    try {
      const result = await getMessageThread(recipientEmail);
      setContact(result.contact);
      setThread(result.messages);
      setRecipientDraft(result.contact.email || "");
      setMessages(await getMessages());
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoadingThread(false);
    }
  };

  const openByEmail = (event) => {
    event.preventDefault();
    if (!recipientDraft.trim()) return;
    openConversation(recipientDraft.trim());
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!contact?.email || (!draft.trim() && !attachment)) return;
    setError("");
    setSending(true);
    const form = event.currentTarget;
    try {
      await sendMessage(contact.email, draft, attachment);
    } catch (requestError) {
      setError(requestError.message);
      setSending(false);
      return;
    }
    setDraft("");
    setAttachment(null);
    form.reset();
    try {
      const result = await getMessageThread(contact.email);
      setThread(result.messages);
      setMessages(await getMessages());
    } catch (requestError) {
      setError(`Message sent, but the conversation could not be refreshed: ${requestError.message}`);
    } finally {
      setSending(false);
    }
  };

  const chooseAttachment = (event) => {
    const file = event.target.files?.[0] || null;
    setError("");
    if (file && file.size > maxDocumentSize) {
      setError("Message attachments must be 8 MB or smaller.");
      event.target.value = "";
      setAttachment(null);
      return;
    }
    setAttachment(file);
  };

  return (
    <div className="inner-page">
      <div className="page-intro">
        <div className="eyebrow">PRIVATE, EMAIL-ADDRESSED CONVERSATIONS</div>
        <h2>Messages</h2>
        <p>
          {user.is_admin
            ? "Enter a registered student or immigration officer email."
            : "Enter an immigration officer's registered email."} Only you and the recipient can view a private conversation.
        </p>
      </div>
      <form className="private-message-recipient" onSubmit={openByEmail}>
        <label htmlFor="message-recipient-email">Recipient email</label>
        <input
          id="message-recipient-email"
          type="email"
          autoComplete="email"
          maxLength={150}
          required
          disabled={loadingThread || sending}
          value={recipientDraft}
          onChange={(event) => {
            const nextEmail = event.target.value;
            setRecipientDraft(nextEmail);
            if (contact?.email && nextEmail.trim().toLowerCase() !== contact.email.toLowerCase()) {
              setContact(null);
              setThread([]);
              setDraft("");
              setAttachment(null);
              if (attachmentInputRef.current) attachmentInputRef.current.value = "";
            }
          }}
          placeholder="name@example.com"
        />
        <button className="primary-button" type="submit" disabled={loadingThread || sending}>
          {loadingThread ? "Opening..." : "Open conversation"}
        </button>
      </form>
      {error && <p className="signup-error" role="alert">{error}</p>}
      <section className="card inbox-layout">
        <aside className="inbox-list" aria-label="Private conversations">
          <div className="inbox-list-header"><strong>Conversations</strong><span>{messages.length}</span></div>
          {messages.map((conversation) => (
            <button
              type="button"
              className={`inbox-message ${conversation.unread ? "inbox-unread" : ""} ${conversation.id === activeConversationId ? "inbox-selected" : ""}`}
              key={conversation.id}
              disabled={loadingThread || sending}
              onClick={() => openConversation(conversation.kind === "case" ? "case" : conversation.peer_email)}
            >
              <span className={`avatar avatar-${conversation.color}`}>{initialsFor(conversation.peer_name)}</span>
              <div>
                <span className="message-sender-line"><strong>{conversation.peer_name}</strong><span>{conversation.date}</span></span>
                <b>{conversation.peer_email || "Previous case conversation"}</b>
                <p>{conversation.preview}</p>
              </div>
              {conversation.unread && <span className="unread-dot" />}
            </button>
          ))}
          {messages.length === 0 && <p className="document-empty">No conversations yet.</p>}
        </aside>
        <div className="inbox-conversation">
          {contact ? (
            <>
              <header className="conversation-header">
                <span className={`avatar avatar-${contact.role === "admin" ? "lavender" : "peach"}`}>
                  {initialsFor(contact.name)}
                </span>
                <div><strong>{contact.name}</strong><span>{contact.email || "Previous case history"}</span></div>
                <span className="conversation-topic">
                  {contact.role === "team" ? "Historical case thread" : "Private"}
                </span>
              </header>
              <div className="conversation-body case-chat-thread" aria-live="polite">
                {loadingThread ? <p className="document-empty">Loading conversation...</p> : thread.length === 0 ? (
                  <p className="document-empty">No messages yet. Start the conversation below.</p>
                ) : thread.map((message) => (
                  <article className={`case-chat-message ${message.is_mine ? "case-chat-outbound" : ""}`} key={message.id}>
                    <div className="message-sender-line"><strong>{message.is_mine ? user.name : message.sender}</strong><span>{message.date}</span></div>
                    {message.body && <p>{message.body}</p>}
                    {message.attachment && (
                      <a className="message-attachment" href={getMessageAttachmentDownloadUrl(message.attachment.id)}>
                        <Icon name="file" size={14} />
                        {message.attachment.filename} · {formatFileSize(message.attachment.file_size)}
                      </a>
                    )}
                  </article>
                ))}
              </div>
              {contact.role === "team" ? (
                <p className="document-upload-hint private-message-history-note">
                  This earlier case conversation is kept as history. Start a new private conversation by entering the recipient's email above.
                </p>
              ) : (
                <form className="case-chat-compose private-message-compose" onSubmit={submit}>
                  <label className="review-feedback-label" htmlFor="private-message-body">Message {contact.name}</label>
                  <textarea id="private-message-body" maxLength={4000} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Write a private message..." />
                  <label className="review-feedback-label" htmlFor="private-message-attachment">Attach a PDF, PNG, or JPEG (up to 8 MB)</label>
                  <input
                    id="private-message-attachment"
                    ref={attachmentInputRef}
                    className="private-message-file"
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                    onChange={chooseAttachment}
                  />
                  {attachment && (
                    <small>
                      {attachment.name} · {formatFileSize(attachment.size)}{" "}
                      <button
                        type="button"
                        className="text-action"
                        onClick={() => {
                          setAttachment(null);
                          if (attachmentInputRef.current) attachmentInputRef.current.value = "";
                        }}
                      >
                        Remove
                      </button>
                    </small>
                  )}
                  <button className="primary-button" type="submit" disabled={sending || (!draft.trim() && !attachment)}>
                    {sending ? "Sending..." : "Send message"} <Icon name="send" size={15} />
                  </button>
                </form>
              )}
            </>
          ) : (
            <div className="new-message-state">
              <div className="empty-inbox-icon"><Icon name="message" size={20} /></div>
              <h3>Choose a conversation</h3>
              <p>Enter a recipient's registered email above, or select an existing conversation to view its saved history.</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
