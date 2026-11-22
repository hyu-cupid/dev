const otpWindow = 10 * 60 * 1000;
const encoder = new TextEncoder();

export class SchoolOtpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function schoolOtpEnabled(env) {
  return env.SCHOOL_OTP_ENABLED === 'true' &&
    /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(env.SUPABASE_URL || '') &&
    /^sb_publishable_[\w-]+$/.test(env.SUPABASE_PUBLISHABLE_KEY || '') &&
    /^[a-f0-9]{64}$/.test(env.SUPABASE_BACKEND_TOKEN || '');
}

function schoolEmail(input) {
  const email = typeof input === 'string' ? input.trim().toLowerCase() : '';
  if (!/^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@hanyang\.ac\.kr$/.test(email) || email.length > 78) {
    throw new SchoolOtpError(400, '@hanyang.ac.kr 학교 메일 주소를 입력해 주세요.');
  }
  return email;
}

async function challengeData(key, guestId, email, expiresAt) {
  const hmac = await crypto.subtle.importKey('raw', encoder.encode(key), {name:'HMAC',hash:'SHA-256'}, false, ['sign','verify']);
  const payload = encoder.encode(JSON.stringify(['eight-school-otp-v1', guestId, email, expiresAt]));
  return {hmac,payload};
}

async function callSchoolAuth(path, body, env, transport) {
  const url = new URL('/auth/v1/' + path, env.SUPABASE_URL);
  let response;
  try {
    response = await transport(url.href, {
      method:'POST',
      headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},
      body:JSON.stringify(body),
      signal:AbortSignal.timeout(6500)
    });
  } catch {
    throw new SchoolOtpError(503, '이메일 인증 서비스에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 429) throw new SchoolOtpError(429, '요청이 많아요. 잠시 기다렸다가 다시 시도해 주세요.');
    if (path === 'verify' && ['otp_expired','validation_failed'].includes(data?.error_code ?? data?.code)) {
      throw new SchoolOtpError(400, '인증 코드가 올바르지 않거나 만료됐어요.');
    }
    throw new SchoolOtpError(503, path === 'otp' ? '인증 메일을 보내지 못했어요. 잠시 후 다시 시도해 주세요.' : '인증 코드를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.');
  }
  if (!data || typeof data !== 'object') throw new SchoolOtpError(502, '이메일 인증 서비스의 응답을 확인하지 못했어요.');
  return data;
}

export async function handleSchoolOtp(action, input, profile, env, transport = fetch) {
  if (!schoolOtpEnabled(env)) throw new SchoolOtpError(503, '학교 인증 메일 발송 준비 중이에요.');
  const email = schoolEmail(input.email);
  if (action === 'send') {
    await callSchoolAuth('otp', {email,create_user:true}, env, transport);
    const expiresAt = Date.now() + otpWindow;
    const {hmac,payload} = await challengeData(env.SUPABASE_BACKEND_TOKEN, profile.id, email, expiresAt);
    const signature = new Uint8Array(await crypto.subtle.sign('HMAC', hmac, payload));
    return {challenge:expiresAt + '.' + Array.from(signature, byte => byte.toString(16).padStart(2, '0')).join(''),expiresAt};
  }

  const token = typeof input.code === 'string' ? input.code : '';
  if (!/^\d{8}$/.test(token)) throw new SchoolOtpError(400, '메일로 받은 숫자 8자리를 입력해 주세요.');
  const match = typeof input.challenge === 'string' && /^(\d{13})\.([a-f0-9]{64})$/.exec(input.challenge);
  const expiresAt = match ? Number(match[1]) : 0;
  if (expiresAt <= Date.now() || expiresAt > Date.now() + otpWindow) {
    throw new SchoolOtpError(400, '인증 요청이 만료됐어요. 코드를 다시 받아 주세요.');
  }
  const {hmac,payload} = await challengeData(env.SUPABASE_BACKEND_TOKEN, profile.id, email, expiresAt);
  const signature = Uint8Array.from(match[2].match(/../g), byte => parseInt(byte, 16));
  if (!await crypto.subtle.verify('HMAC', hmac, signature, payload)) {
    throw new SchoolOtpError(400, '현재 게스트의 이메일 인증 요청을 확인할 수 없어요.');
  }
  const result = await callSchoolAuth('verify', {email,token,type:'email'}, env, transport);
  if (result?.user?.email?.toLowerCase() !== email || !result.user.email_confirmed_at) {
    throw new SchoolOtpError(502, '학교 이메일 확인 결과를 받지 못했어요.');
  }
  return {schoolEmailVerifiedAt:new Date().toISOString()};
}
