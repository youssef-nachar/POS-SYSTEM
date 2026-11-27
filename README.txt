ShopPOS - Vercel project
1) Upload this folder to GitHub (or drag it into Vercel) and Import it. Framework: Other. No build command.
2) After deploy, add your Vercel domain to:
   - Firebase Console > Authentication > Settings > Authorized domains
   - Google Cloud > Credentials > API key > HTTP referrers (if restricted)
3) firebase/ is NOT deployed (outside public/). Paste firebase/database.rules.json into
   Firebase Console > Realtime Database > Rules > Publish.
4) App Check / reCAPTCHA are NOT used any more. Keep App Check Enforcement OFF in Firebase Console.
