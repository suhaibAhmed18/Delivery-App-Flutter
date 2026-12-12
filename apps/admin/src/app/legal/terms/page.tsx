import type { Metadata } from "next";
import Link from "next/link";

import { LegalPage } from "@/components/legal-page";
import { env } from "@/lib/env";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: `The terms for using ${SITE_NAME} as a customer or restaurant partner.`,
  robots: { index: true, follow: true },
};

export default function TermsPage() {
  const email = env().SUPPORT_EMAIL;
  return (
    <LegalPage title="Terms of Service">
      <p>
        These terms are an agreement between you and {SITE_NAME} (&quot;we&quot;, &quot;us&quot;) for using our
        apps and website (the &quot;service&quot;). By creating an account or placing an order, you agree to them.
        Our <Link href="/legal/privacy">Privacy Policy</Link> explains how we handle your information.
      </p>

      <h2 id="eligibility">Who can use the service</h2>
      <p>
        You must be at least 18 years old and live in the United States. You are responsible for your account:
        keep your password private, and tell us right away if you think someone else has used it.
      </p>

      <h2 id="orders">Ordering</h2>
      <ul>
        <li>
          Restaurants set their own menus and prices. Before you pay, we show every charge: the items, delivery
          fee, service fee, any small-order fee, and sales tax. No new fee is added after you confirm.
        </li>
        <li>
          When you place an order, we place a hold on your card for the total. The card is charged only when the
          restaurant accepts the order. If the restaurant declines it or doesn&apos;t answer in time, the hold is
          released and you are not charged.
        </li>
        <li>Delivery times are estimates. Traffic, weather and busy kitchens can make an order late.</li>
        <li>
          Some items may contain allergens. If you have an allergy, check with the restaurant before ordering.
        </li>
      </ul>

      <h2 id="cancel">Cancellations and refunds</h2>
      <ul>
        <li>You can cancel an order at no cost until the restaurant accepts it.</li>
        <li>
          If an order is cancelled after it was accepted, or arrives with missing or wrong items, contact us. Approved
          refunds go back to your original payment method, unless you choose otherwise.
        </li>
      </ul>

      <h2 id="partners">Restaurant partners</h2>
      <ul>
        <li>
          To list a restaurant, you must be authorized to act for the business and give us accurate details about
          it. We review every restaurant before it goes live and may decline an application.
        </li>
        <li>
          Opening your restaurant panel requires a one-time activation fee, shown in full before you pay. If we
          decline your application, we refund the activation fee in full. Once your restaurant is activated, the
          fee is not refundable.
        </li>
        <li>
          You are responsible for your menu, prices, allergen information and food safety, and for following the
          health, licensing and tax rules that apply to your business. Commission on orders is set out in your
          partner agreement.
        </li>
        <li>We may pause a restaurant that breaks these terms or puts customers at risk.</li>
      </ul>

      <h2 id="conduct">Using the service fairly</h2>
      <p>Don&apos;t misuse the service. In particular, don&apos;t:</p>
      <ul>
        <li>break the law, or harass, threaten or harm couriers, restaurant staff or other people;</li>
        <li>place fake orders, abuse refunds or promotions, or pay with a card you aren&apos;t allowed to use;</li>
        <li>try to get into accounts or systems that aren&apos;t yours, or disrupt the service;</li>
        <li>copy or scrape the service, or use it to build a competing product.</li>
      </ul>
      <p>We may suspend or close accounts that break these rules.</p>

      <h2 id="content">Our content and yours</h2>
      <p>
        The service and its design belong to us and our licensors. Restaurant partners keep ownership of their
        menus and photos and give us permission to show them in the service.
      </p>

      <h2 id="disclaimer">Disclaimers</h2>
      <p>
        We work to keep the service running and accurate, but it is provided &quot;as is&quot;. Restaurants prepare
        the food and are responsible for it. To the extent the law allows, we disclaim implied warranties such as
        merchantability and fitness for a particular purpose.
      </p>

      <h2 id="liability">Limits on liability</h2>
      <p>
        To the extent the law allows, we are not liable for indirect or consequential losses, and our total
        liability for any claim is limited to the greater of the amount you paid us for the order in question or
        $100. Nothing in these terms limits liability that cannot be limited by law.
      </p>

      <h2 id="disputes">Disputes</h2>
      <p>
        If something goes wrong, contact us first at <a href={`mailto:${email}`}>{email}</a>; most problems can be
        solved quickly. These terms are governed by the laws of the state in which our company is organized,
        without regard to its conflict-of-laws rules, and by the federal laws of the United States.
      </p>

      <h2 id="changes">Changes to these terms</h2>
      <p>
        We may update these terms. We will change the date at the top, and tell you in the app or by email before a
        significant change takes effect. If you keep using the service after that, the new terms apply.
      </p>

      <h2 id="contact">Contact us</h2>
      <p>
        Questions about these terms? Write to <a href={`mailto:${email}`}>{email}</a>.
      </p>
    </LegalPage>
  );
}
