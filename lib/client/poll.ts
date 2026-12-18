/** Order status polling runs only for a pending order, in a visible tab, before the deadline. */
export function shouldPoll(status: string, visible: boolean, expiresAt: number, now: number): boolean {
  return status === "pending" && visible && now < expiresAt;
}
