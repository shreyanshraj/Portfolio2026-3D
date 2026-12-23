---
project: pantry
slug: food-bank-app
published: true
role: Sole developer
status: Preparing App Store and Google Play release
summary: A mobile app for a food bank in Tempe, Arizona. QR check-in cut each check-in from about 20 seconds to under 3.
---

## Problem and constraints

The client is a food bank based in Tempe, Arizona. Before the app, drives ran on paper sign-in sheets
and manual eligibility tracking, and checking a student in took about 20 seconds by hand. Planned
for about 500 students a week across 4 campuses and up to 10 check-ins at once, that becomes a
queue.

Every semester, staff need to:

- decide how often each student can collect food, based on their need
- keep track of who registered, who showed up and who didn't
- reach students quickly when a drive is announced, changed or canceled
- coordinate volunteers without double-booking anyone
- do all of this without exposing who uses the food bank

The app has four roles. **Students** sign up with their university email, take a short eligibility survey,
register for drives, and check in with a QR pass, or ask for a DoorDash delivery instead.
**Volunteers** sign up for shifts. **Staff** run each drive, from publishing it to scanning people
in at the door. **Admins** edit the survey's scoring rules, schedule semesters and manage roles.

Two constraints shaped most of the design: it had to run at zero cost, inside Firebase's free tier,
and it had to protect students' privacy, because using a food bank can feel sensitive.

## Architecture

It's one React Native app (Expo, TypeScript) serving students, volunteers and staff, with a separate set of screens for each role. Firebase handles the backend: Authentication restricted to university emails, Firestore, Cloud Functions, Storage and push notifications.

The main design decision was to let the app read from Firestore directly but write only through Cloud Functions. Direct reads give every screen live updates. Routing writes through the server keeps the rules, such as registration windows, semester allowances and duplicate checks, in one place where a modified client can't bypass them. The tradeoff is that each write takes an extra trip through a function. The only exception is a few harmless profile fields.

Check-in shows how this works in practice. A student can hold only one registration per drive, and each registration holds a single-use token, which appears as the student's QR code. When staff scan it, one Firestore transaction verifies and clears the token, marks the student checked in, updates the counters and writes an audit log. If two staff members scan the same code at once, only one check-in goes through.

Roles are enforced in the app's navigation, in Firestore security rules and inside each Cloud Function, so hiding a button is never the only protection.

## Decisions and trade-offs

### React Native over two native apps

I was the only developer, so one TypeScript codebase for iOS and Android was the realistic choice.

The cost was keeping dependencies up to date. Expo Go on my iPhone updated to SDK 57 while the
project was still on SDK 54, so I couldn't test on my own phone. Upgrading meant bumping 25
packages, and it stalled on `react-native-windows`, a package I didn't need that pinned an older
React Native version. Removing it got the upgrade through, and the app is now on SDK 58. The lesson
was to keep dependencies lean and upgrade more often.

### QR codes for check-in

Check-in speed mattered most, because a slow check-in becomes a queue at a busy drive. I went
straight to QR: students already have their phones, and staff only need a camera.

I didn't formally compare alternatives, but QR still looks right to me. Searching by name means
typing and picking between similar names. An ID card scan or NFC tells you who the student is, but
not which registration they're using. A QR code carries that, and it works only once.

Each pass is single-use. The token check and the write that invalidates it happen in one
transaction, so the same pass can't be scanned twice, even when two staff phones scan it at the
same moment. The token is compared in constant time, and the function only returns the student's
name after the token checks out, so a staff account can't use it to look up names.

### Survey scoring the client never sees

Students see the survey's questions, but never its scoring rules, which stay on the server. Only
the server scores a student's answers and sets their allowance for the semester, so a modified
client can't give itself more visits.

### Built to cost nothing to run

All periodic work, including 24-hour drive reminders, post-drive recaps and starting each new
semester, runs in one hourly job, which stays under Cloud Scheduler's free limit. Functions scale to
zero when idle, with a cap on how far they scale, and sending notifications is rate-limited per
user.

### Privacy first

Push notifications hide their content on the lock screen, students can only read their own
records, staff actions go into audit logs, and users can delete all their data from inside the app.

## The hardest part

Single-use passes are easy to get wrong in the other direction. At a busy drive on a flaky
connection, a scan can succeed on the server while the response never reaches the staff phone. The
staff member scans again, the token is already gone, and an honest student gets told their QR code
was already used.

The fix treats a repeat scan by the **same staff member within two minutes** as a retry rather than
a reused pass. Anyone else, or the same person later, still gets "already used". In outline:

```text
when staff scan a pass, in one transaction:
  if the pass has already been used:
    if this staff member checked it in under 2 minutes ago:
      report success again, and change nothing     (the first reply was lost)
    otherwise:
      reject it as already used
  otherwise, if the pass is valid:
    check the student in, and use the pass up
```

The first scan of a drive had a related problem: a cold start, because functions scale to zero. The
scanner screen now sends a warm-up call when it opens, which returns before any database read, so
the cold start happens before the first student reaches the front of the line.

Both paths are covered by Jest tests, including retries inside and outside the window, a different
staff member, a bad token and a scan before the drive has started.

I found this while testing the app.

## Results

- Check-in time: about 20 seconds down to under 3
- Planned for about 500 students a week across 4 campuses
- Handles up to 10 check-ins at once
- Backend deployed to production on Firebase, with Jest tests for the Cloud Functions' business
  logic

## What I'd do next

The backend is in production. What's left before launch is final hardening and the App Store and
Google Play release, for iPhone and Android.

With more time, I'd build a report for staff on each drive, covering attendance and no-shows,
with CSV export.
