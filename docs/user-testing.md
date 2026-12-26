# User testing

A script for testing the platform with people who have never used it, and the form for their feedback (T29, #40).

**Who takes part.** The issue asks for a session with WE LEAD. The team has no contact with WE LEAD for the rest of the project, so the team decided to test with other people instead: three to five who did not work on it. At least one should prefer Greek, one should use their own phone, and one should have done office work with lists or Excel, for the manager part. This cannot replace WE LEAD's own approval, which is still needed before the site goes live ([hand-off note](soul-handoff.md)).

## Before the session

- [ ] The demo is online, `deploy/check.sh` says `ok` everywhere, and the demo data is there ([deployment guide](deployment.md)).
- [ ] One manager and one reporter account for the testers, made for this session.
- [ ] The number, date and code of a Viva test card, on paper. **Nobody uses a real card.**
- [ ] An invented name and an address at `example.com` for each tester. No real personal data goes into the demo.
- [ ] The test inbox is open on the team's computer, to show the tester "their" e-mail.
- [ ] A computer and a phone.

One person leads and one writes. A session takes about 40 minutes.

## What to say at the start

> Thank you for helping. We are testing the site, not you. If something is hard, that is our mistake and exactly what we want to know. Please say aloud what you are thinking. We will not help you at first, because we want to see where the site is not clear. Use this invented name and this test card. No money moves. You can stop at any time. We write down what happens, without your name.

## Tasks

Read each task aloud and give no hints. After two minutes without progress, help and write "with help".

**As a donor**, on a phone if possible

| | Task | It works if the tester |
|---|---|---|
| D1 | "You want to give WE LEAD 15 euros, once." | pays and reaches the thank-you page |
| D2 | "How do you know that it worked?" | names the thank-you page and the e-mail |
| D3 | "You start another donation, but on the payment page you change your mind." | gets back and understands that nothing was charged |
| D4 | "You want to give 5 euros every month." | chooses monthly before paying |
| D5 | "You want to stop that monthly donation." The leader shows the e-mail. | finds the link and stops it |
| D6 | "You would rather use your bank. Where do you send the money?" | finds the IBAN |
| D7 | "What does WE LEAD do with your e-mail address?" | finds the privacy notice |

**As a manager**, on a computer, with the manager account

| | Task | It works if the tester |
|---|---|---|
| M1 | "Did the donation of 15 euros arrive?" | finds it and reads its status |
| M2 | "You need all monthly donations in a file for Excel." | filters, then exports |
| M3 | "Eva Rossi does not want the newsletter any more." | removes the right person |
| M4 | "Change the first impact number to 4 in 5, in English." | saves it and sees it on the donation page |
| M5 | "How much was donated last month?" | reads it on the reports page |

**As a reporter**, with the reporter account

| | Task | It works if the tester |
|---|---|---|
| R1 | "Is the share of monthly donations large or small?" | answers from the chart |
| R2 | "Find the name of the largest donor." | understands that this account cannot see donors |

## Questions at the end

1. From 1 (very hard) to 5 (very easy), how easy was it to donate?
2. Would you enter your real card on this site? Why, or why not?
3. What was confusing or annoying?
4. What did you expect to find and did not?
5. Greek speakers: was anything written in a way nobody would say?

## Feedback form

Copy this for each tester. No names.

```
Tester:            T1
Date:
Device, browser:
Language:

Task | Done? (yes / with help / no) | What happened, in the tester's words
D1   |
D2   |
...

Easy to donate (1 to 5):
Would use a real card:
Confusing:
Missing:
Greek:
```

## After the sessions

1. Put every problem in one table below, with the number of testers who had it.
2. Give each one a priority:
   - **High:** somebody could not donate, lost money or data, or saw something they must not see. Fix it before the presentation.
   - **Medium:** somebody needed help. Fix it if there is time.
   - **Low:** a wish or a detail. Write it down for later.
3. Open an issue for each high and medium problem and link it under #41.

## Results

No session has been held yet.

| Problem | Testers | Priority | Issue |
|---|---|---|---|
