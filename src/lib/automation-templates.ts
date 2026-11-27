export type AutomationCategory =
  | "leads"
  | "whatsapp"
  | "visits"
  | "callbacks"
  | "quotations"
  | "inventory"
  | "campaigns"
  | "scoring"
  | "conversion";

export type AutomationRuleTemplate = {
  key: string;
  name: string;
  category: AutomationCategory;
  trigger_key: string;
  wait_hours: number;
  max_attempts: number;
  template_name: string;
  channel: "whatsapp" | "email" | "internal";
  description: string;
  when_it_runs: string;
  what_it_does: string;
  stop_on: string[];
  sample_message: string;
  explanation_steps: string[];
};

export const AUTOMATION_CATEGORIES: { id: AutomationCategory; label: string }[] = [
  { id: "leads", label: "Leads & CRM" },
  { id: "whatsapp", label: "WhatsApp inbox" },
  { id: "visits", label: "Site visits" },
  { id: "callbacks", label: "Callbacks" },
  { id: "quotations", label: "Quotations" },
  { id: "inventory", label: "Inventory" },
  { id: "campaigns", label: "Campaigns & QR" },
  { id: "scoring", label: "Lead scoring" },
  { id: "conversion", label: "Conversion & win-back" },
];

/** Standard automation rules covering Sambhal dealer workflows */
export const STANDARD_AUTOMATION_TEMPLATES: AutomationRuleTemplate[] = [
  {
    key: "lead_welcome_qualify",
    name: "Welcome & qualify new lead",
    category: "leads",
    trigger_key: "lead_created",
    wait_hours: 0,
    max_attempts: 1,
    template_name: "welcome_qualify",
    channel: "whatsapp",
    description: "Greets a new enquiry and asks budget, locality, and BHK preference.",
    when_it_runs: "Immediately when a lead is created from website, WhatsApp, QR, or campaign.",
    what_it_does: "Sends a WhatsApp welcome with 2–3 qualification questions and tags the lead as contacted.",
    stop_on: ["converted", "opted_out", "human_takeover"],
    sample_message:
      "Hi {{name}}, thanks for contacting {{dealer}}. Looking to buy or rent, and which locality & budget should I match?",
    explanation_steps: [
      "Lead created in CRM",
      "Welcome template queued on WhatsApp",
      "Qualification questions sent",
      "Lead status set to contacted",
    ],
  },
  {
    key: "enquiry_no_reply_day1",
    name: "No-reply follow-up (24h)",
    category: "leads",
    trigger_key: "enquiry_no_reply",
    wait_hours: 24,
    max_attempts: 3,
    template_name: "followup_day1",
    channel: "whatsapp",
    description: "Nudges leads who never replied after the first message.",
    when_it_runs: "24 hours after first outreach if the lead has not replied.",
    what_it_does: "Sends a short follow-up with 1 matching property suggestion.",
    stop_on: ["converted", "opted_out", "human_takeover", "replied"],
    sample_message:
      "Hi {{name}}, just checking in — I shortlisted a few options in {{locality}}. Want me to share them?",
    explanation_steps: [
      "Checked last inbound WhatsApp message age",
      "Confirmed no reply for 24h",
      "Selected follow-up template",
      "Queued WhatsApp nudge",
    ],
  },
  {
    key: "hot_lead_dealer_alert",
    name: "Hot lead dealer alert",
    category: "scoring",
    trigger_key: "lead_score_hot",
    wait_hours: 0,
    max_attempts: 1,
    template_name: "dealer_hot_lead_alert",
    channel: "internal",
    description: "Notifies the dealer when a lead becomes Hot.",
    when_it_runs: "When lead score label flips to hot.",
    what_it_does: "Creates an internal alert and optional WhatsApp ping to the dealer number.",
    stop_on: ["converted", "lost"],
    sample_message: "🔥 Hot lead: {{name}} · {{mobile}} · score {{score}}. Call or WhatsApp now.",
    explanation_steps: [
      "Lead score recalculated",
      "Score label became hot",
      "Dealer alert created",
      "Optional dealer WhatsApp ping queued",
    ],
  },
  {
    key: "whatsapp_auto_ack",
    name: "WhatsApp auto-acknowledgement",
    category: "whatsapp",
    trigger_key: "whatsapp_inbound",
    wait_hours: 0,
    max_attempts: 1,
    template_name: "wa_auto_ack",
    channel: "whatsapp",
    description: "Instant ack when a buyer messages outside business hours or while bot is on.",
    when_it_runs: "On every inbound WhatsApp message when auto-replies are enabled.",
    what_it_does: "Sends a short acknowledgement and keeps the thread open for qualification.",
    stop_on: ["human_takeover", "opted_out"],
    sample_message:
      "Got your message! A specialist from {{dealer}} will respond shortly. Meanwhile share locality & budget.",
    explanation_steps: [
      "Inbound WhatsApp message received",
      "Checked auto-reply + human-handover pause",
      "Ack template sent",
      "Conversation kept in inbox",
    ],
  },
  {
    key: "human_handover_resume",
    name: "Resume bot after human handover",
    category: "whatsapp",
    trigger_key: "human_handover_expired",
    wait_hours: 1,
    max_attempts: 1,
    template_name: "bot_resume_notice",
    channel: "whatsapp",
    description: "Resumes automated replies after the human handover pause window.",
    when_it_runs: "When human_handover_pause_minutes elapses with no dealer reply.",
    what_it_does: "Re-enables bot replies and optionally notifies the buyer.",
    stop_on: ["human_takeover", "converted"],
    sample_message:
      "Thanks for waiting — I can continue helping with properties. Still looking in {{locality}}?",
    explanation_steps: [
      "Human handover pause timer expired",
      "No dealer reply detected",
      "Bot automation re-enabled",
      "Optional resume message sent",
    ],
  },
  {
    key: "visit_reminder_2h",
    name: "Site visit reminder (2 hours before)",
    category: "visits",
    trigger_key: "visit_upcoming",
    wait_hours: 2,
    max_attempts: 1,
    template_name: "visit_reminder",
    channel: "whatsapp",
    description: "Reminds the buyer before a scheduled site visit.",
    when_it_runs: "2 hours before visit.scheduled_at while status is scheduled.",
    what_it_does: "Sends time, property, and map / address details on WhatsApp.",
    stop_on: ["visit_cancelled", "opted_out"],
    sample_message:
      "Reminder: site visit today at {{time}} for {{property}}. Share live location if you need directions.",
    explanation_steps: [
      "Found visit in next 2 hours",
      "Loaded property + customer phone",
      "Sent visit reminder template",
      "Logged execution against visit",
    ],
  },
  {
    key: "visit_day_before",
    name: "Site visit day-before confirm",
    category: "visits",
    trigger_key: "visit_day_before",
    wait_hours: 24,
    max_attempts: 1,
    template_name: "visit_confirm_tomorrow",
    channel: "whatsapp",
    description: "Asks the buyer to confirm tomorrow’s site visit.",
    when_it_runs: "About 24 hours before a scheduled visit.",
    what_it_does: "Sends a confirm / reschedule prompt.",
    stop_on: ["visit_cancelled", "opted_out", "visit_completed"],
    sample_message:
      "Confirming your visit tomorrow for {{property}} at {{time}}. Reply YES to confirm or suggest another slot.",
    explanation_steps: [
      "Visit scheduled for tomorrow detected",
      "Confirmation template prepared",
      "WhatsApp confirm prompt sent",
      "Awaiting YES / reschedule reply",
    ],
  },
  {
    key: "visit_completed_nurture",
    name: "Post site-visit nurture",
    category: "visits",
    trigger_key: "visit_completed_no_decision",
    wait_hours: 72,
    max_attempts: 3,
    template_name: "visit_followup",
    channel: "whatsapp",
    description: "Follows up after a completed visit if no decision was logged.",
    when_it_runs: "72 hours after visit status becomes completed without conversion.",
    what_it_does: "Asks for feedback and offers quotation / alternate options.",
    stop_on: ["converted", "quotation_sent", "opted_out", "human_takeover"],
    sample_message:
      "Hope the visit to {{property}} went well. Should I prepare a quotation or show a similar option?",
    explanation_steps: [
      "Visit marked completed",
      "No conversion / quotation within 72h",
      "Nurture template selected",
      "WhatsApp follow-up sent",
    ],
  },
  {
    key: "callback_due_reminder",
    name: "Callback due reminder",
    category: "callbacks",
    trigger_key: "callback_pending",
    wait_hours: 0,
    max_attempts: 2,
    template_name: "callback_due",
    channel: "internal",
    description: "Alerts the dealer when a promised callback window is due.",
    when_it_runs: "When callback preferred_at is within ±30 minutes and status is pending.",
    what_it_does: "Creates a dealer task/alert and optional buyer WhatsApp ping.",
    stop_on: ["callback_done", "opted_out"],
    sample_message: "Callback due now for {{name}} ({{phone}}). Preferred slot: {{preferred_at}}.",
    explanation_steps: [
      "Pending callback window matched",
      "Dealer reminder raised",
      "Optional buyer ping queued",
      "Callback left pending until marked done",
    ],
  },
  {
    key: "callback_missed_buyer_nudge",
    name: "Missed callback buyer nudge",
    category: "callbacks",
    trigger_key: "callback_missed",
    wait_hours: 2,
    max_attempts: 1,
    template_name: "callback_missed_buyer",
    channel: "whatsapp",
    description: "Apologises and rebooks if the dealer missed the callback slot.",
    when_it_runs: "2 hours after preferred_at if callback is still pending.",
    what_it_does: "Sends a polite reschedule message to the buyer.",
    stop_on: ["callback_done", "opted_out"],
    sample_message:
      "Sorry we missed you earlier. Share a convenient time today and I’ll call you back.",
    explanation_steps: [
      "Callback slot passed without completion",
      "Marked as missed for reporting",
      "Buyer reschedule WhatsApp sent",
      "Dealer task kept open",
    ],
  },
  {
    key: "quotation_sent_ack",
    name: "Quotation sent acknowledgement",
    category: "quotations",
    trigger_key: "quotation_sent",
    wait_hours: 0,
    max_attempts: 1,
    template_name: "quotation_sent_ack",
    channel: "whatsapp",
    description: "Confirms a quotation was shared and offers visit / questions help.",
    when_it_runs: "When quotation status becomes sent.",
    what_it_does: "Sends summary total + validity and asks for next step.",
    stop_on: ["accepted", "rejected", "opted_out"],
    sample_message:
      "Shared quotation {{quotation_number}} for {{property}}. Total {{total}}. Valid till {{validity}}. Any questions?",
    explanation_steps: [
      "Quotation marked sent",
      "Pulled totals + validity",
      "Ack WhatsApp message queued",
      "Lead status may move to quotation_sent",
    ],
  },
  {
    key: "quotation_no_reply",
    name: "Quotation silence nudge",
    category: "quotations",
    trigger_key: "quotation_no_reply",
    wait_hours: 48,
    max_attempts: 2,
    template_name: "quotation_nudge",
    channel: "whatsapp",
    description: "Follows up if the buyer stays silent after receiving a quotation.",
    when_it_runs: "48 hours after quotation_sent with no reply / accept / reject.",
    what_it_does: "Sends a soft nudge and offers a call or revised offer.",
    stop_on: ["accepted", "rejected", "replied", "opted_out", "human_takeover"],
    sample_message:
      "Just following up on quotation {{quotation_number}}. Happy to revise terms or schedule another visit.",
    explanation_steps: [
      "Quotation still unanswered after 48h",
      "Checked stop conditions",
      "Nudge template selected",
      "WhatsApp follow-up sent",
    ],
  },
  {
    key: "quotation_expiry_warning",
    name: "Quotation expiry warning",
    category: "quotations",
    trigger_key: "quotation_expiring",
    wait_hours: 24,
    max_attempts: 1,
    template_name: "quotation_expiry",
    channel: "whatsapp",
    description: "Warns the buyer one day before quotation validity ends.",
    when_it_runs: "24 hours before validity_date for open quotations.",
    what_it_does: "Reminds validity and invites acceptance or revision request.",
    stop_on: ["accepted", "rejected", "expired", "opted_out"],
    sample_message:
      "Reminder: quotation {{quotation_number}} is valid till {{validity}}. Want me to lock it or revise?",
    explanation_steps: [
      "Found quotation nearing validity date",
      "Confirmed still open",
      "Expiry warning template queued",
      "Logged against quotation",
    ],
  },
  {
    key: "new_listing_match_alert",
    name: "New listing match alert",
    category: "inventory",
    trigger_key: "listing_published",
    wait_hours: 0,
    max_attempts: 1,
    template_name: "listing_match_alert",
    channel: "whatsapp",
    description: "Alerts warm/hot leads when a matching inventory listing goes live.",
    when_it_runs: "When a listing is published/activated.",
    what_it_does: "Matches locality/budget/BHK and notifies interested leads.",
    stop_on: ["opted_out", "converted", "lost"],
    sample_message:
      "New match in {{locality}}: {{title}} · {{bhk}} BHK · {{price}}. Want details or a visit?",
    explanation_steps: [
      "Listing published",
      "Matched against open leads by locality/budget",
      "Prepared listing alert template",
      "WhatsApp alerts queued to matches",
    ],
  },
  {
    key: "brochure_shared_followup",
    name: "Brochure shared follow-up",
    category: "inventory",
    trigger_key: "brochure_shared",
    wait_hours: 24,
    max_attempts: 1,
    template_name: "brochure_followup",
    channel: "whatsapp",
    description: "Follows up a day after a brochure link is shared.",
    when_it_runs: "24 hours after brochure share / download event.",
    what_it_does: "Asks if the buyer wants a visit or quotation.",
    stop_on: ["converted", "visit_scheduled", "opted_out"],
    sample_message:
      "Did the brochure for {{property}} help? I can arrange a visit or send a quotation.",
    explanation_steps: [
      "Brochure share event aged 24h",
      "Lead still open",
      "Follow-up template prepared",
      "WhatsApp message sent",
    ],
  },
  {
    key: "comparison_shared_followup",
    name: "Property comparison follow-up",
    category: "inventory",
    trigger_key: "comparison_shared",
    wait_hours: 24,
    max_attempts: 1,
    template_name: "comparison_followup",
    channel: "whatsapp",
    description: "Helps the buyer decide after a comparison link is shared.",
    when_it_runs: "24 hours after a comparison share token is created/sent.",
    what_it_does: "Asks which option they prefer and offers a visit.",
    stop_on: ["converted", "visit_scheduled", "opted_out"],
    sample_message:
      "Have you compared the options I shared? Tell me your favourite and I’ll set up a visit.",
    explanation_steps: [
      "Comparison link shared",
      "Waited 24h for decision",
      "Preference ask template sent",
      "Ready to book visit on reply",
    ],
  },
  {
    key: "campaign_lead_welcome",
    name: "Campaign / ad lead welcome",
    category: "campaigns",
    trigger_key: "campaign_lead",
    wait_hours: 0,
    max_attempts: 1,
    template_name: "campaign_welcome",
    channel: "whatsapp",
    description: "Special welcome for Facebook/Instagram/Google campaign enquiries.",
    when_it_runs: "When lead source is a campaign and campaign_id is present.",
    what_it_does: "Mentions the offer/campaign and starts qualification.",
    stop_on: ["opted_out", "human_takeover"],
    sample_message:
      "Thanks for responding to our {{campaign}} offer. Share budget & locality — I’ll match inventory today.",
    explanation_steps: [
      "Lead attributed to campaign",
      "Campaign welcome template selected",
      "WhatsApp welcome sent",
      "Lead tagged with campaign_id",
    ],
  },
  {
    key: "qr_lead_welcome",
    name: "QR scan lead welcome",
    category: "campaigns",
    trigger_key: "qr_lead",
    wait_hours: 0,
    max_attempts: 1,
    template_name: "qr_welcome",
    channel: "whatsapp",
    description: "Welcomes leads captured from property QR / site QR scans.",
    when_it_runs: "When lead source is qr.",
    what_it_does: "Acknowledges the scanned property and offers visit slots.",
    stop_on: ["opted_out", "human_takeover"],
    sample_message:
      "Thanks for scanning the QR for {{property}}. Want a site visit this weekend?",
    explanation_steps: [
      "QR scan created lead",
      "Linked listing identified",
      "QR welcome template sent",
      "Visit CTA included",
    ],
  },
  {
    key: "converted_thank_you",
    name: "Converted thank-you",
    category: "conversion",
    trigger_key: "lead_converted",
    wait_hours: 0,
    max_attempts: 1,
    template_name: "converted_thanks",
    channel: "whatsapp",
    description: "Thanks the buyer after conversion and asks for a referral.",
    when_it_runs: "When lead status becomes converted.",
    what_it_does: "Sends thank-you + soft referral ask.",
    stop_on: ["opted_out"],
    sample_message:
      "Congratulations on closing {{property}}! Grateful you chose {{dealer}}. Know anyone else hunting? Happy to help.",
    explanation_steps: [
      "Lead marked converted",
      "Thank-you template prepared",
      "WhatsApp message sent",
      "Referral prompt logged",
    ],
  },
  {
    key: "lost_lead_winback",
    name: "Lost lead win-back (14 days)",
    category: "conversion",
    trigger_key: "lead_lost_winback",
    wait_hours: 336,
    max_attempts: 1,
    template_name: "winback_14d",
    channel: "whatsapp",
    description: "Re-engages lost / not-interested leads after two weeks.",
    when_it_runs: "14 days after status lost or not_interested.",
    what_it_does: "Shares that new inventory arrived and invites a fresh conversation.",
    stop_on: ["converted", "opted_out", "reopened"],
    sample_message:
      "Hi {{name}}, new options just came into {{locality}}. Want a quick refresh of matches?",
    explanation_steps: [
      "Lead aged 14 days in lost/not_interested",
      "Checked opt-out",
      "Win-back template queued",
      "Lead may reopen on reply",
    ],
  },
];

export function getAutomationTemplate(key: string) {
  return STANDARD_AUTOMATION_TEMPLATES.find((t) => t.key === key) || null;
}

export function getAutomationTemplateByTrigger(triggerKey: string) {
  return STANDARD_AUTOMATION_TEMPLATES.find((t) => t.trigger_key === triggerKey) || null;
}

export function explainAutomationExecution(input: {
  templateKey?: string | null;
  triggerKey?: string | null;
  status: string;
  detail?: string | null;
  leadName?: string | null;
  messagePreview?: string | null;
}) {
  const template =
    (input.templateKey && getAutomationTemplate(input.templateKey)) ||
    (input.triggerKey && getAutomationTemplateByTrigger(input.triggerKey)) ||
    null;

  const steps = template?.explanation_steps || [
    "Rule triggered",
    "Conditions evaluated",
    input.status === "success" || input.status === "ok" || input.status === "simulated"
      ? "Action completed"
      : "Action failed or skipped",
  ];

  return {
    title: template?.name || "Automation run",
    summary: template?.what_it_does || input.detail || "Rule executed.",
    when_it_runs: template?.when_it_runs || "On configured trigger.",
    steps,
    channel: template?.channel || "whatsapp",
    sample_message: input.messagePreview || template?.sample_message || null,
    lead_name: input.leadName || null,
    status: input.status,
    detail: input.detail || null,
  };
}
