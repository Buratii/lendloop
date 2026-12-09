# LendLoop assignment scope

This inventory normalizes the assignment supplied by the candidate in this chat. The assignment is the source of obligations; later design choices must not be presented as employer requirements.

## Required stack and branding

- Next.js App Router, TypeScript, Clerk authentication, Convex data and backend logic, and n8n automation.
- n8n may be self-hosted through Docker or use n8n Cloud.
- The fictional company is LendLoop. Provide a short tagline.

## Public experience

- Read-only available tools fetched from Convex, showing name and category only, without owner details.
- A “Sign in to lend or borrow” button connected to Clerk.

## Authenticated experience

- Signed-in users can list tools with name, category, condition, and a short description.
- Signed-in users can request date ranges, approve or decline requests on their tools, and record a loan return.
- Show all tools with availability and category filtering.
- Provide My listings, My requests, and Incoming requests views with a minimal layout.

## Roles

- A user can create, edit, and delete only their listings and act only on requests involving their lending or borrowing.
- An admin can remove any listing, view all loans, and mark a lender as Trusted Lender.
- Enforce role-based authorization inside Convex functions, not only in the interface.

## Automation and security

- A request creation or status change causes Convex to call an n8n webhook.
- n8n notifies the relevant user, using only necessary fields. Email, Slack, Discord, or logged mock notifications are accepted.
- A daily n8n workflow fetches overdue loans from a Convex HTTP endpoint, sends each borrower a reminder, and writes the result to Convex.
- Secure both integration directions, including payload signing and receiver-side signature verification.
- Keep secrets in environment variables and n8n credentials, never source or exported workflow JSON.
- Make write-backs idempotent so retries do not duplicate records or reminders.
- Handle failures with retries and an error workflow or equivalent. Failed runs must remain visible.

## Bonus included by the candidate

- Show recent automation activity on each loan, such as the timestamp of the latest reminder.

## Deliverables and evaluation

- GitHub repository with source and exported n8n workflow JSON.
- README with local setup, n8n setup, environment variables, architecture, security, and data-minimization decisions.
- Short production-change note.
- Evaluation covers code clarity, security, UX, integration reliability, documentation, and reasoning.
- LLM-assisted development is explicitly allowed. The next interview includes a solution and architecture walkthrough.

Photos, chat, maps, payments, and ratings are not requested, including as optional features. No deadline or working-hour budget has been fixed.
