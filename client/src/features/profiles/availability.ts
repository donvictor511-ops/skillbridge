import type { AvailabilityStatus } from "../../types/profile";

export const availabilityOptions: { value: AvailabilityStatus; label: string; tone: "success" | "brand" | "neutral" }[] = [
  { value: "available", label: "Available for opportunities", tone: "success" },
  { value: "selectively_available", label: "Open to the right opportunity", tone: "brand" },
  { value: "not_available", label: "Not currently looking", tone: "neutral" },
];

export function isAvailabilityStatus(value: string): value is AvailabilityStatus {
  return availabilityOptions.some((option) => option.value === value);
}

export function getAvailabilityOption(status: AvailabilityStatus) {
  return availabilityOptions.find((option) => option.value === status);
}
