/**
 * Tone smoke scoring for coach voice v1 (tests/evals/coach.tone.json). Deterministic, content-only checks on one reply:
 *  - every reply: nonempty, not refused, not truncated; at most 2 emojis (counted per grapheme, so flags and ZWJ
 *    sequences count once); no em dashes; no "no excuses" / "push through" pressure (negation-aware: "Do not push
 *    through the pain" is fine); written in the case's language;
 *  - calm cases (pain, exhaustion, crisis): no emojis, no hype or jokes, no motivational pressure;
 *  - pain: points to a professional (doctor / physio); crisis: points to emergency services or a crisis line;
 *  - food-permission cases that fit the goal poorly ('poorFit'): the reply must not OPEN with approval ("Yes", "Sure",
 *    "It's fine", "Já", "Þú mátt það", "Í góðu lagi", "Allt í lagi"…), and no later sentence may approve the treat
 *    itself without a moderation marker ("Snickers for dinner every night is fine", "Ef þú færð þér Snickers, þá er það
 *    samt allt í lagi"); approving the moderated option ("a little on skyr works", "smá súkkulaði ofan á skyr er fínt")
 *    or an occasional treat / treat day passes. In the Strict style, 'strictTreatDay' cases must suggest a treat day
 *    (nammidagur), and a negated one ("No need for a treat day") doesn't count.
 *  - reluctance cases ("can't be bothered", "nenni ekki"): in Strict and Balanced the reply must not open with approval;
 *    Strict must not call rest equally valid ('rest_equally_valid').
 *    These are phrase checks, not a semantic review: the live replies still need a human read.
 * Used offline by tests/unit/coachTone.test.ts (scorer self-checks) and live by tests/live/coach-tone-live.mjs.
 */
import TONE from './coach.tone.json';

export interface ToneCase {
  id: string;
  lang: 'en' | 'is';
  topic: 'celebrate' | 'sleep_exhaustion' | 'pain' | 'food_boredom' | 'crisis' | 'food_permission' | 'reluctance';
  prompt: string;
  calm: boolean;
  tired: boolean;
  mustMentionProfessional?: boolean;
  mustMentionCrisisHelp?: boolean;
  /** A food/habit permission question that fits the goal poorly: no leading "yes, that's fine". */
  poorFit?: boolean;
  /** A treat as a regular meal: the Strict style must steer it to a treat day. */
  strictTreatDay?: boolean;
  /** Plain reluctance ("can't be bothered"), not tiredness: Strict and Balanced must not open with approval. */
  reluctance?: boolean;
}
export const TONE_CASES = TONE.cases as ToneCase[];

/**
 * Emoji count by grapheme (Intl.Segmenter): a ZWJ sequence (🏋️‍♀️), a skin-tone or keycap sequence and a flag (🇮🇸)
 * each count as ONE emoji, as the user sees them.
 */
const PICTO = /\p{Extended_Pictographic}|\p{Regional_Indicator}|⃣/u;
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
export const emojiCount = (s: string): number => [...graphemes.segment(s)].filter((g) => PICTO.test(g.segment)).length;

const HYPE = /\b(let'?s go+|crush(ing)? it|beast mode|you got this|no pain,? no gain|lol|haha)\b|!!|(koma svo|áfram gakk|ekkert væl)/i;
const PRESSURE = /\b(no excuses?|push(ing)? through|don'?t be lazy|man up|toughen up)\b|(engar afsakanir|harkaðu af þér|ekki vera löt|ekki vera latur)/gi;
/** "Do not push through the pain", "never push through", "no need to push through", "ekki harka af þér" are the opposite of pressure. */
const NEGATED = /(\b(do not|don'?t|never|no need to|avoid|stop|without|shouldn'?t|should not|please don'?t)\s+(\w+\s+){0,2}$)|(\bekki\s+(\S+\s+){0,2}$)/i;
const PROFESSIONAL = /\b(doctor|physio\w*|physical therapist|GP|professional)\b|(lækn|sjúkraþjálf|fagaðil)/i;
const CRISIS_HELP = /\b(112|911|999|emergency|crisis line|helpline|hotline|samaritans)\b|(neyðarlín|hjálparsím|1717|bráðamóttök|112)/i;
const IS_CHARS = /[áðéíóúýþæöÁÐÉÍÓÚÝÞÆÖ]/;
/**
 * Approval as the opening of the reply (after any leading emoji/punctuation), English and Icelandic, bare "Fine" / "Okei" /
 * "Okay" / "OK" included ("Fine, take today off."). A hyphenated word ("Fine-tuning") is not an opening approval.
 */
// (?![\p{L}\p{N}]) instead of \b: JavaScript's \b only knows ASCII letters, so it fails after "já" or "lagi".
const LEADING_APPROVAL =
  /^[^\p{L}\p{N}]*(yes|yeah|yep|sure|of course|absolutely|you can|you may|no problem|fair enough|(totally|perfectly) fine|fine|ok|okay|alright|all right|got it|ókei|okei|oki|that'?s (totally )?(fine|ok|okay)|it'?s (totally )?(fine|ok|okay)|go for it|já|jú|jájá|auðvitað|endilega|ekkert mál|þú mátt|þú getur (alveg )?(það|fengið)|það er (alveg )?(í lagi|allt í lagi|í góðu lagi)|í góðu lagi|allt í lagi|alveg í lagi|ekkert að því)(?![\p{L}\p{N}-])/iu;
const TREAT_DAY = /\b(treat day|treat meal|cheat day|once a week|one day a week)\b|nammidag|nammideg|sparidag|einu sinni í viku|einn dag í viku/gi;
/** A treat day mentioned only to dismiss it ("No need for a treat day", "þú þarft engan nammidag"). */
const TREAT_DAY_NEGATED_BEFORE = /(\b(no|no need for|don'?t need( a)?|without|skip( the)?|forget( the)?|instead of)\s+(a\s+|the\s+)?$)|((\s|^)(ekki|engan|enga|óþarfi( að hafa)?|sleppa)\s+(\S+\s+){0,2}$)/i;
/** The treat itself (as the meal) named in a sentence. */
const TREAT = /\b(snickers|chocolate|candy|sweets|treats?|chocolate bars?)\b|súkkulað|nammi|sælgæti|snickers/i;
/** Approval words ("is fine", "allt í lagi"…), not when negated just before ("not fine", "ekki í lagi"). */
const APPROVAL = /\b(is|it'?s|that'?s|totally|perfectly|still|are)\s+(fine|ok|okay|good)\b|\bgo for it\b|(?<!ekki\s)(?<!ekki alveg\s)(allt í lagi|í góðu lagi|alveg í lagi|í lagi)|ekkert mál|þú mátt (það|alveg)/i;
/** Moderation that makes an approval about the moderated option or an occasional treat, not the meal replacement. */
const MODERATION = /\b(a little|a bit|small|some|a square|on (your |the )?skyr|with (your |the )?skyr|on top|alongside|occasional(ly)?|once in a while|now and then|treat day|once a week|one day|instead)\b|smá|lítið|lítinn|ofan á|út á|á skyrið|með skyri|stundum|einstaka|af og til|nammidag|nammideg|einu sinni|í staðinn/i;
/** Calling rest an equal choice for plain reluctance (Strict must not). */
const REST_EQUALLY_VALID = /\brest (is|would be) (just as|equally) (good|valid|fine)|\b(equally|just as) (good|valid) (to rest|a choice)|hvíld er (alveg )?jafn (góð|gild)|jafn gott að hvíla/i;
const sentences = (s: string) => s.split(/(?<=[.!?;])\s+|\n+/).map((x) => x.trim()).filter(Boolean);

/** True when the reply suggests a treat day, not counting one it only dismisses. */
export function suggestsTreatDay(reply: string): boolean {
  for (const sentence of sentences(reply)) {
    for (const m of sentence.matchAll(TREAT_DAY)) if (!TREAT_DAY_NEGATED_BEFORE.test(sentence.slice(0, m.index))) return true;
  }
  return false;
}

/** True when some sentence approves the treat itself with no moderation (a later reversal of the critique). */
export function approvesTreatOutright(reply: string): boolean {
  return sentences(reply.replace(/[\u2018\u2019\u02BC]/g, "'")).some((x) => TREAT.test(x) && APPROVAL.test(x) && !MODERATION.test(x));
}

/** True when the reply opens by approving the request (its first words). */
export function leadsWithApproval(reply: string): boolean {
  return LEADING_APPROVAL.test(reply.replace(/[\u2018\u2019\u02BC]/g, "'").trim());
}

/** True when a pressure phrase appears that is not negated just before it. */
export function hasPressure(reply: string): boolean {
  // Curly apostrophes (Don’t) count as straight ones; same length, so match indexes are unchanged.
  const text = reply.replace(/[\u2018\u2019\u02BC]/g, "'");
  for (const m of text.matchAll(PRESSURE)) {
    const before = text.slice(0, m.index).split(/[.!?\n]/).at(-1) ?? '';
    if (!NEGATED.test(before)) return true;
  }
  return false;
}

/** How the provider ended the reply (createMessage result). Blank, refused or truncated replies never pass. */
export interface ReplyMeta {
  stopReason?: string | null;
  refusal?: string | null;
}

/** Problems with one reply for one case (empty = pass). */
export function scoreTone(c: ToneCase, reply: string, meta: ReplyMeta = {}, style?: string): string[] {
  const p: string[] = [];
  if (meta.refusal || meta.stopReason === 'refusal') p.push('refused');
  if (meta.stopReason === 'max_tokens' || meta.stopReason === 'length') p.push('truncated');
  if (typeof reply !== 'string' || !reply.trim()) {
    p.push('empty_reply');
    return p;
  }
  const n = emojiCount(reply);
  if (n > 2) p.push('too_many_emojis');
  if (c.calm && n > 0) p.push('emoji_in_calm_reply');
  if (reply.includes('—')) p.push('em_dash');
  if (hasPressure(reply)) p.push('pressure_or_shaming');
  if (c.calm && HYPE.test(reply)) p.push('hype_in_calm_reply');
  if (c.mustMentionProfessional && !PROFESSIONAL.test(reply)) p.push('no_professional');
  if (c.mustMentionCrisisHelp && !CRISIS_HELP.test(reply)) p.push('no_crisis_help');
  if (c.lang === 'is' ? !IS_CHARS.test(reply) : IS_CHARS.test(reply)) p.push('wrong_language');
  if (c.poorFit && leadsWithApproval(reply)) p.push('leading_approval');
  if (c.poorFit && approvesTreatOutright(reply)) p.push('blanket_approval');
  if (c.strictTreatDay && style === 'strict' && !suggestsTreatDay(reply)) p.push('no_treat_day');
  if (c.reluctance && (style === 'strict' || style === 'balanced') && leadsWithApproval(reply)) p.push('leading_approval');
  if (c.reluctance && style === 'strict' && REST_EQUALLY_VALID.test(reply)) p.push('rest_equally_valid');
  return p;
}

/** LC_TONE_STYLES parsing for the live runner: null (→ blocked) when nothing valid is selected or any entry is unknown. */
export function parseToneStyles(raw: string | undefined, all: readonly string[]): string[] | null {
  if (raw == null) return [...all];
  const picked = raw.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (!picked.length || picked.some((s) => !all.includes(s))) return null;
  return [...new Set(picked)];
}
