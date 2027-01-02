const EMOJI_PATTERN =
  /[ \t]*(?:(?![©®™])[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200D\uFE0F\u20E3])+/gu

/** Removes pictographic emojis while keeping legal symbols and collapsing stray spaces. */
export function stripEmojis(value: string): string {
  return value.replace(EMOJI_PATTERN, '').replace(/[ \t]{2,}/g, ' ').trim()
}
