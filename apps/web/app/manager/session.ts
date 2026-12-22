export const access = "sb_manager";
export const refresh = "sb_manager_refresh";

type Tokens = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
};
export function readTokens(data: Partial<Tokens> | null): Tokens | null {
  return data?.access_token && data.refresh_token && data.expires_in
    ? (data as Tokens)
    : null;
}

/** 400 days is the longest browsers allow. Each renewal starts the count again. */
export function tokenCookies(tokens: Tokens) {
  const options = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/manager",
  };
  return [
    {
      ...options,
      name: access,
      value: tokens.access_token,
      maxAge: Math.max(60, Math.min(3600, tokens.expires_in) - 60),
    },
    {
      ...options,
      name: refresh,
      value: tokens.refresh_token,
      maxAge: 400 * 86400,
    },
  ];
}
