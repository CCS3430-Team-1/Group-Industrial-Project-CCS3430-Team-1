# Accessibility check of the donation site (T26, #37)

Checked on 26 December 2026 against WCAG 2.2 level AA, on a local copy with test data.

## What was checked

- Every public page: donation form (also with errors, monthly and the bank details open), thank you, failed, cancelled, payment result, stop monthly donation, privacy notice and page not found.
- English and Greek, at 1280, 375 and 320 pixels wide.
- Automatic scan with axe-core 4.14.1.
- By hand: a donation with only the keyboard, the visible focus, page titles and text wrapping.

## Problems found and fixed

| Problem | Fix |
|---|---|
| Error texts under the name and email fields were too light on the yellow card (contrast 4.43, needs 4.5) | Darker red on the card |
| Borders of the fields and amount buttons were hard to see on the yellow card | Dark green borders |
| The focus outline on "Copy IBAN" was yellow on yellow on the failed and cancelled pages | Dark green outline, as on the form |
| Moving through "Other amount" with the Tab key cleared the chosen amount | The amount changes only when the donor types |
| All pages except the privacy notice had the title "Donate" | Each page has its own title |
| After following a link inside the site, the focus stayed at the old place | The focus moves to the heading of the new page |
| "IBAN copied" could be missed by screen readers, because its place on the page was hidden until then | The place is always there |

## Result

The scan finds no problems on any page, in either language, at any of the three widths. No page scrolls sideways.

## Not checked

- With a real screen reader (NVDA or VoiceOver) or on a real phone.
- Viva's payment page, which is not ours.
- The staff site.
- The Greek texts still need a read by WE LEAD.
