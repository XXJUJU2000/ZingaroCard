# ZingaroCard • standalone edition

Adapted from published commit 74a825515fc6b9bf4e2667570621c1399ecc51c2. This version runs on Node.js 24 with built-in modules only. It replaces the ChatGPT access gate with Supabase authentication for live use. The source download route is removed. No Python, npm install or Cloudflare account is required.

## Local demo

Install Node.js 24 LTS from https://nodejs.org/ and unzip the folder. Open Command Prompt in the directory containing package.json. Run npm run dev and open http://127.0.0.1:3000. Stop with Ctrl+C. The demo starts without a login. Records and files are cleared when the server stops. Use sample data only. Never expose this demo over the internet.

Run npm test to build and run the nine automated checks. The Supabase tests use simulated responses.

## Real records on your own computer

1. Use your existing Supabase project if it already has the fn_cards tables and fieldnote storage bucket. Do not repeat setup on an existing installation. For a fresh project run the contents of supabase/setup.sql once in the Supabase SQL Editor. Check for a successful result. Keep the original bucket name.
2. Disable public signups in Supabase Authentication. Create or confirm your login under Authentication → Users. Every authenticated account can use its own workspace. Accounts do not share cards.
3. In Windows Command Prompt run copy .env.example .env and then notepad .env. Enter your project URL without a trailing slash and the sb_publishable_ key from the project Connect panel. Leave APP_ORIGIN as given locally. These values are sent to the browser. Never use a service role key, secret key or database password. Keep .env out of Git.
4. Run npm run build and then npm start. Open http://127.0.0.1:3000 and sign in. Rebuild after editing files. Use the same Supabase project and account to access existing Supabase records. The old ChatGPT preview database, uploaded files and account sessions are not included or migrated.

## Render hosting

Push this standalone folder to a private GitHub repo with package.json at the root. On https://dashboard.render.com choose New → Web Service and connect the repo. Select Node, build command npm run build, start command npm start. Set NODE_VERSION to 24.24.0. Add SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY as above. Set APP_ORIGIN to the exact public HTTPS origin such as https://your-service.onrender.com. If Render assigns the hostname after creation, update APP_ORIGIN and redeploy once assigned. Use the actual custom domain instead if you switch. Render provides PORT. Use / as the health check path. A wrong origin may cause rejected writes or a failed port check.

The login page and setup SQL are reachable publicly. Access to records depends on Supabase Auth and row-level policies. For an additional private gate use a hosting access control service. Before entering customer information, test saving a sample card, attaching a file, signing, reloading and isolation with a second account. Configure database and attachment backups separately. No self-hosted production deployment or migration is included.

## Job sheet and password recovery update

See [docs/UPDATE.md](docs/UPDATE.md) for the PDF template fields, print layout, and the Supabase redirect setting needed for Forgot password. No database migration is required.
