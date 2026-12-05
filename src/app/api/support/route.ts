import { NextResponse } from 'next/server';
import { supportSchema } from '@/lib/validation/schemas';
import { sanitizeAudience, sanitizeEntryPoint, sanitizeTenant } from '@/lib/support/params';
import {
  buildIntakePayload,
  filesToAttachments,
  getSupportBackend,
  submitToMavenos,
  SUBMISSION_ID,
} from '@/lib/support/mavenos';
import { isValidPhone, normalizePhone, DEFAULT_COUNTRY, type CountryCode } from '@/lib/validation/phone';
import { isDevTurnstileBypass } from '@/lib/turnstile';

// cofabri-api only supports 'english' / 'spanish' for language_preference (enum column).
const SUPPORTED_LANGUAGE_PREFERENCES = new Set(['english', 'spanish']);
function toApiLanguagePreference(languagePreference?: string): string | undefined {
  const normalized = languagePreference?.trim().toLowerCase();
  return normalized && SUPPORTED_LANGUAGE_PREFERENCES.has(normalized) ? normalized : undefined;
}

// Maps the form's subject category to cofabri-api's subject_type enum
// ('support_help' | 'feature_request'), while 'subject' itself stays a free-text label.
function toApiSubjectType(subject: string): string | undefined {
  if (subject === 'support') return 'support_help';
  if (subject === 'feature') return 'feature_request';
  return undefined;
}

function toApiSubjectLabel(subject: string): string {
  if (subject === 'support') return 'Support/Help';
  if (subject === 'feature') return 'Feature Request';
  return subject;
}

// Get Turnstile secret key based on environment
const getTurnstileSecretKey = () => {
  if (process.env.NODE_ENV === 'development') {
    // Use Cloudflare's test secret key for development
    return '1x0000000000000000000000000000000AA';
  }
  return process.env.TURNSTILE_SECRET_KEY;
};

export async function POST(request: Request) {
  try {
    const formData = await request.formData();

    // Extract form data
    const firstName = formData.get('firstName');
    const lastName = formData.get('lastName');
    const languagePreference = formData.get('languagePreference');
    const companyOrganization = formData.get('companyOrganization');
    const preferredContactMethod = formData.get('preferredContactMethod');
    const email = formData.get('email');
    const phone = formData.get('phone');
    const applications = formData.get('applications');
    const subject = formData.get('subject');
    const description = formData.get('description');
    const turnstileToken = formData.get('turnstileToken');
    // Re-sanitized server-side: the client is never trusted. Unknown entry
    // points collapse to 'other'; free text is never stored.
    const entryPoint = sanitizeEntryPoint(formData.get('entryPoint'));
    const audience = sanitizeAudience(formData.get('audience'));
    const tenantName = sanitizeTenant(formData.get('tenantName'));

    // Parse applications array (cofabri-api's support endpoint only accepts a single
    // app_id, so we forward the first selected application, if any)
    let applicationsArray;
    try {
      applicationsArray = typeof applications === 'string' && applications ? JSON.parse(applications) : [];
    } catch {
      // A JSON.parse error message quotes the input, so it must not reach the log.
      throw new Error('Invalid applications value');
    }

    // Validate + normalize (trim, title-case names, lowercase email) in one
    // place — this is the security boundary; the client's own validation is
    // just UX and must never be trusted on its own.
    const parsed = supportSchema.safeParse({
      firstName: typeof firstName === 'string' ? firstName : '',
      lastName: typeof lastName === 'string' ? lastName : '',
      email: typeof email === 'string' ? email : '',
      languagePreference: typeof languagePreference === 'string' ? languagePreference : undefined,
      companyOrganization: typeof companyOrganization === 'string' ? companyOrganization : undefined,
      preferredContactMethod: typeof preferredContactMethod === 'string' ? preferredContactMethod : '',
      subject: typeof subject === 'string' ? subject : '',
      description: typeof description === 'string' ? description : '',
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid form submission' },
        { status: 400 }
      );
    }
    const {
      firstName: normalizedFirstName,
      lastName: normalizedLastName,
      email: normalizedEmail,
      companyOrganization: normalizedCompanyOrganization,
      preferredContactMethod: normalizedPreferredContactMethod,
      subject: normalizedSubject,
      description: normalizedDescription,
      languagePreference: normalizedLanguagePreference,
    } = parsed.data;

    // Phone is optional. When given it must be valid, and it is forwarded and stored (support_cases.phone).
    const rawPhone = typeof phone === 'string' ? phone.trim() : '';
    let normalizedPhone: string | undefined;
    if (rawPhone) {
      // The client always sends E.164 (leading "+"), which libphonenumber-js
      // can validate without needing a default country.
      const phoneCountry: CountryCode = DEFAULT_COUNTRY;
      if (!isValidPhone(rawPhone, phoneCountry)) {
        return NextResponse.json(
          { error: 'Please enter a valid phone number' },
          { status: 400 }
        );
      }
      normalizedPhone = normalizePhone(rawPhone, phoneCountry) ?? undefined;
    }

    // Verify Turnstile token
    if (!turnstileToken) {
      return NextResponse.json(
        { error: 'Security verification required' },
        { status: 400 }
      );
    }

    // Skip Turnstile verification in development mode or if token is the development fallback
    if (isDevTurnstileBypass(turnstileToken)) {
      console.log('Skipping Turnstile verification in development mode');
    } else {
      const TURNSTILE_SECRET_KEY = getTurnstileSecretKey();
      if (!TURNSTILE_SECRET_KEY) {
        console.error('Turnstile secret key not configured');
        return NextResponse.json(
          { error: 'Security verification service unavailable' },
          { status: 503 }
        );
      }

      // Verify the Turnstile token with Cloudflare
      const turnstileResponse = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          secret: TURNSTILE_SECRET_KEY,
          response: turnstileToken as string,
          remoteip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown'
        }),
      });

      const turnstileResult = await turnstileResponse.json();

      if (!turnstileResult.success) {
        console.error('Turnstile verification failed:', turnstileResult);
        return NextResponse.json(
          { error: 'Security verification failed. Please try again.' },
          { status: 400 }
        );
      }
    }

    // SUPPORT_BACKEND=mavenos: forward to the MavenOS intake instead of
    // cofabri-api. cofabri-api is NOT called on this path, so it sends no CS-n
    // confirmation email; MavenOS sends its own acknowledgement.
    if (getSupportBackend() === 'mavenos') {
      const rawSubmissionId = formData.get('submissionId');
      const submissionId =
        typeof rawSubmissionId === 'string' && SUBMISSION_ID.test(rawSubmissionId) ? rawSubmissionId : crypto.randomUUID();
      const files = audience === 'patient' ? [] : (formData.getAll('screenshots').filter((f) => typeof f !== 'string') as File[]);
      const attached = await filesToAttachments(files);
      if (!attached.ok) {
        return NextResponse.json({ error: attached.error }, { status: 400 });
      }
      let appNames: string[] = [];
      try {
        const rawNames = formData.get('applicationNames');
        const parsedNames: unknown = typeof rawNames === 'string' && rawNames ? JSON.parse(rawNames) : [];
        if (Array.isArray(parsedNames)) appNames = parsedNames.filter((n): n is string => typeof n === 'string').slice(0, 5);
      } catch {
        appNames = [];
      }
      const website = formData.get('website');
      const payload = buildIntakePayload({
        submissionId,
        firstName: normalizedFirstName,
        lastName: normalizedLastName,
        email: normalizedEmail,
        phone: normalizedPhone,
        categoryLabel: toApiSubjectLabel(normalizedSubject),
        subjectType: toApiSubjectType(normalizedSubject),
        description: normalizedDescription,
        entryPoint,
        audience,
        tenantName,
        appId: typeof applicationsArray[0] === 'string' ? applicationsArray[0] : undefined,
        appNames,
        languagePreference: normalizedLanguagePreference,
        preferredContactMethod: normalizedPreferredContactMethod,
        companyOrganization: normalizedCompanyOrganization,
        website: typeof website === 'string' ? website : undefined,
        attachments: attached.attachments,
      });
      const outcome = await submitToMavenos(payload);
      if (!outcome.ok) {
        return NextResponse.json({ error: outcome.clientError }, { status: outcome.clientStatus });
      }
      // A duplicate submission or honeypot answers 202 without an id; still a success.
      return NextResponse.json(
        { message: 'Support ticket submitted successfully', recordId: outcome.id ?? null },
        { status: 200 }
      );
    }

    // Check if cofabri-api credentials are available
    if (!process.env.COFABRI_API_BASE_URL || !process.env.COFABRI_API_KEY) {
      console.error('cofabri-api credentials not configured');
      return NextResponse.json(
        { error: 'Support form service temporarily unavailable' },
        { status: 503 }
      );
    }

    // Patient tickets never carry screenshots (an image can contain PHI).
    const screenshots = audience === 'patient' ? [] : (formData.getAll('screenshots') as File[]);

    // Submit to cofabri-api, which persists the support ticket in Supabase.
    // Sent as multipart (not JSON) so screenshots can ride along as real
    // files -- cofabri-api's /web/forms/support endpoint now accepts and
    // persists them (support_case_screenshots). Do not set a Content-Type
    // header here: fetch derives the multipart boundary itself from the
    // FormData body, and a manual header would omit it and break parsing.
    const apiFormData = new FormData();
    apiFormData.set('first_name', normalizedFirstName);
    apiFormData.set('last_name', normalizedLastName);
    apiFormData.set('email', normalizedEmail);
    apiFormData.set('subject', toApiSubjectLabel(normalizedSubject));
    apiFormData.set('description', normalizedDescription);
    apiFormData.set('entry_point', entryPoint);
    apiFormData.set('audience', audience);
    if (tenantName) apiFormData.set('tenant_name', tenantName);
    if (normalizedPhone) apiFormData.set('phone', normalizedPhone);
    if (applicationsArray[0]) apiFormData.set('app_id', applicationsArray[0]);
    const apiSubjectType = toApiSubjectType(normalizedSubject);
    if (apiSubjectType) apiFormData.set('subject_type', apiSubjectType);
    if (normalizedPreferredContactMethod) apiFormData.set('preferred_contact_method', normalizedPreferredContactMethod);
    if (normalizedCompanyOrganization) apiFormData.set('company_organization', normalizedCompanyOrganization);
    const apiLanguagePreference = toApiLanguagePreference(normalizedLanguagePreference);
    if (apiLanguagePreference) apiFormData.set('language_preference', apiLanguagePreference);
    for (const file of screenshots) {
      apiFormData.append('screenshots', file, file.name);
    }

    let apiRes: Response;
    try {
      apiRes = await fetch(`${process.env.COFABRI_API_BASE_URL}/web/forms/support`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.COFABRI_API_KEY}`,
        },
        body: apiFormData,
      });
    } catch (fetchError) {
      console.error('cofabri-api support submission unreachable:', fetchError);
      return NextResponse.json(
        { error: 'Failed to save support ticket. Please try again later.' },
        { status: 502 }
      );
    }

    if (!apiRes.ok) {
      const errorBody = await apiRes.json().catch(() => null);
      // Log only validation messages, never the raw errorBody — express-validator's
      // error entries include the submitted `value` verbatim, which can be PII (email, etc).
      const errorSummary = errorBody?.errors ? errorBody.errors.map((e: { msg?: string }) => e.msg) : errorBody?.message || null;
      console.error('cofabri-api support submission failed:', apiRes.status, errorSummary, {
        subject: normalizedSubject,
        applicationCount: Array.isArray(applicationsArray) ? applicationsArray.length : 0,
        screenshotCount: screenshots.length,
        hasPhone: Boolean(normalizedPhone),
        timestamp: new Date().toISOString()
      });

      return NextResponse.json(
        { error: 'Failed to save support ticket. Please try again later.' },
        { status: 502 }
      );
    }

    const result = await apiRes.json();
    console.log('Support form submission saved via cofabri-api:', {
      recordId: result.id,
      subject: normalizedSubject,
      applicationCount: Array.isArray(applicationsArray) ? applicationsArray.length : 0,
      screenshotCount: screenshots.length,
      hasPhone: Boolean(normalizedPhone),
      timestamp: new Date().toISOString()
    });

    return NextResponse.json(
      {
        message: 'Support ticket submitted successfully',
        recordId: result.id
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error processing support form:', error);

    return NextResponse.json(
      { error: 'Failed to process support ticket. Please try again later.' },
      { status: 500 }
    );
  }
}
