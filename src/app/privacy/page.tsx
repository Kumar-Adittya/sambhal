import type { Metadata } from "next";
import Link from "next/link";
import { CONTACT_EMAIL } from "@/components/marketing/site-config";

export const metadata: Metadata = {
  title: "Privacy policy · Sambhaal",
  description:
    "How Sambhaal collects, uses, stores, and protects personal and customer data.",
  alternates: { canonical: "/privacy" },
};

const LAST_UPDATED = "5 December 2026";

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-12">
      <Link href="/" className="text-sm text-[var(--primary)]">
        ← Sambhaal
      </Link>
      <h1 className="mt-4 font-display text-3xl">Privacy policy</h1>
      <p className="mt-2 text-sm text-[var(--muted-foreground)]">
        Last updated: {LAST_UPDATED}
      </p>

      <div className="mt-8 space-y-8 text-sm leading-relaxed text-[var(--muted-foreground)]">
        <section className="space-y-3">
          <h2 className="font-display text-lg text-[var(--foreground)]">1. Who we are</h2>
          <p>
            Sambhaal (“we”, “us”, or “our”) provides multi-tenant software for property dealers and
            agencies, including CRM, listings, messaging, reporting, and billing features (the
            “Service”). This policy explains how we handle personal data when you visit our website,
            create an account, or use the Service.
          </p>
          <p>
            For privacy questions, contact us at{" "}
            <a className="text-[var(--primary)] underline-offset-2 hover:underline" href={`mailto:${CONTACT_EMAIL}`}>
              {CONTACT_EMAIL}
            </a>
            .
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-lg text-[var(--foreground)]">2. Scope</h2>
          <p>
            This policy covers data we process as a service provider for customer accounts
            (tenants) and as a business when you interact with Sambhaal directly (for example,
            marketing site visits, demos, and billing contacts).
          </p>
          <p>
            When a dealer or agency uploads or manages customer/lead data in Sambhaal, that
            organization is typically the data controller for that content. Sambhaal processes it
            on their behalf to provide the Service, subject to our agreement with them and
            applicable law.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-lg text-[var(--foreground)]">3. Information we collect</h2>
          <p>Depending on how you use Sambhaal, we may collect:</p>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <span className="text-[var(--foreground)]">Account and profile data</span> — name,
              email, phone, role, agency/dealer details, and login credentials (passwords are
              stored hashed).
            </li>
            <li>
              <span className="text-[var(--foreground)]">Customer / CRM data</span> — leads,
              contacts, notes, listing interest, communication history, and related records you or
              your team enter into the Service.
            </li>
            <li>
              <span className="text-[var(--foreground)]">Billing and subscription data</span> —
              plan, invoices, wallet top-ups, order and payment identifiers. Payment card details
              are collected and processed by Razorpay; Sambhaal does not store full card numbers.
            </li>
            <li>
              <span className="text-[var(--foreground)]">Messaging and communications data</span> —
              campaign content, templates, delivery status, consent/opt-out signals, and
              provider message identifiers needed to send and report on SMS, email, or WhatsApp.
            </li>
            <li>
              <span className="text-[var(--foreground)]">Usage and technical data</span> — IP
              address, device/browser type, pages viewed, approximate location derived from IP,
              logs, and diagnostics used for security and reliability.
            </li>
            <li>
              <span className="text-[var(--foreground)]">Support and correspondence</span> —
              messages you send to us and related account context needed to help you.
            </li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-lg text-[var(--foreground)]">4. How we use information</h2>
          <p>We use personal data to:</p>
          <ul className="list-disc space-y-2 pl-5">
            <li>Provide, operate, secure, and improve the Service</li>
            <li>Authenticate users and manage multi-tenant access (data is scoped by account)</li>
            <li>Process subscriptions, wallets, invoices, and payment confirmations</li>
            <li>Send transactional messages and, where configured, marketing or CRM campaigns</li>
            <li>Detect abuse, prevent fraud, and comply with legal obligations</li>
            <li>Respond to support requests and communicate product or account updates</li>
            <li>Analyze aggregated or de-identified usage to improve product quality</li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-lg text-[var(--foreground)]">5. Legal bases</h2>
          <p>
            Where required by applicable law, we process data based on one or more of: performance
            of a contract; legitimate interests in operating a secure SaaS product; consent (for
            example, certain marketing or optional cookies); and legal compliance.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-lg text-[var(--foreground)]">6. How we share information</h2>
          <p>
            We do not sell personal data. We may share data with:
          </p>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <span className="text-[var(--foreground)]">Service providers / processors</span> —
              hosting, databases, email/SMS/WhatsApp delivery providers, analytics (if enabled),
              and payment processing via Razorpay, only as needed to run the Service.
            </li>
            <li>
              <span className="text-[var(--foreground)]">Your organization</span> — account
              administrators and authorized users within your tenant can access data for that
              account according to their roles.
            </li>
            <li>
              <span className="text-[var(--foreground)]">Legal and safety</span> — when required by
              law, regulation, legal process, or to protect rights, safety, and integrity of
              Sambhaal, our users, or the public.
            </li>
            <li>
              <span className="text-[var(--foreground)]">Business transfers</span> — in connection
              with a merger, acquisition, financing, or sale of assets, subject to appropriate
              confidentiality protections.
            </li>
          </ul>
          <p>
            Platform (super admin) access is limited to authorized Sambhaal operators for support,
            security, and system administration.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-lg text-[var(--foreground)]">7. Multi-tenant isolation &amp; demos</h2>
          <p>
            Customer data is logically isolated by account. Users only see data for accounts they
            are authorized to access. Demo accounts contain sample data, are clearly labeled as
            demo, and should not be used to store real personal information you are not permitted
            to process.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-lg text-[var(--foreground)]">8. Cookies and similar technologies</h2>
          <p>
            We use cookies and similar technologies that are necessary for authentication,
            session security, and core product function. Where we use optional analytics or
            marketing cookies, we will do so in line with applicable consent requirements. You can
            control cookies through your browser settings; disabling necessary cookies may break
            sign-in or other features.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-lg text-[var(--foreground)]">9. Retention</h2>
          <p>
            We retain account, CRM, messaging, and billing records for as long as needed to provide
            the Service, meet legal/accounting requirements, resolve disputes, and enforce
            agreements. When an account is closed, we delete or anonymize personal data within a
            reasonable period, except where retention is required by law or for legitimate
            security and audit purposes. Operational secrets and credentials are stored encrypted
            server-side and retained only as needed for the Service.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-lg text-[var(--foreground)]">10. Security</h2>
          <p>
            We use administrative, technical, and organizational measures appropriate to the nature
            of the Service, including access controls, encryption in transit, hashed passwords, and
            server-side protection of secrets. No method of transmission or storage is completely
            secure; we continuously improve our safeguards and expect customers to protect their
            login credentials and use role-based access responsibly.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-lg text-[var(--foreground)]">11. International transfers</h2>
          <p>
            Sambhaal and its processors may process data in India and other countries where our
            infrastructure or vendors operate. Where required, we use appropriate safeguards for
            cross-border transfers.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-lg text-[var(--foreground)]">12. Your rights</h2>
          <p>
            Depending on your location and role, you may have rights to access, correct, update,
            delete, or export personal data; object to or restrict certain processing; withdraw
            consent; and lodge a complaint with a supervisory authority.
          </p>
          <p>
            Account users should first contact their agency/dealer administrator for CRM or lead
            data held in a tenant account. For Sambhaal account, billing, or website-related
            requests, email{" "}
            <a className="text-[var(--primary)] underline-offset-2 hover:underline" href={`mailto:${CONTACT_EMAIL}`}>
              {CONTACT_EMAIL}
            </a>
            . We may need to verify your identity before fulfilling a request.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-lg text-[var(--foreground)]">13. Children’s privacy</h2>
          <p>
            The Service is directed to businesses and professionals. We do not knowingly collect
            personal data from children under 16. If you believe a child has provided personal
            data to us, contact us and we will take appropriate steps to delete it.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-lg text-[var(--foreground)]">14. Customer responsibilities</h2>
          <p>
            Customers are responsible for providing appropriate notices and obtaining any consents
            required to upload personal data into Sambhaal and to send communications (including
            WhatsApp, SMS, and email) to end customers, in accordance with applicable laws and
            channel policies.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-lg text-[var(--foreground)]">15. Changes to this policy</h2>
          <p>
            We may update this privacy policy from time to time. The “Last updated” date at the top
            will change when we do. Material changes may also be communicated through the Service
            or by email where appropriate. Continued use of the Service after an update constitutes
            acceptance of the revised policy, except where additional consent is required by law.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-lg text-[var(--foreground)]">16. Contact</h2>
          <p>
            Privacy requests and questions:{" "}
            <a className="text-[var(--primary)] underline-offset-2 hover:underline" href={`mailto:${CONTACT_EMAIL}`}>
              {CONTACT_EMAIL}
            </a>
          </p>
        </section>
      </div>
    </div>
  );
}
