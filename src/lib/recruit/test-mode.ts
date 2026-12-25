/**
 * The trial on the owner's own Mac (scripts/recruit-try.sh): a made-up agent, made-up figures, and
 * presentations kept in a file in the computer's temporary folder. No database is read or written and
 * nobody signs in. A production build never has it, whatever its settings say.
 */
export function recruitTest(): boolean {
  return process.env.RECRUIT_TEST === "1" && process.env.NODE_ENV !== "production";
}
