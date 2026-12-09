/**
 * AEGIS-FLOW / RescueNet Authentication Configuration & Production Setup Checklist
 * ==============================================================================
 *
 * 1. Environment Variables (.env / .env.local):
 *    - NEXT_PUBLIC_SUPABASE_URL="https://<your-project-ref>.supabase.co"
 *    - NEXT_PUBLIC_SUPABASE_ANON_KEY="<your-publishable-or-anon-key>"
 *    - SUPABASE_SERVICE_ROLE_KEY="<server-only-service-role-key>" (optional, never NEXT_PUBLIC_)
 *
 * 2. Enable Real SMS OTP (Mobile Number Login):
 *    - Open Supabase Dashboard -> Authentication -> Providers -> Phone
 *    - Toggle "Enable Phone provider" ON
 *    - Paste your Twilio Account SID, Twilio Auth Token, and Twilio Messaging Service SID
 *      (or MessageBird / Vonage / Textlocal credentials)
 *
 * 3. Enable Real Email OTP (6-Digit Email Verification Code):
 *    - Open Supabase Dashboard -> Authentication -> Providers -> Email (enable OTP)
 *    - Update the Magic Link / OTP email template to display {{ .Token }} for 6-digit codes
 *    - Under Project Settings -> Authentication -> SMTP Settings, configure custom SMTP
 *      (e.g., Resend, SendGrid, Postmark, or AWS SES) to remove the 2-emails/hour dev limit.
 *
 * 4. Smart Fallback Behavior:
 *    - When FORCE_LOCAL_OTP_SIMULATION is false (default), every "Send OTP" click calls
 *      real `supabase.auth.signInWithOtp(...)` first.
 *    - If Supabase returns an unconfigured SMS/SMTP provider error (e.g. "Unsupported phone provider"),
 *      AEGIS-FLOW automatically switches that session into Local OTP Simulation Mode,
 *      generates a random 6-digit OTP server-side, displays it in a toast banner, and requires
 *      the user to enter that exact generated code.
 */
export const FORCE_LOCAL_OTP_SIMULATION = false;
export const OTP_EXPIRY_SECONDS = 300;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;
