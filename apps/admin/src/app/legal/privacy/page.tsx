import type { Metadata } from "next";
import Link from "next/link";

import { LegalPage } from "@/components/legal-page";
import { env } from "@/lib/env";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `What ${SITE_NAME} collects, why, who sees it, and the choices you have.`,
  robots: { index: true, follow: true },
};

export default function PrivacyPage() {
  const email = env().SUPPORT_EMAIL;
  return (
    <LegalPage title="Privacy Policy">
      <p>
        This policy explains what {SITE_NAME} (&quot;we&quot;, &quot;us&quot;) collects when you use our apps and
        website, why we collect it, who we share it with, and the choices you have. It applies to customers,
        restaurant partners and couriers in the United States.
      </p>

      <h2 id="collect">What we collect</h2>
      <h3>Information you give us</h3>
      <ul>
        <li>
          <strong>Account details:</strong> your email address and a password. We store only a secure hash of the
          password.
        </li>
        <li>
          <strong>Delivery details:</strong> the addresses you save, apartment or suite, gate codes and drop-off
          instructions.
        </li>
        <li>
          <strong>Orders:</strong> what you order, from where, when, and the amounts charged.
        </li>
        <li>
          <strong>Restaurant partners:</strong> the business name, address, phone number and menu you give us.
        </li>
        <li>
          <strong>Messages to us:</strong> what you write when you contact support.
        </li>
      </ul>
      <h3>Information collected as you use the service</h3>
      <ul>
        <li>
          <strong>Precise location:</strong> only if you allow it on your device, to show restaurants that deliver
          to you and to set your delivery address. Couriers share their location while they are delivering an
          order, so the customer and restaurant can follow it. You can turn location off at any time in your
          device&apos;s settings.
        </li>
        <li>
          <strong>Device information:</strong> the type of device, operating system, app version, and a token
          used to send you order notifications.
        </li>
        <li>
          <strong>Security logs:</strong> sign-in times and network addresses, used to keep accounts safe.
        </li>
      </ul>
      <h3>Payments</h3>
      <p>
        Card payments are handled by our payment processor, Stripe. Your full card number goes to Stripe, not to
        us; we receive only details such as the card brand, last four digits and whether a payment succeeded.
      </p>

      <h2 id="use">How we use it</h2>
      <ul>
        <li>To create and secure your account, including sign-in codes and two-step verification.</li>
        <li>To show restaurants near you, take your order, deliver it, and send you updates about it.</li>
        <li>To process payments and refunds, and to keep the records that tax and payment laws require.</li>
        <li>To review restaurants before they go live, and to help partners run their business with us.</li>
        <li>To answer support requests, prevent fraud and abuse, and fix problems with the service.</li>
      </ul>
      <p>We do not use your information for targeted advertising, and we do not sell or rent it.</p>

      <h2 id="share">Who we share it with</h2>
      <ul>
        <li>
          <strong>The restaurant</strong> you order from sees your order and the name on it.
        </li>
        <li>
          <strong>The courier</strong> delivering your order sees the pickup place, your delivery address and
          instructions while the delivery is active, and loses access when it ends.
        </li>
        <li>
          <strong>Service providers</strong> that work for us under contract: hosting and database (Supabase),
          payments (Stripe), maps and address search (Google), and notifications (Firebase). They may use your
          information only to provide their service to us.
        </li>
        <li>
          <strong>Authorities</strong>, when the law requires it, or to protect someone&apos;s safety or our
          rights.
        </li>
        <li>
          <strong>A buyer</strong> of our business, if one occurs, under this policy&apos;s protections.
        </li>
      </ul>

      <h2 id="choices">Your rights and choices</h2>
      <p>
        Depending on the state you live in (for example California, Colorado, Connecticut, Virginia, Texas and
        others with privacy laws), you may have the right to know what personal information we hold about you,
        to get a copy of it, to correct it, and to have it deleted. We give these rights to every user, wherever
        they live.
      </p>
      <ul>
        <li>
          <strong>Delete your account</strong> in the app (Account → Delete account) or on the{" "}
          <Link href="/account/delete">delete your account</Link> page.
        </li>
        <li>
          <strong>Ask for a copy or a correction</strong> by writing to <a href={`mailto:${email}`}>{email}</a>. We
          answer within 45 days and may need to confirm it is really you.
        </li>
        <li>
          <strong>Location and notifications</strong> can be turned off at any time in your device&apos;s
          settings.
        </li>
      </ul>
      <p>
        We do not sell personal information and do not share it for cross-context behavioral advertising, so
        there is nothing to opt out of. We honor Global Privacy Control signals all the same. We will not treat
        you differently for using any of these rights.
      </p>

      <h2 id="keep">How long we keep it</h2>
      <p>
        We keep your account information while your account is open. When you delete your account, we remove
        your sign-in, profile, saved addresses and devices. We keep past orders for as long as tax and payment
        laws require, without your name or full address. Courier location history is deleted after 30 days.
      </p>

      <h2 id="security">Security</h2>
      <p>
        We protect your information with encryption in transit, access controls that let each person see only
        what their role needs, and two-step verification for our staff. No system is perfectly secure; if a
        breach affects you, we will tell you as the law requires.
      </p>

      <h2 id="children">Children</h2>
      <p>
        Our service is for adults. You must be 18 or older to create an account, and we do not knowingly collect
        information from children under 13. If you believe a child has given us information, write to us and we
        will delete it.
      </p>

      <h2 id="changes">Changes to this policy</h2>
      <p>
        If we change this policy, we will update the date at the top. If a change is significant, we will tell
        you in the app or by email before it takes effect.
      </p>

      <h2 id="contact">Contact us</h2>
      <p>
        Questions about privacy? Write to <a href={`mailto:${email}`}>{email}</a>.
      </p>
    </LegalPage>
  );
}
