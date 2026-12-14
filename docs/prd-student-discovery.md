# PRD: student discovery and sign-up

Status: draft. Open questions need an answer from the product owner before the redesign.

## Problem
Students lose interest after the first screens. They land, see a sign-in form, and have no sense of what is on. Sign-up asks for little, so profiles are thin.

## Success metrics
{{placeholder: no analytics baseline exists yet. Pick sign-up completion rate, first-week registrations per student, and 30-day return rate, and measure them before changing anything.}}

## Users and stories
- A student browsing before signing up can see real upcoming events and what registering involves. Accepted when the event list loads without an account.
- A new student finishes sign-up with department, year and optional contact details, and sees them on My profile. Accepted when the details persist and only the student, their college admins and platform admins can read them.
- A student can choose light, dark or device theme, and it applies on every role's screens.

## v1 scope
Light default and brighter palette (shipped), richer sign-up and private details (shipped). Redesign of Explore, event detail and profile: next.

## Not in v1
Recommendations, social feed changes, Android parity for the new sign-up fields.

## Data model
`profile_details` (migration 35), `profiles.department_id`, `profiles.year_of_study`.

## Edge cases
Student whose college is not listed: department hidden, details still saved. Details cleared: row kept with empty values. Account deletion: details removed.

## Open questions
1. Which two or three screens bore students most?
2. Should the staff look keep teal, or share the student violet and pink?
3. Which competitor screens set the bar (GradPartners comparison is pending access)?
