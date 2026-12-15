const DEFAULT_ORIGINS = 'https://jtauren.com,https://www.jtauren.com,http://localhost:5173'

export function loadConfig(env = process.env) {
  const production = env.NODE_ENV === 'production'
  const required = ['DATABASE_URL', ...(production ? ['MAIL_FROM', 'MAIL_TO'] : [])]
  // Sähköposti lähtee SMTP:llä (Zoner), jos SMTP_HOST on annettu, muuten Resendillä
  if (env.SMTP_HOST) required.push('SMTP_USER', 'SMTP_PASS')
  else if (production) required.push('RESEND_API_KEY')
  const missing = required.filter((name) => !env[name])
  if (missing.length) throw new Error(`Puuttuvat ympäristömuuttujat: ${missing.join(', ')}`)

  return {
    port: Number(env.PORT) || 3001,
    production,
    databaseUrl: env.DATABASE_URL!,
    smtp: env.SMTP_HOST
      ? { host: env.SMTP_HOST, port: Number(env.SMTP_PORT) || 587, user: env.SMTP_USER!, pass: env.SMTP_PASS! }
      : undefined,
    resendApiKey: env.RESEND_API_KEY,
    mailFrom: env.MAIL_FROM ?? '',
    mailTo: env.MAIL_TO ?? '',
    allowedOrigins: (env.ALLOWED_ORIGINS || DEFAULT_ORIGINS).split(',').map((o) => o.trim()),
    // Välityspalvelinten määrä API:n edessä (Render: 1), jotta rate limit näkee oikean IP:n
    trustProxy: Number(env.TRUST_PROXY ?? (production ? 1 : 0)),
  }
}
