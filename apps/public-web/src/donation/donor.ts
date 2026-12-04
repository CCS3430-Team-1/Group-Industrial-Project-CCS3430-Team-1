/** Donor field rules, matching DonationCreate in the contract. */
export type NameError = "required" | "short" | "long";
export type EmailError = "required" | "invalid" | "long";

export function validateName(input: string): NameError | null {
  const name = input.trim();
  if (name === "") return "required";
  if (name.length < 2) return "short";
  if (name.length > 120) return "long";
  return null;
}

export function validateEmail(input: string): EmailError | null {
  const email = input.trim();
  if (email === "") return "required";
  if (email.length > 254) return "long";
  // Same shape the API accepts; the provider and the e-mail itself do the real check.
  if (!/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email)) return "invalid";
  return null;
}
