/**
 * Remaining mock → API swaps: HomePage, CommitmentsPage, SettingsPage, IntegrationsPage,
 * MorningBriefPage (mockData / ADVISOR). Shell uses listCommitments + todayBrief when
 * NEXT_PUBLIC_DEMO_MODE is off. Inbox/People use demo seeds only in demo mode.
 */
import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import type { FetchBaseQueryError } from "@reduxjs/toolkit/query";

import type { components } from "@/lib/api-types";
import { apiBase } from "@/lib/clientConfig";
import { clearSession } from "@/lib/session";

type TokenOut = components["schemas"]["TokenOut"];
type SignupBody = components["schemas"]["SignupBody"];
type ThreadListItem = components["schemas"]["ThreadListItem"];
type ThreadCreate = components["schemas"]["ThreadCreate"];
type ThreadOut = components["schemas"]["ThreadOut"];
type MessageRow = components["schemas"]["MessageRow"];
type MessageCreate = components["schemas"]["MessageCreate"];
type MessageAccepted = components["schemas"]["MessageAccepted"];
type PersonOut = components["schemas"]["PersonOut"];
type CommitmentOut = components["schemas"]["CommitmentOut"];
type CommitmentCreate = components["schemas"]["CommitmentCreate"];
type BriefTodayOut = components["schemas"]["BriefTodayOut"];
type GoogleStartOut = components["schemas"]["GoogleStartOut"];
type ModelOverridesOut = components["schemas"]["ModelOverridesOut"];
type ModelOverridesPatch = components["schemas"]["ModelOverridesPatch"];

const rawBaseQuery = fetchBaseQuery({
  baseUrl: apiBase(),
  credentials: "include",
  prepareHeaders: (headers) => headers,
});

function isUnauthorized(err: unknown): boolean {
  return typeof err === "object" && err !== null && "status" in err && (err as FetchBaseQueryError).status === 401;
}

export const cadenceApi = createApi({
  reducerPath: "cadenceApi",
  tagTypes: ["Thread", "Message", "Person", "Commitment", "Brief", "Settings"],
  baseQuery: async (args, api, extraOptions) => {
    const result = await rawBaseQuery(args, api, extraOptions);
    if (result.error && isUnauthorized(result.error)) {
      await clearSession();
      api.dispatch(cadenceApi.util.resetApiState());
    }
    return result;
  },
  endpoints: (build) => ({
    login: build.mutation<TokenOut, { email: string; password: string }>({
      query: ({ email, password }) => {
        const body = new URLSearchParams();
        body.set("username", email);
        body.set("password", password);
        return {
          url: "/auth/login",
          method: "POST",
          body: body.toString(),
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
        };
      },
    }),
    signup: build.mutation<TokenOut, SignupBody>({
      query: (body) => ({
        url: "/auth/signup",
        method: "POST",
        body,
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
    listCommitments: build.query<CommitmentOut[], { statusFilter?: string | null } | void>({
      query: (arg) => ({
        url: "/commitments",
        params: { status_filter: arg?.statusFilter ?? "open" },
      }),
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
  }),
});

export const {
  useLoginMutation,
  useSignupMutation,
  useListThreadsQuery,
  useCreateThreadMutation,
  useListMessagesQuery,
  usePostMessageMutation,
  useConfirmPendingCommitMutation,
  useListPeopleQuery,
  useListCommitmentsQuery,
  useCreateCommitmentMutation,
  useTodayBriefQuery,
  useGoogleCalendarStartMutation,
  useGetModelOverridesQuery,
  usePatchModelOverridesMutation,
} = cadenceApi;
