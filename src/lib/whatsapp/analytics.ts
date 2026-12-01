import { ensureSeeded, sqlOne } from "@/lib/db";

export async function getWhatsAppAnalytics(accountId: string) {
  await ensureSeeded();

  const conv = await sqlOne<{
    total: number;
    open_count: number;
    pending_count: number;
    assigned_count: number;
    resolved_count: number;
    unread_total: number;
  }>(
    `select
       count(*)::int as total,
       count(*) filter (where coalesce(inbox_status, status) in ('open','bot'))::int as open_count,
       count(*) filter (where coalesce(inbox_status, status)='pending')::int as pending_count,
       count(*) filter (where coalesce(inbox_status, status) in ('assigned','human'))::int as assigned_count,
       count(*) filter (where coalesce(inbox_status, status) in ('resolved','closed'))::int as resolved_count,
       coalesce(sum(unread_count),0)::int as unread_total
     from conversations where account_id=$1`,
    [accountId],
  );

  const msgs = await sqlOne<{
    sent: number;
    delivered: number;
    read: number;
    failed: number;
    demo_simulated: number;
    inbound: number;
    outbound: number;
  }>(
    `select
       count(*) filter (where direction='outbound' and delivery_status='sent')::int as sent,
       count(*) filter (where delivery_status='delivered')::int as delivered,
       count(*) filter (where delivery_status='read')::int as read,
       count(*) filter (where delivery_status='failed')::int as failed,
       count(*) filter (where delivery_status='demo_simulated')::int as demo_simulated,
       count(*) filter (where direction='inbound')::int as inbound,
       count(*) filter (where direction='outbound')::int as outbound
     from conversation_messages where account_id=$1`,
    [accountId],
  );

  const leadTiming = await sqlOne<{
    avg_response_hours: number | null;
    followups_done: number;
    followups_due: number;
  }>(
    `select
       (
         select avg(extract(epoch from (la.created_at - l.created_at))/3600.0)
         from leads l
         join lead_activities la on la.lead_id=l.id and la.account_id=l.account_id
         where l.account_id=$1 and la.activity_type in ('contact','call','whatsapp','outbound')
       ) as avg_response_hours,
       (
         select count(*)::int from leads
         where account_id=$1 and follow_up_at is not null and follow_up_at < now()
           and status not in ('converted','lost')
       ) as followups_due,
       (
         select count(*)::int from lead_activities
         where account_id=$1 and activity_type='follow_up'
           and created_at > now() - interval '30 days'
       ) as followups_done`,
    [accountId],
  );

  const visits = await sqlOne<{
    scheduled: number;
    completed: number;
    converted_after: number;
  }>(
    `select
       count(*) filter (where status='scheduled')::int as scheduled,
       count(*) filter (where status='completed')::int as completed,
       (
         select count(*)::int from visits v
         join leads l on l.id=v.lead_id and l.account_id=v.account_id
         where v.account_id=$1 and v.status='completed' and l.status='converted'
       ) as converted_after
     from visits where account_id=$1`,
    [accountId],
  );

  const campaigns = await sqlOne<{
    whatsapp_campaigns: number;
    sent: number;
    failed: number;
    skipped: number;
  }>(
    `select
       count(*)::int as whatsapp_campaigns,
       coalesce(sum(sent_count),0)::int as sent,
       coalesce(sum(failed_count),0)::int as failed,
       (
         select count(*)::int from campaign_audience ca
         join marketing_campaigns mc on mc.id=ca.campaign_id
         where mc.account_id=$1 and mc.channel='whatsapp' and ca.status='skipped'
       ) as skipped
     from marketing_campaigns
     where account_id=$1 and channel='whatsapp'`,
    [accountId],
  );

  const account = await sqlOne<{ is_demo: boolean }>(
    `select is_demo from accounts where id=$1`,
    [accountId],
  );

  const followupRate =
    (leadTiming?.followups_done || 0) + (leadTiming?.followups_due || 0) > 0
      ? Math.round(
          ((leadTiming?.followups_done || 0) /
            ((leadTiming?.followups_done || 0) + (leadTiming?.followups_due || 0))) *
            100,
        )
      : null;

  const visitConversion =
    (visits?.completed || 0) > 0
      ? Math.round(((visits?.converted_after || 0) / (visits?.completed || 1)) * 100)
      : null;

  return {
    mode: account?.is_demo ? "demo" : "live",
    metrics_note: account?.is_demo
      ? "Demo metrics include simulated WhatsApp activity; demo_simulated is never counted as delivered."
      : "Live metrics reflect Cloud API delivery statuses only.",
    conversations: conv || {
      total: 0,
      open_count: 0,
      pending_count: 0,
      assigned_count: 0,
      resolved_count: 0,
      unread_total: 0,
    },
    messages: {
      ...(msgs || {
        sent: 0,
        delivered: 0,
        read: 0,
        failed: 0,
        demo_simulated: 0,
        inbound: 0,
        outbound: 0,
      }),
      // Explicit separation — never treat demo as delivered
      delivered_live_only: msgs?.delivered || 0,
      demo_not_delivered: msgs?.demo_simulated || 0,
    },
    lead_response_time_hours:
      leadTiming?.avg_response_hours != null
        ? Math.round(Number(leadTiming.avg_response_hours) * 10) / 10
        : null,
    follow_up_completion_rate_pct: followupRate,
    site_visit_conversion_pct: visitConversion,
    visits: visits || { scheduled: 0, completed: 0, converted_after: 0 },
    campaigns: campaigns || {
      whatsapp_campaigns: 0,
      sent: 0,
      failed: 0,
      skipped: 0,
    },
  };
}
