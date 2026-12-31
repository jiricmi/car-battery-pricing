// Keywords on a Receipt (docs/spec.md §4), compared without case and
// diacritics. OCR misreads letters, so words of 6+ letters allow one wrong.

/** Labels of the Duration. */
export const DURATION: readonly string[] = ["doba", "trvani", "duration"];
/** In a plain text: "Ø", "prům." */
export const AVERAGE_SIGN = /[ø⌀∅]|\bprum\b/;

/** Lower case without diacritics; unlike the Matching key it keeps whitespace. */
export function plainText(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** The words of a plain text. */
export function wordsOf(plain: string): string[] {
  return plain.split(/[^a-z0-9]+/).filter((word) => word !== "");
}

/**
 * True when the plain text has one of the keywords. A keyword is a word or a
 * phrase; words of up to 3 letters must equal, longer ones may be just the
 * start ("nabit" finds "nabito" and "nabitá").
 */
export function hasKeyword(plain: string, keywords: readonly string[]): boolean {
  const words = wordsOf(plain);
  return keywords.some((keyword) => {
    const phrase = keyword.split(" ");
    return words.some((_, start) => phrase.every((part, offset) => startsLike(words[start + offset] ?? "", part)));
  });
}

function startsLike(word: string, keyword: string): boolean {
  if (keyword.length <= 3) return word === keyword;
  return word.startsWith(keyword) || sameButOneLetter(word.slice(0, keyword.length), keyword);
}

/** Equal, or for words of 6+ letters with one letter wrong, missing or extra. */
export function sameButOneLetter(word: string, expected: string): boolean {
  if (word === expected) return true;
  if (expected.length < 6 || Math.abs(word.length - expected.length) > 1) return false;
  let same = 0;
  while (same < word.length && word[same] === expected[same]) same += 1;
  return (
    word.slice(same + 1) === expected.slice(same + 1) ||
    word.slice(same) === expected.slice(same + 1) ||
    word.slice(same + 1) === expected.slice(same)
  );
}
