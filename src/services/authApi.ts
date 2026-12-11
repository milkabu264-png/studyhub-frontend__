import { apiRequest } from "./api";

import type {
  AuthResponse,
  ChangePasswordRequest,
  DeleteAccountRequest,
  LoginRequest,
  RegisterRequest,
  UpdateAccountRequest,
  User,
} from "../types/auth.ts";

export function register(
  data: RegisterRequest,
) {
  return apiRequest<AuthResponse>(
    "/auth/register",
    {
      method: "POST",
      body: JSON.stringify(data),
    },
  );
}

export function login(
  data: LoginRequest,
) {
  return apiRequest<AuthResponse>(
    "/auth/login",
    {
      method: "POST",
      body: JSON.stringify(data),
    },
  );
}

//кто вошёл — по сохранённому токену (при открытии приложения)
export function getCurrentUser() {
  return apiRequest<User>(
    "/auth/me",
  );
}

export function logout() {
  return apiRequest<void>(
    "/auth/logout",
    {
      method: "POST",
    },
  );
}

export function updateAccount(
  data: UpdateAccountRequest,
) {
  return apiRequest<User>(
    "/account",
    {
      method: "PUT",
      body: JSON.stringify(data),
    },
  );
}

export function changePassword(
  data: ChangePasswordRequest,
) {
  return apiRequest<void>(
    "/account/password",
    {
      method: "PUT",
      body: JSON.stringify(data),
    },
  );
}

export function deleteAccount(
  data: DeleteAccountRequest,
) {
  return apiRequest<void>(
    "/account",
    {
      method: "DELETE",
      body: JSON.stringify(data),
    },
  );
}
