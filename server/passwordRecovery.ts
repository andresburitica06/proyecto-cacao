import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import bcrypt from 'bcryptjs';
import nodemailer from 'nodemailer';
import type { Pool } from 'pg';
import { isPasswordAcceptable, WEAK_PASSWORD_MESSAGE } from './passwordPolicy';

const OTP_TTL_MINUTES = 10;
const OTP_COOLDOWN_SECONDS = 60;
const OTP_MAX_ATTEMPTS = 5;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const hashOtp = (code: string, secret: string) =>
  crypto.createHmac('sha256', secret).update(code).digest('hex');

const safeHashEqual = (a: string, b: string) => {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
};

export async function ensurePasswordRecoveryTable(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS recuperacion_password_otp (
      id_otp BIGSERIAL PRIMARY KEY,
      id_usuario BIGINT NOT NULL,
      codigo_hash CHAR(64) NOT NULL,
      intentos SMALLINT NOT NULL DEFAULT 0,
      expira_en TIMESTAMP NOT NULL,
      usado SMALLINT NOT NULL DEFAULT 0,
      creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (id_usuario) REFERENCES usuarios(id_usuario) ON DELETE CASCADE
    )
  `);

  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_otp_usuario_activo
    ON recuperacion_password_otp (id_usuario, usado, expira_en)
  `);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildRecoveryEmailHtml(name: string, code: string): string {
  const safeName = escapeHtml(name);
  const safeCode = escapeHtml(code);

  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Código de recuperación - AppCacao</title>
  </head>
  <body style="margin:0;padding:0;background-color:#FBF7F0;font-family:Arial,Helvetica,sans-serif;color:#24150B;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#FBF7F0;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #EAE0D2;">
            
            <!-- Encabezado café chocolate -->
            <tr>
              <td style="background-color:#2D1A0E;padding:28px 32px;text-align:center;">
                <div style="display:inline-block;padding:5px 14px;border-radius:999px;background-color:#253B1E;border:1px solid #8FA876;color:#FFFFFF;font-size:11px;font-weight:bold;letter-spacing:0.6px;margin-bottom:12px;">
                  ACCESO SEGURO
                </div>
                <h1 style="margin:0;font-family:Georgia,serif;font-size:24px;line-height:1.2;color:#F0C987;">
                  Sistema de Gestión de Cacao
                </h1>
                <p style="margin:6px 0 0;font-size:13px;color:#E8DAC8;">
                  ADSO · Recuperación de contraseña
                </p>
              </td>
            </tr>

            <!-- Cuerpo principal -->
            <tr>
              <td style="padding:32px;">
                <p style="margin:0 0 12px;font-size:16px;font-weight:bold;color:#24150B;">
                  Hola, ${safeName}:
                </p>
                <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#574536;">
                  Recibimos una solicitud para restablecer la contraseña de tu cuenta en <strong>AppCacao</strong>. Usa el siguiente código de verificación en la pantalla de recuperación:
                </p>

                <!-- Caja del código de 6 dígitos -->
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
                  <tr>
                    <td align="center" style="background-color:#F4ECE1;border:1px solid #E5D8C8;border-radius:12px;padding:20px;">
                      <span style="display:block;font-size:11px;font-weight:bold;letter-spacing:1.2px;text-transform:uppercase;color:#7D6B5A;margin-bottom:8px;">
                        Tu código de verificación
                      </span>
                      <span style="display:inline-block;font-family:'Courier New',Courier,monospace;font-size:34px;font-weight:bold;letter-spacing:10px;color:#253B1E;padding-left:10px;">
                        ${safeCode}
                      </span>
                    </td>
                  </tr>
                </table>

                <!-- Aviso de tiempo y seguridad -->
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#FFF8F2;border-left:4px solid #C46334;border-radius:8px;margin-bottom:20px;">
                  <tr>
                    <td style="padding:14px 16px;font-size:13px;line-height:1.5;color:#574536;">
                      <strong>Importante:</strong> este código vence en <strong>${OTP_TTL_MINUTES} minutos</strong> y es de uso personal. Nunca lo compartas con nadie.
                    </td>
                  </tr>
                </table>

                <p style="margin:0;font-size:13px;line-height:1.5;color:#7D6B5A;">
                  Si tú no solicitaste cambiar tu contraseña, puedes ignorar este correo con tranquilidad; tu cuenta seguirá protegida.
                </p>
              </td>
            </tr>

            <!-- Pie de página -->
            <tr>
              <td style="background-color:#2D1A0E;padding:18px 24px;text-align:center;">
                <p style="margin:0;font-size:11px;color:#E8DAC8;">
                  Sistema de Gestión de Cacao ADSO © 2026 · Diseñado para Pequeños y Medianos Cacaoteros
                </p>
                <p style="margin:6px 0 0;font-size:11px;color:#B9A590;">
                  Este es un mensaje automático, por favor no respondas a este correo.
                </p>
              </td>
            </tr>

          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

async function sendRecoveryEmail(to: string, code: string, name: string): Promise<void> {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();

  if (!host || !user || !pass) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('El servicio de correo SMTP no está configurado.');
    }
    console.info(`[recuperacion-dev] Código OTP para ${to}: ${code} (vence en ${OTP_TTL_MINUTES} min)`);
    return;
  }

  const port = Number(process.env.SMTP_PORT || 587);
  // Resuelve IPv4 con el DNS del sistema para evitar timeouts IPv6 del resolver interno de nodemailer en Windows/Wi-Fi.
  const smtpAddress = net.isIP(host) ? host : (await dns.lookup(host, { family: 4 })).address;
  const transporter = nodemailer.createTransport({
    host: smtpAddress,
    port,
    secure: port === 465,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 20_000,
    tls: { servername: host },
    auth: { user, pass }
  });

  await transporter.sendMail({
    from: process.env.SMTP_FROM?.trim() || user,
    to,
    subject: 'AppCacao - Código de recuperación de contraseña',
    text: `Hola ${name},\n\nTu código de verificación es: ${code}\nVence en ${OTP_TTL_MINUTES} minutos.\n\nSi no solicitaste este cambio, ignora este mensaje.`,
    html: buildRecoveryEmailHtml(name, code)
  });
}

export async function requestRecoveryCode(
  pool: Pool,
  secret: string,
  cedula: unknown,
  correo: unknown
): Promise<{ status: number; body: { ok?: boolean; message: string } }> {
  const cleanCedula = typeof cedula === 'string' ? cedula.trim() : '';
  const cleanEmail = typeof correo === 'string' ? correo.trim().toLowerCase() : '';
  if (!cleanCedula || !cleanEmail || cleanEmail.length > 150 || !EMAIL_REGEX.test(cleanEmail)) {
    return { status: 400, body: { message: 'Ingresa tu cédula y un correo electrónico válido.' } };
  }

  const usersResult = await pool.query<{ id_usuario: number; nombre_completo: string; rol: string }>(
    `SELECT id_usuario, nombre_completo, rol FROM usuarios
     WHERE cedula = $1 AND LOWER(correo) = $2 AND activo = TRUE LIMIT 1`,
    [cleanCedula, cleanEmail]
  );
  const user = usersResult.rows[0];
  if (!user || user.rol === 'admin') {
    return { status: 400, body: { message: 'La cédula o el correo electrónico no coinciden con ninguna cuenta registrada.' } };
  }

  const recentResult = await pool.query(
    `SELECT 1 FROM recuperacion_password_otp
     WHERE id_usuario = $1 AND creado_en > NOW() - ($2 * INTERVAL '1 second') LIMIT 1`,
    [user.id_usuario, OTP_COOLDOWN_SECONDS]
  );
  if (recentResult.rows.length > 0) {
    return { status: 429, body: { message: 'Espera un minuto antes de solicitar otro código.' } };
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = hashOtp(code, secret);

  await pool.query('UPDATE recuperacion_password_otp SET usado = 1 WHERE id_usuario = $1 AND usado = 0', [
    user.id_usuario
  ]);
  const insertResult = await pool.query<{ id_otp: number }>(
    `INSERT INTO recuperacion_password_otp (id_usuario, codigo_hash, expira_en)
     VALUES ($1, $2, NOW() + ($3 * INTERVAL '1 minute'))
     RETURNING id_otp`,
    [user.id_usuario, codeHash, OTP_TTL_MINUTES]
  );
  const insertedOtpId = insertResult.rows[0]?.id_otp;

  try {
    await sendRecoveryEmail(cleanEmail, code, String(user.nombre_completo || 'Productor'));
  } catch (error) {
    if (insertedOtpId !== undefined) {
      await pool.query('DELETE FROM recuperacion_password_otp WHERE id_otp = $1', [insertedOtpId]);
    }
    console.error('[recuperacion] Error enviando correo SMTP:', error);
    return {
      status: 503,
      body: { message: 'No fue posible conectar con el servicio de correo. Verifica tu conexión e intenta de nuevo.' }
    };
  }

  return { status: 200, body: { ok: true, message: 'Enviamos un código de 6 dígitos a tu correo registrado.' } };
}

export async function confirmRecoveryCode(
  pool: Pool,
  secret: string,
  cedula: unknown,
  correo: unknown,
  codigo: unknown,
  nuevaPassword: unknown
): Promise<{ status: number; body: { ok?: boolean; message: string } }> {
  const cleanCedula = typeof cedula === 'string' ? cedula.trim() : '';
  const cleanEmail = typeof correo === 'string' ? correo.trim().toLowerCase() : '';
  const cleanCode = typeof codigo === 'string' ? codigo.trim() : '';
  const cleanPassword = typeof nuevaPassword === 'string' ? nuevaPassword.trim() : '';

  if (!cleanCedula || !EMAIL_REGEX.test(cleanEmail) || !/^\d{6}$/.test(cleanCode)) {
    return { status: 400, body: { message: 'Verifica tu cédula, correo y el código de 6 dígitos.' } };
  }
  if (!isPasswordAcceptable(cleanPassword)) {
    return { status: 400, body: { message: WEAK_PASSWORD_MESSAGE } };
  }

  const invalidMsg = { status: 400, body: { message: 'El código es inválido o ya venció.' } };

  const usersResult = await pool.query<{ id_usuario: number; rol: string }>(
    `SELECT id_usuario, rol FROM usuarios
     WHERE cedula = $1 AND LOWER(correo) = $2 AND activo = TRUE LIMIT 1`,
    [cleanCedula, cleanEmail]
  );
  const user = usersResult.rows[0];
  if (!user || user.rol === 'admin') return invalidMsg;

  const otpsResult = await pool.query<{ id_otp: number; codigo_hash: string; intentos: number }>(
    `SELECT id_otp, codigo_hash, intentos FROM recuperacion_password_otp
     WHERE id_usuario = $1 AND usado = 0 AND expira_en > NOW()
     ORDER BY id_otp DESC LIMIT 1`,
    [user.id_usuario]
  );
  const otp = otpsResult.rows[0];
  if (!otp) return invalidMsg;

  const expectedHash = hashOtp(cleanCode, secret);
  if (!safeHashEqual(String(otp.codigo_hash), expectedHash)) {
    const nextAttempts = Number(otp.intentos) + 1;
    await pool.query(
      `UPDATE recuperacion_password_otp
       SET intentos = $1,
           usado = CASE WHEN $2 >= $3 THEN 1 ELSE usado END
       WHERE id_otp = $4`,
      [nextAttempts, nextAttempts, OTP_MAX_ATTEMPTS, otp.id_otp]
    );
    return invalidMsg;
  }

  const passwordHash = await bcrypt.hash(cleanPassword, 12);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('UPDATE recuperacion_password_otp SET usado = 1 WHERE id_usuario = $1 AND usado = 0', [
      user.id_usuario
    ]);
    await client.query('UPDATE usuarios SET password_hash = $1 WHERE id_usuario = $2', [
      passwordHash,
      user.id_usuario
    ]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  return { status: 200, body: { ok: true, message: 'Contraseña actualizada correctamente.' } };
}
