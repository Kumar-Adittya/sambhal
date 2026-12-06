export type VoiceCampaignMode = "agent_assisted" | "automated" | "ivr";

export type VoiceCampaignStatus =
  | "DRAFT"
  | "READY"
  | "SCHEDULED"
  | "QUEUED"
  | "RUNNING"
  | "PAUSED"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED";

export type VoiceCallStatus =
  | "PENDING"
  | "QUEUED"
  | "INITIATED"
  | "RINGING"
  | "ANSWERED"
  | "BUSY"
  | "NO_ANSWER"
  | "FAILED"
  | "COMPLETED"
  | "CANCELLED";

export type VoiceRecipientStatus =
  | VoiceCallStatus
  | "CLAIMED"
  | "SKIPPED"
  | "EXCLUDED";

export type VoiceDisposition =
  | "interested"
  | "not_interested"
  | "callback"
  | "wrong_number"
  | "converted"
  | "no_answer"
  | "busy"
  | "voicemail"
  | "other";

export type VoiceProviderId =
  | "mock"
  | "exotel"
  | "knowlarity"
  | "myoperator"
  | "ozonetel";

export type VoiceProviderFeatures = {
  click_to_call: boolean;
  outbound_auto: boolean;
  ivr: boolean;
  recording: boolean;
  tts: boolean;
  dtmf: boolean;
  transfer: boolean;
};

export type VoiceProviderMode = "mock" | "sandbox" | "live";

export type NormalizedCallEvent = {
  providerCallId: string;
  providerEventId?: string;
  status: VoiceCallStatus;
  durationSeconds?: number;
  connectedSeconds?: number;
  recordingUrl?: string;
  rawType: string;
  occurredAt?: string;
};
