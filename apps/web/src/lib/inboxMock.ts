export type DemoInboxMessage = { role: "user" | "assistant"; content: string; ts: string };

export type DemoInboxThread = {
  id: string;
  title: string;
  preview: string;
  time: string;
  messages: DemoInboxMessage[];
};

export const INBOX_DEMO_THREADS: DemoInboxThread[] = [
  {
    id: "t1",
    title: "Grace Okafor — outreach strategy",
    preview: "134 days is a meaningful gap...",
    time: "07:34",
    messages: [
      {
        role: "user",
        content: "I feel bad that I haven't called Grace in so long. It's been months.",
        ts: "07:32",
      },
      {
        role: "assistant",
        content:
          "134 days is a meaningful gap — and the timing actually works in your favour right now. Amara starts UT Austin in three weeks. Tuition costs, liquidity planning, potentially restructuring the portfolio for a 4-year draw — that's a real conversation that helps Grace, not just a check-in call.\n\nCall her this week and lead with Amara, not the portfolio.",
        ts: "07:34",
      },
    ],
  },
  {
    id: "t2",
    title: "Henderson renewal prep",
    preview: "You have one thing to resolve before that call...",
    time: "Yesterday",
    messages: [
      {
        role: "user",
        content: "How do I handle the Henderson renewal next week without it feeling transactional?",
        ts: "16:20",
      },
      {
        role: "assistant",
        content:
          "You have one thing to resolve before that call: the alternative investment research you mentioned six weeks ago. Don't let him bring it up — you bring it up first, with a position ready.\n\nAdvisors who remember what they promised build the trust that makes renewals automatic. Get that research done in the next 48 hours and send it before the call. The renewal conversation becomes easy after that.",
        ts: "16:21",
      },
    ],
  },
  {
    id: "t3",
    title: "James Chen — trust gap",
    preview: "The 14-day gap on the infrastructure bond analysis...",
    time: "Mon",
    messages: [
      {
        role: "user",
        content: "I think James might be looking at other advisors",
        ts: "09:14",
      },
      {
        role: "assistant",
        content:
          "The 14-day gap on the infrastructure bond analysis is the specific thing driving that feeling. Silence after a commitment is a trust signal — and James will have noticed.\n\nDon't wait for him to ask again. Send the analysis today with a brief note acknowledging the delay. Owning it directly is more trust-building than hoping he forgot.",
        ts: "09:15",
      },
    ],
  },
];

export const DEMO_INBOX_REPLY =
  "Here's a concise next step based on your book: pick one client, one action, and one timeline. I can go deeper on anyone in your relationship graph when you're ready.";
