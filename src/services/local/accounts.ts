import { normalizePhone, validateEmail, validateName, validatePassword, validatePhone } from "../../features/auth/authValidation";
import type { ChangePasswordRequest, LoginRequest, RegisterRequest, UpdateAccountRequest } from "../../types/auth";
import { fail, type LocalAccount, type LocalState } from "./storage";

const LOCK_MS = 15 * 60 * 1_000;
const TOKEN_MS = 30 * 24 * 60 * 60 * 1_000;
const encoder = new TextEncoder();

type Credential = LocalAccount["credential"];

async function derive(password: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2", salt: encoder.encode(salt), iterations: 600_000, hash: "SHA-256",
  }, key, 256);
  return Array.from(new Uint8Array(bits), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function credential(password: string): Promise<Credential> {
  const salt = crypto.randomUUID();
  return { salt, hash: await derive(password, salt) };
}

function openSession(db: LocalState, account: LocalAccount) {
  const now = Date.now();
  for (const [key, session] of Object.entries(db.tokens)) {
    if (session.expiresAt <= now) delete db.tokens[key];
  }
  const token = crypto.randomUUID();
  db.tokens[token] = { userId: account.user.id, expiresAt: now + TOKEN_MS };
  return { token, user: account.user };
}

function validateContacts(name: string, email: string, phone: string) {
  const error = validateName(name) ?? validateEmail(email) ?? validatePhone(phone);
  if (error) fail(400, error);
}

function requireUnique(db: LocalState, email: string, phone: string, currentId?: number) {
  if (db.accounts.some(({ user }) => user.id !== currentId && user.email === email)) {
    fail(409, "Этот e-mail уже используется");
  }
  if (db.accounts.some(({ user }) => user.id !== currentId && user.phone === phone)) {
    fail(409, "Этот номер уже используется");
  }
}

async function requirePassword(account: LocalAccount, password: string | null) {
  if (!password || await derive(password, account.credential.salt) !== account.credential.hash) {
    fail(400, "Неверный пароль");
  }
}

export function currentAccount(db: LocalState, token: string | null): LocalAccount {
  const session = token ? db.tokens[token] : undefined;
  const account = session && session.expiresAt > Date.now()
    ? db.accounts.find(({ user }) => user.id === session.userId)
    : undefined;
  return account ?? fail(401, "Войдите в аккаунт");
}

export async function register(db: LocalState, input: RegisterRequest) {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const phone = normalizePhone(input.phone);
  validateContacts(name, email, phone);
  const error = validatePassword(input.password);
  if (error) fail(400, error);
  if (input.password !== input.passwordRepeat) fail(400, "Пароли не совпадают");
  requireUnique(db, email, phone);
  const hashed = await credential(input.password);
  const account: LocalAccount = {
    user: { id: db.nextId++, name, email, phone }, credential: hashed,
    tasks: [], notes: [], focusSessions: [], campfire: { logs: 0, updatedAt: new Date().toISOString() },
  };
  db.accounts.push(account);
  return openSession(db, account);
}

export async function login(db: LocalState, input: LoginRequest, save: () => void) {
  const identity = input.method === "email" ? input.login.trim().toLowerCase() : normalizePhone(input.login);
  const account = db.accounts.find(({ user }) => user[input.method] === identity);
  const key = account ? `account:${account.user.id}` : `${input.method}:${identity}`;
  const now = Date.now();
  const previous = db.loginAttempts[key];
  if (previous?.lockedUntil && previous.lockedUntil > now) fail(423, "Слишком много попыток, попробуйте через 15 минут");

  const hash = await derive(input.password, account?.credential.salt ?? "studyhub-local-unknown-account");
  if (!account || hash !== account.credential.hash) {
    const failures = previous?.lockedUntil ? 1 : (previous?.failures ?? 0) + 1;
    db.loginAttempts[key] = failures >= 5 ? { failures, lockedUntil: now + LOCK_MS } : { failures };
    save();
    if (failures >= 5) fail(423, "Слишком много попыток, попробуйте через 15 минут");
    fail(400, "Неправильные данные для входа");
  }
  delete db.loginAttempts[key];
  return openSession(db, account);
}

export async function updateAccount(db: LocalState, account: LocalAccount, input: UpdateAccountRequest) {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const phone = normalizePhone(input.phone);
  validateContacts(name, email, phone);
  if (account.user.email !== email || account.user.phone !== phone) await requirePassword(account, input.currentPassword);
  requireUnique(db, email, phone, account.user.id);
  Object.assign(account.user, { name, email, phone });
  return account.user;
}

export async function changePassword(db: LocalState, account: LocalAccount, input: ChangePasswordRequest, currentToken: string | null) {
  await requirePassword(account, input.currentPassword);
  const error = validatePassword(input.newPassword);
  if (error) fail(400, error);
  account.credential = await credential(input.newPassword);
  for (const [token, session] of Object.entries(db.tokens)) {
    if (session.userId === account.user.id && token !== currentToken) delete db.tokens[token];
  }
}

export async function deleteAccount(db: LocalState, account: LocalAccount, password: string) {
  await requirePassword(account, password);
  db.accounts = db.accounts.filter(({ user }) => user.id !== account.user.id);
  delete db.loginAttempts[`account:${account.user.id}`];
  for (const [token, session] of Object.entries(db.tokens)) {
    if (session.userId === account.user.id) delete db.tokens[token];
  }
}
