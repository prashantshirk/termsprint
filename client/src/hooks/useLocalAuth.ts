import { trpc } from "@/lib/trpc";

export function useLocalAuth() {
  const utils = trpc.useUtils();
  const me = trpc.auth.me.useQuery(undefined, { retry: false, refetchOnWindowFocus: false });
  const logoutMutation = trpc.auth.logout.useMutation({ onSuccess: () => void utils.auth.me.invalidate() });
  return {
    user: me.data ?? null,
    loading: me.isLoading || logoutMutation.isPending,
    isAuthenticated: Boolean(me.data),
    logout: () => logoutMutation.mutateAsync(),
  };
}
