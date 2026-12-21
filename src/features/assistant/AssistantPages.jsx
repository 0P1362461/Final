import React, { useState } from "react";
import { Icon } from "../../components/common";
import { quickQuestions } from "../../constants";

export function AssistantReply({ text, navigate }) {
  const lowered = text.toLowerCase();
  let answer;
  let action;
  if (lowered.includes("visa") || lowered.includes("application") || lowered.includes("status")) {
    answer = "Your student visa application is currently under review. Your application and biometrics are complete, and the immigration team is reviewing your file. I’ll take you to your tracker so you can see each step.";
    action = { label: "Open visa tracker", section: "visa" };
  } else if (lowered.includes("arrive") || lowered.includes("travel") || lowered.includes("when")) {
    answer = "Your program begins on September 15, and welcome week starts September 9. We recommend arriving a few days before welcome week so you have time to settle in. Your advisor can help with arrival questions.";
    action = { label: "Ask your advisor", section: "messages" };
  } else if (lowered.includes("message") || lowered.includes("advisor") || lowered.includes("contact")) {
    answer = "Your international student advisor is Ava Morgan. You can message Ava directly from your university inbox — I’ll open it for you.";
    action = { label: "Go to messages", section: "messages" };
  } else {
    answer = "I can help you find your visa updates, get in touch with your advisor, or answer questions about getting ready for campus. What would you like to know?";
  }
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

export function AssistantCard({ onAsk, navigate, compact = false, firstName }) {
  const [input, setInput] = useState("");
  const [answer, setAnswer] = useState("");
  const submit = (value = input) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    setAnswer(trimmed);
    setInput("");
    if (onAsk) onAsk(trimmed);
  };
  return (
    <section className={`card assistant-card ${compact ? "assistant-compact" : ""}`}>
      <div className="assistant-card-heading">
        <div className="assistant-icon"><Icon name="spark" size={18} /></div>
        <div><h2>Ask Orbit</h2><p>Your student support assistant</p></div>
        <span className="online-indicator"><i /> Online</span>
      </div>
      {!compact && (
        <div className="assistant-greeting">
          <div className="assistant-mini-avatar"><Icon name="spark" size={14} /></div>
          <div className="assistant-bubble"><p>Hi {firstName}! I can help you find your way around. What’s on your mind?</p><span>Orbit · just now</span></div>
        </div>
      )}
      {answer && (
        <div className="assistant-response">
          <div className="user-question">{answer}</div>
          <div className="assistant-mini-avatar"><Icon name="spark" size={14} /></div>
          <AssistantReply text={answer} navigate={navigate} />
        </div>
      )}
      <div className="quick-questions">
        {quickQuestions.map((question) => <button key={question} onClick={() => submit(question)}>{question}</button>)}
      </div>
      <form className="assistant-input" onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <input aria-label="Ask Orbit a question" value={input} onChange={(event) => setInput(event.target.value)} placeholder="Ask me anything..." />
        <button type="submit" aria-label="Send question" disabled={!input.trim()}><Icon name="arrow" size={17} /></button>
      </form>
      <p className="assistant-disclaimer">Orbit can make mistakes. For official advice, message your advisor.</p>
    </section>
  );
}

export function AssistantPage({ navigate, firstName }) {
  return (
    <div className="inner-page assistant-page">
      <div className="page-intro"><div className="eyebrow">A LITTLE HELP, RIGHT WHEN YOU NEED IT</div><h2>Meet Orbit</h2><p>Your guide to visa updates, university support, and finding your way around.</p></div>
      <div className="assistant-page-content">
        <div className="assistant-welcome-panel"><div className="assistant-big-icon"><Icon name="spark" size={27} /></div><h3>Hi {firstName}, where can I help?</h3><p>Ask me a question or choose a suggestion below. I can point you to the right place in your portal.</p><div className="assistant-capabilities"><span><Icon name="check" size={14} /> Visa application updates</span><span><Icon name="check" size={14} /> Connecting with your advisor</span><span><Icon name="check" size={14} /> Finding your way around</span></div></div>
        <AssistantCard navigate={navigate} compact firstName={firstName} />
      </div>
      <div className="assistant-note"><Icon name="clock" size={17} /><span>For official immigration advice, please contact your university advisor. Orbit is here to help you navigate, not replace expert guidance.</span></div>
    </div>
  );
}
