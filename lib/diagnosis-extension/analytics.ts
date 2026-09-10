export const EXTENSION_EVENT_TYPES = [
  "extension_cta_clicked",
  "extension_choice_opened",
  "extension_choice_continue",
  "extension_choice_call",
  "extension_choice_dismissed",
  "extension_started",
  "extension_resumed",
  "extension_question_viewed",
  "extension_answer_saved",
  "extension_answer_changed",
  "extension_back",
  "extension_completed",
  "extension_call_requested",
  "extension_proposal_requested",
  "extension_email_sent",
] as const

export type ExtensionEventType = (typeof EXTENSION_EVENT_TYPES)[number]

export function isExtensionEventType(value: unknown): value is ExtensionEventType {
  return typeof value === "string" && EXTENSION_EVENT_TYPES.includes(value as ExtensionEventType)
}
