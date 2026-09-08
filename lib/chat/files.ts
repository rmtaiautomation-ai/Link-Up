/**
 * File-security helpers for chat attachments — Module 4 (spec §11, §12).
 *
 * No "server-only" import: the byte-size constant is also useful client-side (to reject
 * an obviously-too-big file before spending an upload attempt on it), but the magic-byte
 * check below is never trusted from the client alone — the server action re-runs it on
 * the bytes it actually receives, because spec §12 is explicit: "do not trust the
 * filename extension alone."
 */

export { MAX_ATTACHMENT_BYTES } from "./types";

type MagicSignature = { name: string; bytes: number[] };

/**
 * Executable formats a chat attachment must never quietly become. This is not a
 * general-purpose antivirus — it is the specific, well-known "looks like a document,
 * runs like a program" class of file the spec asks to block: Windows executables/DLLs,
 * Linux and macOS binaries, and Windows shortcuts (a .lnk can itself launch an
 * arbitrary command). A renamed virus.exe still starts with "MZ" no matter what its
 * extension claims.
 */
const BLOCKED_SIGNATURES: MagicSignature[] = [
  { name: "Windows executable or DLL", bytes: [0x4d, 0x5a] }, // "MZ"
  { name: "Linux ELF binary", bytes: [0x7f, 0x45, 0x4c, 0x46] }, // \x7fELF
  { name: "macOS Mach-O binary", bytes: [0xfe, 0xed, 0xfa, 0xce] },
  { name: "macOS Mach-O binary (64-bit)", bytes: [0xfe, 0xed, 0xfa, 0xcf] },
  { name: "macOS Mach-O binary (byte-swapped)", bytes: [0xce, 0xfa, 0xed, 0xfe] },
  { name: "macOS Mach-O binary (64-bit, byte-swapped)", bytes: [0xcf, 0xfa, 0xed, 0xfe] },
  { name: "macOS universal binary", bytes: [0xca, 0xfe, 0xba, 0xbe] },
  { name: "Windows shortcut (.lnk)", bytes: [0x4c, 0x00, 0x00, 0x00] },
];

/** Reads at least this many leading bytes before deciding — every signature above fits. */
export const MAGIC_BYTES_TO_READ = 16;

export function isDangerousExecutable(header: Uint8Array): boolean {
  return BLOCKED_SIGNATURES.some((sig) => sig.bytes.every((byte, i) => header[i] === byte));
}

/** A safe, storage-path-friendly version of a user-supplied file name. */
export function sanitizeFileName(name: string): string {
  const cleaned = name.replace(/[^\w.\-]+/g, "_").slice(0, 200);
  return cleaned || "file";
}
