import type { ChangePasswordRequest, DeleteAccountRequest, LoginRequest, RegisterRequest, UpdateAccountRequest } from "../../types/auth";
import { changePassword, currentAccount, deleteAccount, login, register, updateAccount } from "./accounts";
import { focusRequest } from "./focus";
import { noteRequest } from "./notes";
import { fail, withLocalState } from "./storage";
import { taskRequest } from "./tasks";

export function localRequest(path: string, method: string, body: BodyInit | null | undefined, token: string | null) {
  const url = new URL(path, "http://localhost");
  const readBody = <T>() => JSON.parse(String(body)) as T;
  return withLocalState(async (db, save) => {
    if (method === "POST" && url.pathname === "/auth/register") return register(db, readBody<RegisterRequest>());
    if (method === "POST" && url.pathname === "/auth/login") return login(db, readBody<LoginRequest>(), save);

    const account = currentAccount(db, token);
    if (method === "GET" && url.pathname === "/auth/me") return account.user;
    if (method === "POST" && url.pathname === "/auth/logout") {
      if (token) delete db.tokens[token];
      return undefined;
    }
    if (method === "PUT" && url.pathname === "/account") return updateAccount(db, account, readBody<UpdateAccountRequest>());
    if (method === "PUT" && url.pathname === "/account/password") return changePassword(db, account, readBody<ChangePasswordRequest>(), token);
    if (method === "DELETE" && url.pathname === "/account") return deleteAccount(db, account, readBody<DeleteAccountRequest>().password);
    if (method === "GET" && url.pathname === "/campfire") return account.campfire;
    if (/^\/tasks(?:\/|$)/.test(url.pathname)) return taskRequest(db, account, url, method, readBody);
    if (/^\/notes(?:\/|$)/.test(url.pathname)) return noteRequest(db, account, url.pathname, method, readBody);
    if (/^\/focus\/sessions(?:\/|$)/.test(url.pathname)) return focusRequest(db, account, url.pathname, method, readBody);
    return fail(404, "Запрос не найден");
  });
}
