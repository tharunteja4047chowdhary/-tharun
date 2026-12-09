/**
 * Central authentication mode configuration for AEGIS-FLOW / RescueNet.
 *
 * Set USE_DEMO_OTP = false once Twilio / Phone Auth is configured in your
 * Supabase Dashboard (Authentication -> Providers -> Phone) to enforce
 * live SMS delivery via Supabase Auth.
 */
export const USE_DEMO_OTP = true;
export const DEMO_TEST_OTP = "123456";
