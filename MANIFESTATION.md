# MANIFESTATION

## WHAT WE ARE BUILDING

- A mobile-first dating website for adults in India who want to meet someone nearby and plan a date this week.
- Help people overcome hesitation about starting a conversation through system-initiated introductions, while encouraging attention to a small number of connections.
- Introductions based on mutual dating preferences, neighborhood, overlapping availability, and comfortable spending.
- Start in one neighborhood, initially targeting working singles aged roughly 22–32; membership is restricted to adults aged 18+.

## CORE CONCEPT

- **Initial discovery:** Periodically, the system randomly selects two people from a mutually eligible, compatible pool and offers them an introduction. The initial MVP does not use a swipe feed.
- **Mutual agreement:** Each person privately accepts or passes. A conversation opens only when both accept; system recommendations encourage conversation without bypassing consent.
- **Limited active conversations:** Each person can chat with only a limited number of people at a time. Five or ten are possible limits, not final decisions. This is a cap on simultaneous active conversations, not a lifetime limit; ending a conversation frees a slot for another connection.
- **Stable basic features:** Account creation, profiles, location selection, photo uploads, and private chat remain the foundation as discovery changes.
- **Feedback-driven discovery:** The introduction algorithm is an MVP experiment. User feedback may lead to swipe features, expressions of interest, improved recommendations, or a combination of user choices and system-selected introductions.

## PRODUCT DECISIONS STILL OPEN

- The exact selection and compatibility-ranking rules.
- How often introductions happen; every 8 or 24 hours are possibilities.
- The initial number of simultaneous active conversations allowed per person.
- Whether future subscriptions offer higher conversation limits. Subscription plans and limits are not committed MVP features.

## FEATURES

- **Sign-in and onboarding:** Account creation, date of birth, and adult eligibility confirmation.
- **Dating profiles:** Photos, display name, age, bio, interests, and relationship intention.
- **Preferences:** Preferred age range, genders, neighborhood, and acceptable travel area.
- **Availability and budget:** Upcoming time windows and a comfortable per-person date budget.
- **Local introductions:** Periodic system-selected introductions to compatible nearby people, considering overlapping schedules and a suggested date plan.
- **Mutual interest:** Accept or pass privately; connect only when both people express interest.
- **Private chat:** Text conversations between mutually interested users, subject to each person's active-conversation limit.
- **Date planning:** Propose, change, confirm, or cancel a public venue and meeting time; both users approve changes.
- **Private feedback:** Indicate whether the date happened and whether there is interest in another date.
- **Account controls:** Edit profiles, pause discovery, end conversations or unmatch to free capacity, and request account deletion.
- **Report and block:** Report profiles or messages and stop further contact with blocked users.
- **Admin tools:** Manage introductions, review reports, remove content, and suspend accounts.

## BUILD REQUIREMENTS

- Build the MVP within one day, with the following day reserved for publishing and testing.
- Create mobile-first screens for onboarding, profiles, introductions, matches, chat, date planning, and account settings.
- Use managed authentication, a database, and photo storage to reduce setup work.
- Store profiles, preferences, availability, interest decisions, matches, messages, date plans, and reports.
- Apply matching rules in both directions; exclude self, blocked, suspended, and ineligible accounts.
- Enforce each participant's active-conversation limit on the server before opening a new conversation.
- Keep discovery logic, introduction frequency, and conversation limits adjustable independently of accounts, profiles, and chat so MVP feedback can guide changes.
- Support manual admin matching for the initial release.
- Restrict private conversations and date details to their participants; restrict moderation tools to authorized admins.
- Use neighborhood-level location and display date times in Indian Standard Time.
- Set up hosting, environment configuration, and an admin account for launch.
