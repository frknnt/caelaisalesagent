"use client";

import { useState } from "react";

import { Button } from "@/components/ui/Button";
import { contactTopics, type ContactTopic } from "@/lib/leads/validation";

import { ChoiceGroup } from "./ChoiceGroup";
import { ConsentFields } from "./ConsentFields";
import { TextAreaField, TextField } from "./Field";
import { FormStatus } from "./FormStatus";
import { useLeadForm } from "./useLeadForm";

interface ContactFormProps {
  initialTopic: ContactTopic | "";
}

export function ContactForm({ initialTopic }: ContactFormProps) {
  const { state, action, pending, onSubmit, statusRef } = useLeadForm();
  const [topic, setTopic] = useState<string>(initialTopic);
  const errors = state.fieldErrors;
  const isDemo = topic === "demo";

  return (
    <form
      action={action}
      onSubmit={onSubmit}
      noValidate
      aria-busy={pending}
      className="space-y-6"
    >
      <input type="hidden" name="kind" value="contact" />
      <FormStatus
        ref={statusRef}
        state={state}
        successTitle="Teşekkürler. Mesajınız yola çıktı."
        successText="Ekipten biri verdiğiniz adrese yanıt verecek."
      />
      <ChoiceGroup
        name="topic"
        legend="Ne hakkında konuşmak istersiniz?"
        choices={contactTopics}
        value={topic}
        onChange={setTopic}
        error={errors.topic}
        columns="pill"
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          id="name"
          name="name"
          label="Ad soyad"
          autoComplete="name"
          required
          error={errors.name}
        />
        <TextField
          id="email"
          name="email"
          type="email"
          label="İş e-postası"
          autoComplete="email"
          required
          error={errors.email}
        />
      </div>
      <TextField
        id="company"
        name="company"
        label="Şirket"
        autoComplete="organization"
        optional
        error={errors.company}
      />
      <TextAreaField
        id="message"
        name="message"
        label={isDemo ? "Demoda neler olsun?" : "Mesaj"}
        optional={isDemo}
        required={!isDemo}
        error={errors.message}
      />
      <ConsentFields />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Gönderiliyor…" : isDemo ? "Demo iste" : "Mesaj gönder"}
      </Button>
    </form>
  );
}
