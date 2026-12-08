# YUMBI support dashboard

A static dashboard for GitHub Pages. It reads the existing published aggregate feed, with SAST date filters, channel coverage and service thresholds. Its availability and freshness depend on the original feed. The vendor recaps and feed can differ (for example by report window or filters); reconcile those definitions before treating either as the official figure.

## Agent activity

Use agent summary exports from Zoho Desk, Euphoria and LiveChat, scoped to the same support team and local calendar date. Map each source's user ID to one stable agent ID, then join on date and that ID. Fill the CSV template with one row per agent/date. Leave unavailable counts blank, and use 0 only when verified. Use actual agent actions rather than ticket assignments. The site rejects duplicate date/ID pairs. Do not include customer-level records. Loading a new file replaces the previous import.

The browser reads agent data into memory only. Reloading, closing the tab, or pressing Clear removes it from this dashboard. **Never commit a filled agent CSV, vendor credentials or named results to GitHub or deploy them to public Pages.** For shared or automatic agent reporting, use a company-approved authenticated data service and role-based access. A private personal repository does not make its Pages site private.

## Publish

Commit the files in this directory at the root of a new repository. For the code-only site, choose Settings → Pages → Deploy from a branch → main → / (root). Do not change visibility on any existing repository to enable Pages. Ensure public hosting of the code and dashboard shell is acceptable before using a public repo; this does not publish uploaded agent reports. No build, tokens, analytics, or third-party scripts are required.

To test locally, run `python3 -m http.server 8000` in this folder, then open http://localhost:8000.
