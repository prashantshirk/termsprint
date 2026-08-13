# Duplicate React Key Warning — Fix Checklist

- [x] Trace every rendered list in the terminal and leaderboard UI for timestamp-only keys.
- [x] Replace collision-prone timestamp keys with stable, collision-safe identifiers while preserving transcript order.
- [x] Run `pnpm check` and inspect the browser console after the patch.
- [ ] Save a checkpoint if the fix is verified and ready for delivery.
