# Newsletter: from opt-in to mailing list

Donors can tick *"Keep me updated about WE LEAD's news and programs."* on the donation form. The platform does not send newsletters and is not connected to a newsletter service. A manager exports the list as a CSV file and imports it into the newsletter service (#9, #38).

## Before each newsletter

1. **Export.** Log in to the admin area as a manager, open **Opt-ins** and choose **Export CSV**. The file `opt-ins-<date>.csv` is downloaded. It always has the full list, also when you have searched on the page.
2. **Import** the whole file into the newsletter service, as an update of the existing list:
   - match people by `email`, so nobody is added twice;
   - map `fullName` to the name field and `optInAt` to a date field;
   - **do not reactivate people who have unsubscribed.** The setting has a different name in each service. Check it before the first import.
3. **Delete** the file, also from the downloads folder and the bin. It holds personal data.

Every export holds the full list, so there is no need to pick out the new people.

## The file

| Column | Example | Meaning |
|---|---|---|
| `fullName` | `Maria Papadopoulou` | As typed by the donor |
| `email` | `maria@example.com` | One row per address |
| `optInAt` | `2026-11-03T08:00:00.000Z` | When consent was given, in UTC |

- The newest consent comes first.
- Only people who have paid at least once are listed.
- The file is in UTF-8, so Greek names are kept, also in Excel.
- A name or address that starts with `=`, `+`, `-` or `@` gets an apostrophe in front, so that a spreadsheet does not run it as a formula. This is rare. Remove the apostrophe before importing.

## When somebody unsubscribes

The newsletter service stops its own e-mails, but the platform is not told. The person stays in the next export, and only the import setting in step 2 keeps them off the list. Record it in the platform too: open **Opt-ins**, search for the person and choose **Remove**. They leave the list and every later export, and come back only if they tick the box again.

It also works the other way round. If somebody asks WE LEAD by e-mail to leave, choose **Remove** and unsubscribe them in the newsletter service as well, because **Remove** does not reach that service.

If WE LEAD changes to another newsletter service, import the list of unsubscribed people there first, and the opt-ins after that.
