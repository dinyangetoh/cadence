/**
 * RTK Query targets the Nest BFF (`NEXT_PUBLIC_API_URL`). `api-types.ts` is still generated
 * from FastAPI’s OpenAPI — see README (Web client types) for drift vs Nest-only fields.
 */
import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import type { FetchBaseQueryError } from "@reduxjs/toolkit/query";
import { getSession } from "next-auth/react";

import type { components } from "@/lib/api-types";
import type { NestPersonInteractionRow } from "@/lib/nestContract";
import type { TraceDetail, TraceListItem } from "@/lib/tracesContract";
import { apiBase } from "@/lib/clientConfig";
import { clearSession } from "@/lib/session";

type ThreadListItem = components["schemas"]["ThreadListItem"];
type ThreadCreate = components["schemas"]["ThreadCreate"];
type ThreadOut = components["schemas"]["ThreadOut"];
type MessageRow = components["schemas"]["MessageRow"];
type MessageCreate = components["schemas"]["MessageCreate"];
type MessageAccepted = components["schemas"]["MessageAccepted"];
type PersonOut = components["schemas"]["PersonOut"];
type CommitmentOut = components["schemas"]["CommitmentOut"];
type CommitmentCreate = components["schemas"]["CommitmentCreate"];
type CommitmentPatch = components["schemas"]["CommitmentPatch"];
type PersonCreate = components["schemas"]["PersonCreate"];
type PersonPatch = components["schemas"]["PersonPatch"];
type BriefTodayOut = components["schemas"]["BriefTodayOut"];
type GoogleStartOut = components["schemas"]["GoogleStartOut"];
type ModelOverridesOut = components["schemas"]["ModelOverridesOut"];
type ModelOverridesPatch = components["schemas"]["ModelOverridesPatch"];

const rawBaseQuery = fetchBaseQuery({
  baseUrl: apiBase(),
  credentials: "include",
  prepareHeaders: async (headers) => {
    const session = await getSession();
    const token = session?.accessToken;
    if (token) headers.set("Authorization", `Bearer ${token}`);
    return headers;
  },
});

function isUnauthorized(err: unknown): boolean {
  return typeof err === "object" && err !== null && "status" in err && (err as FetchBaseQueryError).status === 401;
}

async function signOutClient(): Promise<void> {
  if (typeof window === "undefined") return;
  const { signOut } = await import("next-auth/react");
  await signOut({ callbackUrl: "/login" });
}

export const cadenceApi = createApi({
  reducerPath: "cadenceApi",
  tagTypes: ["Thread", "Message", "Person", "Commitment", "Brief", "Settings", "Trace"],
  baseQuery: async (args, api, extraOptions) => {
    const result = await rawBaseQuery(args, api, extraOptions);
    if (result.error && isUnauthorized(result.error)) {
      await clearSession();
      api.dispatch(cadenceApi.util.resetApiState());
      await signOutClient();
    }
    return result;
  },
  endpoints: (build) => ({
    logout: build.mutation<{ ok?: boolean }, void>({
      query: () => ({
        url: "/auth/logout",
        method: "POST",
      }),
    }),
    listThreads: build.query<ThreadListItem[], void>({
      query: () => "/chat/threads",
      providesTags: [{ type: "Thread" as const, id: "LIST" }],
    }),
    createThread: build.mutation<ThreadOut, ThreadCreate>({
      query: (body) => ({
        url: "/chat/threads",
        method: "POST",
        body,
      }),
      invalidatesTags: [{ type: "Thread", id: "LIST" }],
    }),
    listMessages: build.query<MessageRow[], string>({
      query: (threadId) => `/chat/threads/${threadId}/messages`,
      providesTags: (_result, _e, threadId) => [{ type: "Message" as const, id: threadId }],
    }),
    postMessage: build.mutation<MessageAccepted, MessageCreate>({
      query: (body) => ({
        url: "/chat/messages",
        method: "POST",
        body,
      }),
      invalidatesTags: (_r, _e, arg) => [
        { type: "Message", id: arg.thread_id },
        { type: "Thread", id: "LIST" },
        { type: "Trace", id: "LIST" },
      ],
    }),
    resumeAgent: build.mutation<{ run_id: string; stream_url: string }, { thread_id: string; resume: boolean }>({
      query: (body) => ({
        url: "/chat/resume",
        method: "POST",
        body,
      }),
      invalidatesTags: (_r, _e, arg) => [
        { type: "Message", id: arg.thread_id },
        { type: "Thread", id: "LIST" },
        { type: "Trace", id: "LIST" },
      ],
    }),
    confirmPendingCommit: build.mutation<void, { token: string; accept: boolean }>({
      query: (body) => ({
        url: "/chat/commitments/confirm",
        method: "POST",
        body,
      }),
      invalidatesTags: [{ type: "Commitment", id: "LIST" }],
    }),
    listPeople: build.query<PersonOut[], void>({
      query: () => "/people",
      providesTags: [{ type: "Person" as const, id: "LIST" }],
    }),
    listCommitments: build.query<CommitmentOut[], { statusFilter?: string | null | "all" } | void>({
      query: (arg) => {
        const sf = arg?.statusFilter;
        if (sf === "all") return { url: "/commitments" };
        return { url: "/commitments", params: { status_filter: sf ?? "open" } };
      },
      providesTags: [{ type: "Commitment" as const, id: "LIST" }],
    }),
    createCommitment: build.mutation<CommitmentOut, CommitmentCreate>({
      query: (body) => ({
        url: "/commitments",
        method: "POST",
        body,
      }),
      invalidatesTags: [{ type: "Commitment", id: "LIST" }, { type: "Brief", id: "TODAY" }],
    }),
    patchCommitment: build.mutation<CommitmentOut, { id: string; body: CommitmentPatch }>({
      query: ({ id, body }) => ({
        url: `/commitments/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: [{ type: "Commitment", id: "LIST" }, { type: "Brief", id: "TODAY" }],
    }),
    createPerson: build.mutation<PersonOut, PersonCreate>({
      query: (body) => ({
        url: "/people",
        method: "POST",
        body,
      }),
      invalidatesTags: [{ type: "Person", id: "LIST" }],
    }),
    patchPerson: build.mutation<PersonOut, { personId: string; body: PersonPatch }>({
      query: ({ personId, body }) => ({
        url: `/people/${personId}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: [{ type: "Person", id: "LIST" }],
    }),
    listPersonInteractions: build.query<NestPersonInteractionRow[], string>({
      query: (personId) => `/people/${personId}/interactions`,
      providesTags: (_r, _e, personId) => [{ type: "Person" as const, id: `ix:${personId}` }],
    }),
    createPersonInteraction: build.mutation<
      NestPersonInteractionRow,
      { personId: string; body: { summary: string; channel?: string; sentiment?: string | null } }
    >({
      query: ({ personId, body }) => ({
        url: `/people/${personId}/interactions`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_r, _e, { personId }) => [
        { type: "Person", id: "LIST" },
        { type: "Person", id: `ix:${personId}` },
      ],
    }),
    todayBrief: build.query<BriefTodayOut, void>({
      query: () => "/briefs/today",
      providesTags: [{ type: "Brief" as const, id: "TODAY" }],
    }),
    googleCalendarStart: build.mutation<GoogleStartOut, void>({
      query: () => ({
        url: "/calendar/google/start",
        method: "POST",
      }),
    }),
    getModelOverrides: build.query<ModelOverridesOut, void>({
      query: () => "/settings/models",
      providesTags: [{ type: "Settings" as const, id: "MODELS" }],
    }),
    patchModelOverrides: build.mutation<ModelOverridesOut, ModelOverridesPatch>({
      query: (body) => ({
        url: "/settings/models",
        method: "PATCH",
        body,
      }),
      invalidatesTags: [{ type: "Settings", id: "MODELS" }],
    }),
    listTraces: build.query<TraceListItem[], void>({
      query: () => "/traces",
      providesTags: [{ type: "Trace" as const, id: "LIST" }],
    }),
    getTrace: build.query<TraceDetail, string>({
      query: (id) => `/traces/${id}`,
      providesTags: (_r, _e, id) => [{ type: "Trace" as const, id }],
    }),
  }),
});

export const {
  useLogoutMutation,
  useListThreadsQuery,
  useCreateThreadMutation,
  useListMessagesQuery,
  usePostMessageMutation,
  useResumeAgentMutation,
  useConfirmPendingCommitMutation,
  useListPeopleQuery,
  useListCommitmentsQuery,
  useCreateCommitmentMutation,
  usePatchCommitmentMutation,
  useCreatePersonMutation,
  usePatchPersonMutation,
  useListPersonInteractionsQuery,
  useCreatePersonInteractionMutation,
  useTodayBriefQuery,
  useGoogleCalendarStartMutation,
  useGetModelOverridesQuery,
  usePatchModelOverridesMutation,
  useListTracesQuery,
  useGetTraceQuery,
} = cadenceApi;
