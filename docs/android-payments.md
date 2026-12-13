# Veylora Android payment readiness

The project is a hosted web app, not an Android APK. Keep the hosted HTTPS app and its server-side payment functions running after packaging. Do not copy private payment credentials into an APK.

## Packaging requirements

- A Trusted Web Activity (for example PWABuilder) uses the browser and is preferable to an embedded WebView for the existing PayPal web checkout.
- A WebView wrapper must support PayPal's external-browser checkout, return navigation, cookies and the authenticated Veylora session. Opening an external browser alone does not transfer the WebView's login. This needs implementation and device testing in the native wrapper, outside this project.
- Do not assume the JavaScript PayPal checkout supports every embedded browser. Use PayPal's supported native/external-browser integration if the wrapper cannot complete the hosted flow.
- For Google Play distribution, digital Pro features generally require Google Play Billing unless an applicable alternative-billing program or policy exception applies. The current PayPal checkout is not a Google Play Billing integration.
- The relinked PayPal connection reports a live environment. Merchant readiness and an actual buyer payment still require verification; no real charge was made during these checks.

## Required release checks

1. Complete a sandbox purchase on a real Android device; verify Pro unlocks after the app resumes and refreshes.
2. Cancel checkout and verify no access is granted.
3. Interrupt the network after approval, reopen Pro and use **Check payment status** without starting another payment.
4. Test sign-in, external-browser return and payments after process termination.
5. Check portrait, landscape, small phones, tablets, keyboard visibility, text scaling and safe areas.
6. Verify the store billing policy for the distribution method and country.

Web viewport tests do not establish APK compatibility or certify a completed payment.