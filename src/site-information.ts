import { page, escapeHtml } from "./pages";

// The named individual remains the legal operator; public contact uses the Radar support mailbox.
const entries = [
  {
    "path": "/about",
    "title": "About",
    "intro": "Discover games, support independent developers and find your next favorite game.",
    "sections": [
      [
        "What is Browser Game Radar?",
        "<p>Browser Game Radar is an independent game discovery directory for browser, PC, mobile and console games. Browse genres, find released and upcoming games, discover developer announcements and follow links to official game websites or stores.</p>"
      ],
      [
        "Community voting and discovery",
        "<p>Verified members can cast one vote per UTC day across the portal. Where guest voting is enabled, visitors can vote without an account, subject to daily browser and network limits. Public rankings include accepted guest and member votes; annual awards use verified member votes. Game of the Day rotates daily among published, released games, prioritizing games that have not appeared before and then the least recently selected. It is not a voting result. Paid placements are labelled as sponsored, and any complimentary promotions are disclosed. Neither changes votes or awards. Released games may also receive 0–4 randomly assigned platform points per day, starting at zero. These points are not player votes and do not measure popularity. They contribute to public combined ranking scores, but not annual awards.</p>"
      ],
      [
        "For developers",
        "<p>Submit a released game or a project in development for free. Each new listing is reviewed before publication. Verified developers can manage approved listings, submit news for moderation, explore cross-promotion and request optional advertising.</p><p><a class=\"button primary\" href=\"/submit\">Submit your game</a> <a class=\"button secondary\" href=\"/games\">Explore games</a></p>"
      ],
      [
        "Independent games, one directory",
        "<p>Listed games belong to their respective developers; playing a game normally takes you to its own website or store. The portal does not operate third-party games.</p>"
      ]
    ]
  },
  {
    "path": "/contact",
    "title": "Contact",
    "intro": "Get in touch with Browser Game Radar for support, corrections and partnership enquiries.",
    "sections": [
      [
        "General enquiries",
        "<p>Email Browser Game Radar at <a href=\"mailto:support@browsergameradar.com\">support@browsergameradar.com</a>. Include “Browser Game Radar” in your subject line and a short description of your question. Do not send passwords, recovery codes or payment card details.</p><p><a class=\"button primary\" href=\"mailto:support@browsergameradar.com?subject=Browser%20Game%20Radar%20enquiry\">Send an email</a></p>"
      ],
      [
        "Game listings and developer support",
        "<p>For listing corrections, ownership questions or submission decisions, provide the game title, the relevant Browser Game Radar profile URL and the correction or request. New games should be submitted through the <a href=\"/submit\">submission form</a>. For account access, use <a href=\"/forgot-password\">password recovery</a>.</p>"
      ],
      [
        "Report content or an unsafe link",
        "<p>To report misleading, infringing or potentially unlawful content, email <a href=\"mailto:support@browsergameradar.com\">support@browsergameradar.com</a> with the exact listing or news URL, a clear explanation of the issue, any relevant supporting information and a contact address for a reply. Include a good-faith statement that the information you provide is accurate. Please avoid unnecessary personal information. Reports will be considered by the operator; urgent threats should also be reported to the appropriate authorities.</p>"
      ],
      [
        "Privacy, advertising and partnerships",
        "<p>Use the contact address above for data protection requests. For optional paid promotions or developer collaboration, visit <a href=\"/advertise\">Advertise</a> or <a href=\"/cross-promotion\">Cross-Promotion</a>. See our <a href=\"/privacy\">privacy notice</a> for information about handling enquiries.</p>"
      ]
    ]
  },
  {
    "path": "/privacy",
    "title": "Privacy",
    "intro": "Privacy notice for Browser Game Radar. This notice explains the data used to operate the game directory and its community features.",
    "sections": [
      [
        "1. Controller and contact",
        "<p><strong>Aleksandar Levnajic</strong> — operator of Browser Game Radar. The postal address is available in the <a href=\"/impressum\">Impressum</a>.</p><p>Privacy enquiries and requests: <a href=\"mailto:support@browsergameradar.com\">support@browsergameradar.com</a>. Further operator information is in our <a href=\"/impressum\">Impressum</a>.</p>"
      ],
      [
        "2. Website delivery and security",
        "<p>Netlify hosts the website and gateway; Cloudflare Workers and D1 provide the backend and database. These services may process IP addresses, request times, device/browser information, requested URLs, security and diagnostic data to deliver the service and prevent abuse. The application database is configured for the EU D1 jurisdiction. This does not mean every service or log is processed exclusively in the EU. Necessary delivery and security processing is based on legitimate interests in a reliable, secure service (Art. 6(1)(f) GDPR).</p>"
      ],
      [
        "3. Accounts, email and security cookies",
        "<p>Account registration collects an email address, username, optional display name and password. Optional private profile information may include country or region, biography, website and a profile image. If you choose Google sign-in, Google processes your authentication and provides a verified email address, account identifier and display name. We use these to create or connect your Radar account; Google access tokens are not retained. A short-lived sign-in state cookie protects this process. Passwords are stored as salted hashes, not plaintext. Email verification and recovery links and session records are used to authenticate accounts; verification and recovery emails are sent through Resend. The necessary sign-in cookie expires with the browser session or, when remember-me is selected, after up to 30 days. Server sessions expire after 24 hours or up to 30 days. Administrator authentication is separate. Rate limits and security checks protect access. Processing is necessary to provide requested account services (Art. 6(1)(b)) and to prevent abuse (Art. 6(1)(f)).</p>"
      ],
      [
        "4. Listings, news, voting and advertising",
        "<p>Game submissions include developer information, descriptions, links, media and contact details. Contact emails are not shown on public game profiles. Approved listing content, news, game titles, developer names and aggregate voting results can appear publicly. Verified account identifiers and vote dates are retained to enforce daily voting limits. Where guest voting is enabled, a signed short-lived voting cookie and keyed daily browser and network identifiers are used solely to prevent duplicate ballots. The voting application does not store raw IP addresses. These pseudonymous identifiers are separate from optional visitor statistics; expired keys are removed by scheduled or subsequent voting cleanup. The guest ballot history retains only the game and date. Shared networks can reach the guest limit. Following, likes and notifications support account features. Partnership applications share the contact information required to respond with the relevant verified developer. Advertising requests include a billing contact and campaign details, with reviewed campaign dates and optional Stripe Checkout. Stripe processes payment and billing details under its own privacy notice; the portal stores campaign and payment references, status and refund amounts, not card numbers. When a visitor chooses to close a sponsored homepage popup, a local preference hides it for 24 hours; this preference contains no visitor identifier and is not transmitted to the portal. Processing supports requested services (Art. 6(1)(b)) and fair moderation, fraud prevention and directory integrity (Art. 6(1)(f)). Accounting records may be required by law (Art. 6(1)(c)).</p>"
      ],
      [
        "5. Homepage visit counts and optional visitor statistics",
        "<p>The public homepage displays aggregate visit counts. Each qualifying homepage navigation increments the daily total, including repeat visits. Only a UTC date and aggregate count are stored for this feature; no cookie, IP address, browser identifier or fingerprint is stored by this counter. The figures are visits, not unique people. This count is separate from the optional statistics below.</p><p>Optional visitor statistics: with your consent, a random signed browser identifier is used to count one consenting browser per UTC day. The identifier expires daily; daily records are retained for today and yesterday. With consent, official-game link selections are also counted once per browser, per game, per UTC day. Daily outbound counts are retained for 30 UTC dates; deduplication keys for today and yesterday. Older records are removed on subsequent analytics writes. No IP address or fingerprint is stored by these counters. An outbound click is not proof of a game visit or gameplay. Refusing does not affect access or voting. Use the visitor statistics preferences on this Privacy page to withdraw consent.</p><p>Optional statistics rely on consent (Art. 6(1)(a) GDPR and, where applicable, § 25 TDDDG). They are disabled unless the operator enables the feature. When available, use the preference controls on this Privacy page to accept or withdraw; consent withdrawal does not affect the lawfulness of earlier processing. Signed browser identifiers are pseudonymous, not a way to identify unique people. Authentication and security remain independent of optional statistics.</p>"
      ],
      [
        "6. External links, images and service providers",
        "<p>Game links open independent websites with their own privacy notices. Some developer-provided artwork is loaded from external HTTPS image hosts, which can receive ordinary connection data such as an IP address. Netlify, Cloudflare and Resend process service data in their respective roles; correspondence may be handled through the Browser Game Radar email provider. The operator must assess applicable processor agreements and safeguards for transfers outside the EEA, including adequacy decisions or standard contractual clauses where appropriate. Contact us for information on relevant safeguards.</p>"
      ],
      [
        "7. Storage and deletion",
        "<p>Authentication tokens and sessions expire and expired records are cleaned up during relevant account operations. Analytics retention is described above. Account, submission, moderation, correspondence and advertising records may be retained while needed to provide the service, resolve disputes, preserve legitimate ranking and moderation records or comply with legal obligations. Contact us for deletion or retention questions; requests are assessed against applicable rights and obligations.</p>"
      ],
      [
        "8. Your rights",
        "<p>Subject to the conditions of the GDPR, you have rights of access, correction, erasure, restriction, portability and objection, including objection to processing based on legitimate interests. You can withdraw consent at any time and complain to a supervisory authority. Contact <a href=\"mailto:support@browsergameradar.com\">support@browsergameradar.com</a>. The supervisory authority in Schleswig-Holstein is the <a href=\"https://www.datenschutzzentrum.de/\" rel=\"external\">Unabhängiges Landeszentrum für Datenschutz Schleswig-Holstein (ULD)</a>.</p>"
      ],
      [
        "9. Contact enquiries and changes",
        "<p>Enquiries are processed to respond to you and follow up on the issue (Art. 6(1)(b) or (f)). We request only information needed to address your request. This notice should be updated if the service or its data processing changes.</p>"
      ]
    ]
  },
  {
    "path": "/impressum",
    "title": "Impressum",
    "intro": "Legal notice / Anbieterkennzeichnung gemäß § 5 Digitale-Dienste-Gesetz (DDG).",
    "sections": [
      [
        "Anbieter / Operator",
        "<p><strong>Aleksandar Levnajic</strong><br/>Sole proprietor<br/>Horst-Embacher-Allee 3<br/>22850 Norderstedt<br/>Germany</p>"
      ],
      [
        "Kontakt / Contact",
        "<p>Email: <a href=\"mailto:support@browsergameradar.com\">support@browsergameradar.com</a></p><p><a href=\"/contact\">Contact and reporting information</a></p>"
      ],
      [
        "Handelsregister / Commercial register",
        "<p>The individual operator is not entered in the German commercial register.</p>"
      ],
      [
        "Verantwortlich für Inhalte / Responsible for content",
        "<p>Aleksandar Levnajic, address as stated above.</p>"
      ],
      [
        "External websites",
        "<p>Browser Game Radar provides game listings and links to external developers and stores. The respective operators are responsible for their own services. Please report suspected incorrect or unlawful listings through our <a href=\"/contact\">contact page</a>.</p>"
      ]
    ]
  },
  {
    "path": "/terms",
    "title": "Terms",
    "intro": "Terms of use for the Browser Game Radar game directory and community features.",
    "sections": [
      [
        "1. Service and scope",
        "<p>Browser Game Radar is a game discovery and promotion platform operated by the provider identified in the <a href=\"/impressum\">Impressum</a>. Browsing, member registration and ordinary game submissions are free. Optional advertising is agreed separately. The portal is not the operator of independently listed games.</p>"
      ],
      [
        "2. Accounts and fair use",
        "<p>Use accurate information, keep credentials confidential and do not impersonate others. Do not misuse accounts, bypass voting limits, submit spam, manipulate rankings, or interfere with the security or availability of the service. Each verified account can cast one eligible vote per UTC day across the portal. Guest voting, where available, is restricted to one vote per browser and network per UTC day; do not bypass these safeguards.</p>"
      ],
      [
        "3. Game submissions and intellectual property",
        "<p>Game owners, authorized representatives, players and community members may submit games for administrator review. Provide accurate, independently written or authorized descriptions, release status and official links. Non-owners must identify themselves as community submitters and must not imply developer affiliation or authority. A community recommendation does not grant ownership, editing rights or official developer privileges and cannot replace an existing listing. Submit media only if you have permission or another lawful basis to use it; leave optional media blank if unsure. By submitting content you agree that the operator may display it within the directory and related service features only to the extent you are entitled to authorize such use. Third-party trademarks and assets remain the property of their respective rights holders. Rights holders may request correction or removal via our contact page.</p>"
      ],
      [
        "4. Reviews, corrections and moderation",
        "<p>New listings, relevant edits and news may require review. The operator may reject, correct, suspend or remove content or restrict access where reasonably necessary for security, accuracy, legal compliance or violations of these terms, taking applicable notice and review obligations into account. Contact us to ask for a correction or review of a decision. A submission does not guarantee publication or editorial selection.</p>"
      ],
      [
        "5. Rankings and promotions",
        "<p>Organic rankings are based on eligible community voting. Editorial selections and sponsored placements are separate from ranking results. Paid visibility does not purchase votes, rankings or awards. Random daily platform points are a separate display value, not evidence of player activity. No minimum traffic, clicks or commercial outcome is guaranteed.</p>"
      ],
      [
        "6. Optional advertising",
        "<p>The advertised offer is €9 for 30 days, subject to availability, approval and the separately confirmed price, tax, payment and campaign terms. Submitting a request is not an automatic purchase. Approved campaigns have a reserved 30-day period. Where Stripe Checkout is enabled, the displayed €9 total is a one-time charge; a signed payment confirmation is required before promotion begins. No subscription or automatic renewal. Once payment is confirmed, the approved campaign is binding and locked for its reserved 30-day period. We do not offer voluntary cancellations, changes to dates or creative, or refunds for a change of mind, unused campaign days or dissatisfaction with advertising results. This does not exclude mandatory statutory rights, including any applicable consumer withdrawal rights or remedies for non-performance, or corrections of erroneous or unauthorized payments. Contact support in those exceptional circumstances. If a full refund is required and confirmed by Stripe, the campaign is stopped.</p>"
      ],
      [
        "7. External services and liability",
        "<p>Third-party websites, games and stores are governed by their own operators' terms. Listing information can change. Nothing in these terms excludes liability that cannot lawfully be limited or removes statutory consumer rights. Report outdated or unsafe links using the contact page.</p>"
      ],
      [
        "8. Privacy and changes",
        "<p>Read the <a href=\"/privacy\">privacy notice</a> for details about data processing. These terms may be updated to reflect changes to the service or applicable law; changes to existing contractual relationships are subject to applicable notice and consent requirements. Contact us with questions or requests concerning your account.</p>"
      ]
    ]
  }
] as const;
const links = [["/about","About"],["/contact","Contact"],["/submit","Submit Game"],["/privacy","Privacy"],["/impressum","Impressum"],["/terms","Terms"]] as const;
export function hasSiteInformation(path:string){return entries.some(entry=>entry.path===path);}
export function siteInformationPage(path:string){
 const entry=entries.find(item=>item.path===path);
 if(!entry)throw new Error("Missing information page");
 return page(entry.title, '<div class="wrap interior info-page footer-info"><p class="eyebrow">Browser Game Radar</p><h1>'+escapeHtml(entry.title)+'</h1><p class="footer-info-intro">'+escapeHtml(entry.intro)+'</p><nav class="tabs footer-info-tabs" aria-label="Website information">'+links.map(([href,label])=>'<a href="'+href+'"'+(href===path?' aria-current="page"':'')+'>'+label+'</a>').join("")+'</nav><div class="footer-info-sections">'+entry.sections.map(([heading,body])=>'<section class="card info-panel"><h2>'+escapeHtml(heading)+'</h2>'+body+'</section>').join("")+'</div></div>');
}
