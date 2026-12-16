# December 2026 update

The default job sheet follows the supplied January 2026 Zingaro template. New sheets contain client and project names, region, store and contact details, vehicle registration, start/end kilometres, unitary quantities and descriptions, all ten checkpoint answers with comments, an attached execution picture, and team/manager signatures. Print / Save PDF uses an A4 layout with the supplied logo and company details. Long descriptions and comments can flow onto additional pages.

The team signature is saved with the draft. The manager's sign-off locks the sheet including both signatures. New revisions clear signatures and picture selection, retaining previous signed records. The checklist records whether images were posted to WhatsApp. The app does not send WhatsApp messages.

Untouched original starter templates switch to this default automatically. Customised templates remain available. Choose Card template → Use Zingaro job sheet to apply the new default to future cards. Existing cards retain their original template and stored data. No database schema migration is required.

## Password recovery configuration

In the existing Supabase project, open Authentication → URL Configuration.

- Set Site URL to https://zingarocard.onrender.com.
- Add https://zingarocard.onrender.com/?recovery=1 to Redirect URLs.
- Retain the default recovery email template, using its ConfirmationURL link. If you customised it to return a token hash or a different route, restore that default for this flow.

After deployment, select Forgot password on ZingaroCard and enter the existing account email. Follow the email link, set a new password and sign in. The application keeps the existing user ID and records. The reset request shows a neutral response whether an account exists or not. Password requirements configured in Supabase remain authoritative. Supabase email delivery configuration and rate limits still apply.

This update does not change your password automatically. The original invalid-credentials error could not be verified without a successful authentication attempt. Recovery enables the account owner to set a new password privately.

## Deploying the updated source

Replace the existing ZingaroCard folder in the repository with this updated folder. Keep any deployment-specific configuration you added. The original build and start commands are unchanged. In Render, Root Directory remains ZingaroCard, Build Command remains npm run build, and Start Command remains npm start. Keep the existing Supabase environment variables.

Reference documentation

https://supabase.com/docs/guides/auth/passwords
https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail

## Verification

All 13 automated backend checks pass. DOM checks exercised default selection, form editing, save/reopen, checklist and team-signature persistence, reset email requests, recovery token parsing, password confirmation, password updates and expired-link handling using simulated Supabase responses. A sample A4 print was rendered and visually inspected. A full Chromium browser test was unavailable in this execution environment. Real Supabase password recovery and Render deployment still require live verification.

## Team comments and job media — 16 December 2026

Team comments / work completed now appears directly below the unitary descriptions in the editor and printed job sheet. Existing saved comments use the new position automatically. The optional selected execution picture remains on the PDF; the attachment gallery is excluded from printing.

Open **Job media** in the navigation. Search by job reference, store, customer, address, project or team and optionally set the inclusive **Job date From / To** range. Select **View files** on a result to preview and download its attachments. Results are paginated across the full account archive. Each download gets a filename containing the job reference, store name and unique attachment ID. New uploads use that naming format in their saved metadata too. Existing uploads and signed snapshots remain intact.

Upload the six photos and video in the job sheet's **Photos, videos & documents** section before signing. Supported formats and the existing 50 MB per-file limit are unchanged. Downloads remain available after signing. No database migration or new environment settings are required.

## Bulk job creation — 16 December 2026

Open **Bulk jobs** and download the CSV template. Open it in Excel or Google Sheets, keep the headings, add one job per row, and save as CSV UTF-8. Format the job date column as Text and use `YYYY-MM-DD`. Client and date are required, together with any required fields in the current card template. The import supports up to 200 job rows, a 2 MB file and three unitary lines per job.

Upload the CSV and review the preview. Invalid dates, missing required values, unknown headings, invalid quantities and identical rows are flagged before creation. Select **Create draft job cards** to import. Each row receives its own job reference. Open created cards from the results or find them under **Job cards**. Download the import report to keep a list of references. Attach media and collect signatures on the individual cards.

If a request is interrupted, retry on the same page or upload the original unchanged CSV. The import uses account-specific deterministic IDs and insert-ignore requests, so retries preserve existing cards, including signed cards. Changing the spreadsheet creates a new import and can create new cards; it is not an update mechanism for existing jobs. The server validates each chunk before inserting it, and results are recorded as chunks finish. No database migration or environment change is needed.

## Enter bulk jobs directly on the website

**Bulk jobs → Enter jobs here** is now the default. Fill in a job row, choose **Add job row** for another blank job, or **Duplicate row** to reuse details and then change the store/work. Expand **Contact, extra units, comments and other details** for the remaining fields. Select **Review jobs**, fix highlighted errors, and then **Create draft job cards**.

Entries and batch progress are kept in this browser tab's session storage, separately for each signed-in account, so refreshing can restore them. Keep the tab open if the browser reports that it cannot save a draft copy. Once creation starts, the entries lock and retries retain the same batch identity. After completion, **Start a new batch** opens a fresh form. CSV upload remains available under the optional **Upload CSV** tab.
