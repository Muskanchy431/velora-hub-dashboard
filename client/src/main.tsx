import { trpc } from "@/lib/trpc";
import { COOKIE_NAME, UNAUTHED_ERR_MSG } from '@shared/const';
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchLink, TRPCClientError } from "@trpc/client";
import { createRoot } from "react-dom/client";
import superjson from "superjson";
import App from "./App";
import { startLogin } from "./const";
import "./index.css";

const queryClient = new QueryClient();

const redirectToLoginIfUnauthorized = (error: unknown) => {
  if (!(error instanceof TRPCClientError)) return;
  if (typeof window === "undefined") return;

  const isUnauthorized = error.message === UNAUTHED_ERR_MSG;

  if (!isUnauthorized) return;

  startLogin();
};

queryClient.getQueryCache().subscribe(event => {
  if (event.type === "updated" && event.action.type === "error") {
    const error = event.query.state.error;
    redirectToLoginIfUnauthorized(error);
    console.error("[API Query Error]", error);
  }
});

queryClient.getMutationCache().subscribe(event => {
  if (event.type === "updated" && event.action.type === "error") {
    const error = event.mutation.state.error;
    redirectToLoginIfUnauthorized(error);
    console.error("[API Mutation Error]", error);
  }
});

const trpcClient = trpc.createClient({
  links: [
    httpBatchLink({
      url: "/api/trpc",
      transformer: superjson,
      headers() {
        // Preview auto-login fallback: when the browser blocks iframe cookies
        // (Safari ITP / private browsing / WebView), the runtime mirrors the
        // session into sessionStorage so we can forward it as a Bearer token.
        // The regular OAuth cookie flow keeps working and takes priority server-side.
        try {
          const raw = sessionStorage.getItem("manus-cookie");
          if (raw) {
            const prefix = `${COOKIE_NAME}=`;
            const pair = raw.split(";").find(s => s.trim().startsWith(prefix));
            const token = pair?.trim().slice(prefix.length);
            if (token) {
              return { Authorization: `Bearer ${token}` };
            }
          }
        } catch {
          // sessionStorage unavailable
        }
        return {};
      },
      async fetch(input, init) {
        const response = await globalThis.fetch(input, {
          ...(init ?? {}),
          credentials: "include",
        });
        const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
        const isJson = contentType.includes("application/json");

        if (isJson) {
          if (response.ok) return response;
          try {
            const parsed = await response.clone().json();
            const items = Array.isArray(parsed) ? parsed : [parsed];
            const isValidTrpcError =
              items.length > 0 &&
              items.every(
                item =>
                  item &&
                  typeof item === "object" &&
                  ("result" in item ||
                    ("error" in item &&
                      item.error &&
                      typeof item.error === "object" &&
                      ("json" in item.error || typeof (item.error as { code?: unknown }).code === "number")))
              );
            if (isValidTrpcError) return response;

            const rawMessage =
              typeof (parsed as any)?.error?.message === "string"
                ? (parsed as any).error.message
                : typeof (parsed as any)?.message === "string"
                ? (parsed as any).message
                : JSON.stringify(parsed);
            const message =
              response.status === 413
                ? "Uploaded file exceeds the 4.5 MB hosted serverless request limit. Upload a smaller CSV or sample dataset."
                : rawMessage.slice(0, 280) || `Request failed with HTTP ${response.status}.`;
            return new Response(
              JSON.stringify({
                error: superjson.serialize({
                  message,
                  code: -32603,
                  data: { code: "INTERNAL_SERVER_ERROR", httpStatus: response.status || 500 },
                }),
              }),
              {
                status: response.status || 500,
                headers: { "content-type": "application/json" },
              }
            );
          } catch {
            /* fall through to plain-text error normalization */
          }
        }

        const body = await response.text();
        const readable = body.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 280);
        const message =
          response.status === 413
            ? "Uploaded file exceeds the 4.5 MB hosted serverless request limit. Upload a smaller CSV or sample dataset."
            : readable || `Dataset API request failed with HTTP ${response.status}.`;
        return new Response(
          JSON.stringify({
            error: superjson.serialize({
              message,
              code: -32603,
              data: { code: "INTERNAL_SERVER_ERROR", httpStatus: response.status || 500 },
            }),
          }),
          {
            status: response.status || 500,
            headers: { "content-type": "application/json" },
          }
        );
      },
    }),
  ],
});

createRoot(document.getElementById("root")!).render(
  <trpc.Provider client={trpcClient} queryClient={queryClient}>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </trpc.Provider>
);
