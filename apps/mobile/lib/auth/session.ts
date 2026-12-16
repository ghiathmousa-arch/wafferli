import type { AuthResult, AuthUser, LoginInput, RegisterInput } from "@wafferli/shared";
import type { ApiClient, TokenStore } from "@/lib/api/client";

/** Sign-in, register and sign-out. The screens come in 3.1. */
export function createSessionActions(api: ApiClient, tokens: TokenStore) {
  async function start(path: string, body: LoginInput | RegisterInput): Promise<AuthUser> {
    const { data } = await api.requestWithoutSession<AuthResult>(path, { method: "POST", body });
    if (!data.tokens) throw new Error("The server sent no tokens to the app");
    await tokens.set(data.tokens);
    return data.user;
  }

  return {
    login: (input: LoginInput) => start("/auth/login", input),
    register: (input: RegisterInput) => start("/auth/register", input),
    /** Always signs out on the phone; offline, the session on the server simply expires. */
    async logout(): Promise<void> {
      const current = await tokens.get();
      await tokens.clear();
      if (!current) return;
      await api
        .requestWithoutSession("/auth/logout", {
          method: "POST",
          body: { refreshToken: current.refreshToken },
        })
        .catch(() => {});
    },
  };
}
