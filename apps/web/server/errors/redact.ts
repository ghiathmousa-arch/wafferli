/** Logs must never contain passwords or tokens, and phone numbers only partly. */
export function redact(text: string): string {
  return text
    .replace(/\$argon2[^\s"'`]+/g, "[hash]")
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[token]")
    .replace(/\bBearer\s+\S+/gi, "Bearer [token]")
    .replace(/(\b(?:postgres(?:ql)?|rediss?):\/\/)[^@\s]*@/g, "$1[credentials]@")
    .replace(
      /(\b(?:\w*password\w*|\w*token\w*|secret)["'`]?\s*[:=]\s*)(["'`])[^"'`]*\2/gi,
      "$1$2[hidden]$2",
    )
    .replace(/(?<!\d)(09\d{2}|(?:\+|00)9639\d)\d{4,5}(\d{2})(?!\d)/g, "$1****$2");
}
