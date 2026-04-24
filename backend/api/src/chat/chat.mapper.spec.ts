import { mapChatMessageToOut, mapThreadSummary } from "./chat.mapper";

describe("mapThreadSummary", () => {
  it("maps thread with preview from latest message", () => {
    const long = "x".repeat(200);
    const out = mapThreadSummary({
      id: "t1",
      title: "Hi",
      last_message_at: new Date(Date.UTC(2026, 0, 1, 12, 0, 0)),
      messages: [{ content: long }],
    });
    expect(out.thread_id).toBe("t1");
    expect(out.title).toBe("Hi");
    expect(out.last_message_at).toBe("2026-01-01T12:00:00.000Z");
    expect(out.preview?.length).toBe(140);
  });

  it("handles empty messages", () => {
    const out = mapThreadSummary({
      id: "t2",
      title: null,
      last_message_at: null,
      messages: [],
    });
    expect(out.preview).toBeNull();
    expect(out.last_message_at).toBeNull();
  });
});

describe("mapChatMessageToOut", () => {
  it("maps message row", () => {
    const d = new Date(Date.UTC(2026, 1, 2));
    const out = mapChatMessageToOut({
      id: "m1",
      role: "user",
      content: "hello",
      created_at: d,
      agent_run_id: "run1",
    });
    expect(out.created_at).toBe("2026-02-02T00:00:00.000Z");
    expect(out.agent_run_id).toBe("run1");
  });
});
