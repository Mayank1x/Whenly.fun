"use client";
import { useState } from "react";
import { api } from "./ui";

export function ContactForm() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [reference, setReference] = useState("");
  if (reference)
    return (
      <div className="guide" role="status">
        <strong>Message received</strong>
        <p>Keep this reference for follow-up: {reference}</p>
      </div>
    );
  return (
    <form
      className="inbox"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const fields = new FormData(e.currentTarget);
        const message = String(fields.get("message")).trim();
        if (message.length < 10) {
          setError("Please include at least 10 characters of detail.");
          return;
        }
        setBusy(true);
        setError("");
        try {
          const result = await api("contact", {
            topic: fields.get("topic"),
            message,
            reply_to: String(fields.get("email")).trim() || null,
          });
          setReference(result.reference);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Please try again.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        Topic
        <select name="topic">
          <option>Feedback</option>
          <option>Bug</option>
          <option>Clue correction</option>
          <option>Account or privacy</option>
        </select>
      </label>
      <label>
        Message
        <textarea
          name="message"
          required
          minLength={10}
          maxLength={1500}
          placeholder="What happened? Include the puzzle date if relevant."
        />
      </label>
      <label>
        Reply email (optional)
        <input
          type="email"
          name="email"
          autoComplete="email"
          maxLength={254}
          pattern=".+@.+[.].+"
          placeholder="you@example.com"
        />
      </label>
      <small>
        Leave out passwords and sensitive details. See how we handle your
        message in our <a href="/privacy">privacy policy</a>.
      </small>
      {error && <div role="alert">{error}</div>}
      <button type="submit" className="primary" disabled={busy}>
        {busy ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}
