interface Bucket {
  timestamps: number[];
  lastSentAt: number;
}

const g = globalThis as unknown as {
  __otpPhoneBuckets?: Map<string, Bucket>;
  __otpIpBuckets?: Map<string, Bucket>;
};

function getPhoneBuckets(): Map<string, Bucket> {
  if (!g.__otpPhoneBuckets) g.__otpPhoneBuckets = new Map();
  return g.__otpPhoneBuckets;
}

function getIpBuckets(): Map<string, Bucket> {
  if (!g.__otpIpBuckets) g.__otpIpBuckets = new Map();
  return g.__otpIpBuckets;
}

const WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const COOLDOWN_MS = 60 * 1000; // 60 seconds
const MAX_PER_PHONE = 3;
const MAX_PER_IP = 10;

export function checkAndConsumeOtpRateLimit(
  phone: string,
  ip: string
): { allowed: true } | { allowed: false; retryAfterSec: number; reason: string } {
  const now = Date.now();
  const phoneMap = getPhoneBuckets();
  const ipMap = getIpBuckets();

  const pBucket = phoneMap.get(phone) ?? { timestamps: [], lastSentAt: 0 };
  pBucket.timestamps = pBucket.timestamps.filter((t) => now - t < WINDOW_MS);

  if (pBucket.lastSentAt > 0 && now - pBucket.lastSentAt < COOLDOWN_MS) {
    const wait = Math.ceil((COOLDOWN_MS - (now - pBucket.lastSentAt)) / 1000);
    return {
      allowed: false,
      retryAfterSec: wait,
      reason: `Please wait ${wait}s before requesting another OTP.`,
    };
  }

  if (pBucket.timestamps.length >= MAX_PER_PHONE) {
    const oldest = pBucket.timestamps[0];
    const wait = Math.ceil((WINDOW_MS - (now - oldest)) / 1000);
    return {
      allowed: false,
      retryAfterSec: wait,
      reason: `Too many OTP requests for this number. Try again in ${Math.ceil(wait / 60)}m.`,
    };
  }

  const iBucket = ipMap.get(ip) ?? { timestamps: [], lastSentAt: 0 };
  iBucket.timestamps = iBucket.timestamps.filter((t) => now - t < WINDOW_MS);
  if (iBucket.timestamps.length >= MAX_PER_IP) {
    return {
      allowed: false,
      retryAfterSec: 120,
      reason: "Too many OTP requests from this network. Please wait before retrying.",
    };
  }

  pBucket.timestamps.push(now);
  pBucket.lastSentAt = now;
  phoneMap.set(phone, pBucket);

  iBucket.timestamps.push(now);
  iBucket.lastSentAt = now;
  ipMap.set(ip, iBucket);

  return { allowed: true };
}
